import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from server.main import create_app


class FakeSheets:
    def __init__(self):
        self.rows = {}
        self.fails = False

    def publish(self, row):
        if self.fails:
            raise RuntimeError("mock failure")
        self.rows[row["id"]] = row


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "test.db"
        self.payload = {"date": date.today().isoformat(), "channel": "Phone", "topics": ["Other", "Academic advising"]}

    def client(self, adapter=None, seed=False):
        return TestClient(create_app(self.path, seed, adapter))

    def test_save_and_persist(self):
        c = self.client()
        result = c.post("/api/interactions", json=self.payload)
        self.assertEqual(result.status_code, 201)
        row = result.json()
        self.assertEqual(row["sync_status"], "pending")
        self.assertEqual(self.client().get("/api/interactions").json()["records"], [row])

    def test_invalid_inputs(self):
        c = self.client()
        for bad in [{"topics": []}, {"topics": ["Other", "Other"]}, {"channel": "Unknown"},
                    {"date": (date.today()+timedelta(days=1)).isoformat()}, {"student_id": "fake"}]:
            self.assertEqual(c.post("/api/interactions", json={**self.payload, **bad}).status_code, 422)
        self.assertEqual(c.get("/api/interactions").json()["records"], [])

    def test_retry_and_idempotence(self):
        a = FakeSheets()
        a.fails = True
        c = self.client(a, seed=True)
        created = c.post("/api/interactions", json=self.payload).json()
        self.assertEqual(created["sync_status"], "pending")
        self.assertEqual(c.post("/api/sync").json(), {"synced": 0, "pending": 1})
        a.fails = False
        self.assertEqual(c.post("/api/sync").json(), {"synced": 1, "pending": 0})
        self.assertEqual(c.post("/api/sync").json(), {"synced": 0, "pending": 0})
        self.assertEqual(list(a.rows), [created["id"]])
        self.assertEqual(next(r for r in c.get("/api/interactions").json()["records"] if r["id"]==created["id"])["sync_status"],"synced")

    def test_immediate_sync(self):
        a = FakeSheets()
        c = self.client(a)
        self.assertTrue(c.get("/api/health").json()["sheets_enabled"])
        row = c.post("/api/interactions",json=self.payload).json()
        self.assertEqual(row["sync_status"],"synced")
        self.assertIn(row["id"],a.rows)

    def test_seed_once_and_static(self):
        c = self.client(seed=True)
        rows = c.get("/api/interactions").json()["records"]
        self.assertGreater(len(rows), 100)
        self.assertTrue(all(r["sync_status"] == "demo" for r in rows))
        self.assertEqual(self.client(seed=True).get("/api/interactions").json()["records"], rows)
        self.assertIn("text/html", c.get("/").headers["content-type"])
        self.assertEqual(c.post("/api/sync").status_code, 503)
