# Optional Google Sheets integration

This is for a **separate test spreadsheet you own and authorize**, not an institutional spreadsheet. The browser-only demo and CSV download work without Google.

1. In a Google Cloud project you control, enable the Google Sheets API and configure an authorized service account.
2. Create a test spreadsheet. Add a tab named `Inquiries` with these four headers in cells A1:D1, in order:

   | Interaction ID | Inquiry date | Channel | Topics |
   | --- | --- | --- |

3. Give the service account appropriate edit access to that test spreadsheet.
4. Save the service account JSON outside the repository. Never commit it, paste it into issue comments, or place it in the static frontend. Rotate any credentials previously exposed.
5. Install the optional server dependencies:

   ```bash
   python -m pip install -r requirements-google.txt
   ```

6. Configure the two environment variables in the same shell that runs the server. Replace the examples with the path and spreadsheet ID from your own test setup.

   macOS/Linux:

   ```bash
   export GOOGLE_APPLICATION_CREDENTIALS=/path/outside/repo/service-account.json
   export FYEO_SHEET_ID=your_test_spreadsheet_id
   export FYEO_SEED=0
   python -m uvicorn server.main:app --host 127.0.0.1 --port 8000
   ```

   Windows PowerShell:

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\outside\repo\service-account.json"
   $env:FYEO_SHEET_ID = "your_test_spreadsheet_id"
   $env:FYEO_SEED = "0"
   python -m uvicorn server.main:app --host 127.0.0.1 --port 8000
   ```

Open `http://127.0.0.1:8000/?mode=api` and record a fictional interaction. The API persists it locally, then attempts to append its four anonymous fields using RAW values. If the external request fails, the record remains pending; use **Sheets & export → Sync pending records** to retry. Before each append, the adapter checks the interaction ID column to reduce duplicate writes following uncertain responses.

For a fresh API dataset, set `FYEO_SEED=0` before first startup and choose a new database path with `FYEO_DB`. Sample seed records are tagged `demo` and are never synchronized. Previously logged pending entries (not the seeds) can be synchronized.

## Limitations

- The live Google API path requires your own credentials and has not been tested against an actual Google account. Tests use a mock adapter.
- SQLite and the optional sync process are intended for a single local server process. ID checking is not a distributed exactly-once guarantee.
- The demo has no staff authentication or production-grade access controls. Keep the server bound to loopback and do not enter student personal information.
- GitHub Pages can host the static browser-only mode, but cannot run the Python API or protect credentials. The backend must run separately in an appropriate deployment if needed.
