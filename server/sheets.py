"""Optional server-side Google Sheets adapter. No credentials in the browser."""
from urllib.parse import quote

HEADERS = ["Interaction ID", "Inquiry date", "Channel", "Topics"]


class GoogleSheets:
    def __init__(self, spreadsheet_id, credentials_file):
        from google.oauth2.service_account import Credentials
        from google.auth.transport.requests import AuthorizedSession
        credentials = Credentials.from_service_account_file(
            credentials_file, scopes=["https://www.googleapis.com/auth/spreadsheets"]
        )
        self.session = AuthorizedSession(credentials)
        self.base = "https://sheets.googleapis.com/v4/spreadsheets/" + quote(spreadsheet_id, safe="") + "/values/"

    def _get(self, cell_range):
        response = self.session.get(self.base + quote(cell_range, safe=""), timeout=10)
        response.raise_for_status()
        return response.json().get("values", [])

    def publish(self, row):
        if self._get("Inquiries!A1:D1") != [HEADERS]:
            raise ValueError("Spreadsheet must have the documented headers.")
        ids = self._get("Inquiries!A2:A")
        if any(x and x[0] == row["id"] for x in ids):
            return
        response = self.session.post(
            self.base + quote("Inquiries!A:D", safe="") + ":append",
            params={"valueInputOption": "RAW", "insertDataOption": "INSERT_ROWS"},
            json={"values": [[row["id"], row["date"], row["channel"], "; ".join(row["topics"])]]},
            timeout=10,
        )
        response.raise_for_status()
