# Inquiry Desk — FYEO Statistics Demo

**[▶ Launch the live interactive demo](https://syed-ahmed0.github.io/fyeo-stats-demo/)** · No login or installation required.

**Try it in under a minute:** Log a fictional walk-in or telephone inquiry, choose its topics, and see the dashboard and spreadsheet preview update. Explore the records or download a CSV. The online demo stores sample data in your browser; the optional server and Google Sheets integration are documented below.

A full-stack portfolio demonstration of a student-services inquiry tracking workflow. Staff can record anonymous interactions, select multiple inquiry topics, inspect trends, and export records for reporting.

## Why it exists

At Toronto Metropolitan University's First-Year Engineering Office (FYEO), staff previously tallied walk-in and telephone inquiries on separate printed sheets. At the end of the week, the totals were entered manually into Google Sheets for team meetings. The original FYEO Stats application, developed collaboratively by Syed Nafis Ahmed and Shad, digitized this process, allowing staff to record inquiries in a browser and automatically populate a Google spreadsheet.

This repository is an **independent demonstration** inspired by that workflow, not the original deployment or an official TMU service. It is implemented separately with fictional records, generic inquiry categories and an additional illustrative email channel. No university records, student identifiers, original application credentials, or institutional spreadsheet are included. The original deployment is no longer running.

## What the demo supports

- **Quick inquiry logging:** record a date, contact channel, and one or more inquiry topics without storing names or student numbers.
- **Analytics:** date-range filters, interaction volume over time, channel breakdown and topic counts. Multiple topics can belong to one interaction, so topic totals can exceed interaction totals.
- **Records:** search by topic, filter by channel and date range, paginate, and export matching records as CSV.
- **Spreadsheet preview:** see how the anonymous data is structured as one row per interaction.
- **Two modes:** a browser-only demo with persistent localStorage and a local full-stack API backed by SQLite.
- **Optional Google Sheets:** a server-side adapter can append newly logged interactions to a separately configured spreadsheet, with retry support for pending records.

## Run the demonstration

### Browser-only mode (no dependencies beyond Python)

From the repository root:

```bash
python -m http.server 4173 --bind 127.0.0.1 --directory web
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Fictional sample records are generated on first launch; new entries are saved in the browser. Use **Sheets & export → Reset fictional demo data** to restore the initial dataset.

The `web/` directory is self-contained. The [live GitHub Pages demo](https://syed-ahmed0.github.io/fyeo-stats-demo/) is deployed from the `gh-pages` branch (root). Browser-only mode does not require a database, credentials, or external service. The deployed site has been manually verified for inquiry entry, dashboard updates, record filters, CSV download, persistence after refresh, and resetting sample data.

### Full-stack mode

Requires Python 3.10+.

```bash
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
# Windows PowerShell, instead:
# .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn server.main:app --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000/?mode=api](http://127.0.0.1:8000/?mode=api). This mode saves records in `data/inquiries.db` and reads statistics from the API. The seeded database is separate from browser-only data. Interactive API documentation is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

This server is a **local development demonstration**, not a production service. Do not expose it publicly without authentication, authorization, access controls, appropriate privacy review, and deployment hardening.

### Optional Google Sheets integration

See [the configuration guide](docs/google-sheets.md). Integration is inactive by default. The supplied automated tests exercise the sync behavior using a mock; they do not contact a real Google account. The synthetic seed records are never synchronized.

## Architecture

```mermaid
flowchart LR
    U[Staff browser] --> F[Responsive HTML / CSS / JavaScript]
    F -->|Browser-only mode| L[(localStorage)]
    F -->|API mode: JSON| A[FastAPI]
    A -->|Validate and persist| D[(SQLite)]
    A -->|Optional server-side sync| G[Google Sheets]
    D -->|Pending records| A
    F --> E[CSV export]
```

The frontend uses JavaScript modules and no frontend framework or build step. The two storage adapters share the same UI and data contract. In API mode, validation is repeated on the server; new records are persisted before attempting external synchronization. A failed spreadsheet write leaves the record available in SQLite for retry.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Report integration configuration |
| GET | `/api/interactions` | Retrieve anonymous records |
| POST | `/api/interactions` | Validate and save an interaction |
| POST | `/api/sync` | Retry pending spreadsheet writes |

## Tests

```bash
npm test
python -m unittest discover -s tests -p 'test_*.py'
```

The six JavaScript tests cover validation, deterministic sample data, filters, aggregate calculations, CSV output, and local persistence. The five Python tests cover API persistence, invalid inputs, seeded data, successful synchronization, and retry after a simulated failure. Node.js 20+ is recommended for the JavaScript tests.

## Project structure

```text
web/                 Static frontend, data model and storage adapters
server/              FastAPI API, SQLite persistence and Sheets adapter
tests/               Frontend data-layer and API tests
docs/                Integration setup and limitations
requirements.txt     Local API and test dependencies
```

## Credits

Original FYEO Stats project: Syed Nafis Ahmed and Shad. This independent portfolio demonstration reconstructs the workflow using synthetic data and a separate implementation. It does not reproduce the original codebase or represent a university-endorsed product. No production impact statistics are claimed.
