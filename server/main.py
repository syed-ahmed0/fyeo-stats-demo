"""SQLite-backed inquiry API, served locally alongside the static frontend."""
import json
import logging
import os
import random
import sqlite3
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .sheets import GoogleSheets

CHANNELS = ("In person", "Phone", "Email")
TOPICS = ("Course enrolment", "Academic advising", "Deadlines & forms", "Timetable & scheduling",
          "Program requirements", "Transfer credits", "Other")
Channel = Literal["In person", "Phone", "Email"]
Topic = Literal["Course enrolment", "Academic advising", "Deadlines & forms", "Timetable & scheduling",
                "Program requirements", "Transfer credits", "Other"]
ROOT = Path(__file__).resolve().parents[1]
logger = logging.getLogger(__name__)


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: date
    channel: Channel
    topics: list[Topic] = Field(min_length=1, max_length=7)

    @field_validator("date")
    @classmethod
    def no_future(cls, value):
        if value > date.today():
            raise ValueError("Inquiry date cannot be in the future.")
        return value

    @field_validator("topics")
    @classmethod
    def unique(cls, value):
        if len(set(value)) != len(value):
            raise ValueError("Select each topic only once.")
        return value


class Store:
    def __init__(self, path, seed):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS interactions (
                id TEXT PRIMARY KEY, date TEXT NOT NULL, channel TEXT NOT NULL,
                topics TEXT NOT NULL, created_at TEXT NOT NULL, sync_status TEXT NOT NULL
            )""")
            db.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY)")
            if seed and not db.execute("SELECT 1 FROM settings WHERE key='seeded'").fetchone():
                rng = random.Random(741)
                for days_back in range(19, -1, -1):
                    day = date.today() - timedelta(days=days_back)
                    count = rng.randint(2, 4) if day.weekday() >= 5 else rng.randint(16, 30)
                    for i in range(count):
                        topics = rng.sample(TOPICS, 2 if rng.random() < .24 else 1)
                        self.insert(db, f"DEMO-{day:%Y%m%d}-{i+1:02}", day.isoformat(),
                                    rng.choices(CHANNELS, weights=[56, 25, 19])[0], topics,
                                    f"{day}T{9+i//4:02}:00:00+00:00", "demo")
                db.execute("INSERT INTO settings VALUES ('seeded')")

    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        return db

    @staticmethod
    def insert(db, id_, day, channel, topics, created, status):
        db.execute("INSERT INTO interactions VALUES (?, ?, ?, ?, ?, ?)",
                   (id_, day, channel, json.dumps(topics), created, status))

    @staticmethod
    def decode(row):
        result = dict(row)
        result["topics"] = json.loads(result["topics"])
        return result

    def list(self):
        with self.connect() as db:
            return [self.decode(r) for r in db.execute(
                "SELECT * FROM interactions ORDER BY date DESC, created_at DESC, id DESC")]

    def pending(self):
        return [r for r in self.list() if r["sync_status"] == "pending"]

    def add(self, entry):
        id_ = str(uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self.connect() as db:
            self.insert(db, id_, entry.date.isoformat(), entry.channel, entry.topics, now, "pending")
        return self.get(id_)

    def get(self, id_):
        with self.connect() as db:
            return self.decode(db.execute("SELECT * FROM interactions WHERE id=?", (id_,)).fetchone())

    def synced(self, id_):
        with self.connect() as db:
            db.execute("UPDATE interactions SET sync_status='synced' WHERE id=?", (id_,))


def create_app(db_path=None, seed=True, sheets_adapter=None):
    store = Store(db_path or os.environ.get("FYEO_DB", ROOT / "data" / "inquiries.db"), seed)
    app = FastAPI(title="Inquiry Desk API", version="1.0.0")
    lock = threading.Lock()

    def publish(row):
        if sheets_adapter is None:
            return False
        try:
            sheets_adapter.publish(row)
            store.synced(row["id"])
            return True
        except Exception:
            # Don't leak credentials, spreadsheet identifiers or remote error content.
            logger.warning("Spreadsheet synchronization failed; interaction remains pending.")
            return False

    @app.get("/api/health")
    def health():
        return {"mode": "api", "sheets_enabled": sheets_adapter is not None}

    @app.get("/api/interactions")
    def interactions():
        return {"records": store.list()}

    @app.post("/api/interactions", status_code=201)
    def add(entry: Entry):
        row = store.add(entry)
        with lock:
            if sheets_adapter is not None:
                publish(row)
        return store.get(row["id"])

    @app.post("/api/sync")
    def sync():
        if sheets_adapter is None:
            raise HTTPException(503, "Spreadsheet integration is not configured.")
        with lock:
            # Seeded synthetic records are never published to Sheets.
            count = sum(publish(row) for row in store.pending())
        return {"synced": count, "pending": len(store.pending())}

    app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
    return app


def configured_adapter():
    sheet = os.environ.get("FYEO_SHEET_ID")
    credentials = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
    if bool(sheet) != bool(credentials):
        raise RuntimeError("Set both FYEO_SHEET_ID and GOOGLE_APPLICATION_CREDENTIALS, or neither.")
    return GoogleSheets(sheet, credentials) if sheet else None


app = create_app(seed=os.environ.get("FYEO_SEED", "1") == "1", sheets_adapter=configured_adapter())
