"""The pilot database survives a deploy and never loses a write silently. A fake blob store stands in for Azure."""

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import remote_db
from backend.main import app

client = TestClient(app)
SIGNUP = {"role": "family", "contact": "01712345678", "consent": True}


class Blob:
    def __init__(self) -> None:
        self.data: bytes | None = None
        self.version = 0
        self.puts = 0
        self.down = False

    def __call__(self, req: httpx.Request) -> httpx.Response:
        if self.down:
            raise httpx.ConnectError("down")
        tag = f'"{self.version}"'
        if req.method == "GET":
            if self.data is None:
                return httpx.Response(404)
            if req.headers.get("if-none-match") == tag:
                return httpx.Response(304)
            return httpx.Response(200, content=self.data, headers={"etag": tag})
        self.puts += 1
        exists = self.data is not None
        if (req.headers.get("if-none-match") == "*" and exists) or req.headers.get("if-match", tag) != tag:
            return httpx.Response(412)
        self.data, self.version = req.content, self.version + 1
        return httpx.Response(201, headers={"etag": f'"{self.version}"'})


@pytest.fixture
def blob(tmp_path, monkeypatch):
    b = Blob()
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "a.db"))
    monkeypatch.setenv("PILOT_DB_URL", "https://store.test/pilot/sampurna.db?sig=x")
    monkeypatch.setattr(remote_db, "_client", httpx.Client(transport=httpx.MockTransport(b)))
    monkeypatch.setattr(remote_db, "_etag", None)
    return b


def families() -> int:
    return client.get("/api/pilot/summary").json()["signups"]["family"]


def test_signups_survive_a_deploy(blob, tmp_path, monkeypatch):
    assert client.post("/api/pilot/signup", json=SIGNUP).status_code == 200
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "new_container.db"))
    monkeypatch.setattr(remote_db, "_etag", None)
    assert families() == 1
    assert client.post("/api/pilot/signup", json=SIGNUP).status_code == 200
    assert families() == 2


def test_reading_does_not_write(blob):
    client.post("/api/pilot/signup", json=SIGNUP)
    families()
    assert blob.puts == 1


def test_a_write_that_was_not_stored_is_an_error(blob):
    client.post("/api/pilot/signup", json=SIGNUP)
    blob.down = True
    assert client.post("/api/pilot/signup", json=SIGNUP).status_code == 503
    blob.down = False
    assert families() == 1


def test_two_servers_cannot_overwrite_each_other(blob, monkeypatch):
    client.post("/api/pilot/signup", json=SIGNUP)
    pull = remote_db._pull

    def pull_then_other_server_writes(path):
        pull(path)
        blob.version += 1

    monkeypatch.setattr(remote_db, "_pull", pull_then_other_server_writes)
    assert client.post("/api/pilot/signup", json=SIGNUP).status_code == 503
    monkeypatch.setattr(remote_db, "_pull", pull)
    assert families() == 1
