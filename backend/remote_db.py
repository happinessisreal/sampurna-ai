"""Keep the pilot database in Azure Blob Storage, so it survives deploys.

The app runs on a plan without mountable disks and a container's own disk is replaced on every
deploy. When $PILOT_DB_URL is set (the blob's address with its access signature), each use of the
database first fetches the stored copy if it changed, and each write is stored again before the
request succeeds. Writes carry the version they were based on, so two servers running at once
(during a deploy) can never overwrite each other: the later one gets a "try again" error.

Suits the pilot's size (a small file, a few writes a minute), not a large service.
"""

from __future__ import annotations

import logging
import os
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

import httpx
from fastapi import HTTPException

log = logging.getLogger("uvicorn.error")
logging.getLogger("httpx").setLevel(logging.WARNING)  # its INFO lines contain the signed address

_lock = threading.RLock()
_client = httpx.Client(timeout=15)
_etag: str | None = None


def url() -> str:
    return os.environ.get("PILOT_DB_URL", "").strip()


def _fail(doing: str, detail: object) -> HTTPException:
    log.error("Pilot database: %s failed (%s)", doing, detail)
    return HTTPException(503, "Could not reach the database. Please try again.")


def _pull(path: Path) -> None:
    global _etag
    known = _etag if path.exists() else None
    try:
        r = _client.get(url(), headers={"If-None-Match": known} if known else {})
    except httpx.HTTPError as exc:
        raise _fail("reading", type(exc).__name__) from None
    if r.status_code == 304:
        return
    if r.status_code == 404:  # nothing stored yet: start empty
        path.unlink(missing_ok=True)
        _etag = None
    elif r.status_code == 200:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".download")
        tmp.write_bytes(r.content)
        tmp.replace(path)
        _etag = r.headers["etag"]
    else:
        raise _fail("reading", r.status_code)


def push(path: Path) -> None:
    """Store the committed database, only if nobody else stored a newer one."""
    global _etag
    condition = {"If-Match": _etag} if _etag else {"If-None-Match": "*"}
    problem: object
    try:
        r = _client.put(url(), content=path.read_bytes(), headers={"x-ms-blob-type": "BlockBlob", **condition})
        if r.status_code == 201:
            _etag = r.headers["etag"]
            return
        problem = r.status_code
    except httpx.HTTPError as exc:
        problem = type(exc).__name__
    _etag = None  # the local copy now holds a write that was not stored: fetch afresh next time
    raise _fail("saving", problem)


@contextmanager
def session(path: Path) -> Iterator[None]:
    """One request at a time, starting from the newest stored copy. Does nothing without $PILOT_DB_URL."""
    if not url():
        yield
        return
    with _lock:
        _pull(path)
        yield
