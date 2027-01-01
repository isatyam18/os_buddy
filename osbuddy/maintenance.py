"""One writer per workspace. Locks are released by the OS on exit."""

import os
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx


@contextmanager
def writer(folder: Path):
    folder.mkdir(exist_ok=True, parents=True)
    with (folder / "maintenance.lock").open("a+b") as stream:
        if stream.tell() == 0:
            stream.write(b"1")
            stream.flush()
        stream.seek(0)
        try:
            if sys.platform == "win32":
                import msvcrt

                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError("Another maintenance operation is running") from exc
        yield


def atomic(path: Path, text: str):
    with NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf8", delete=False, newline="\n") as f:
        tmp = Path(f.name)
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def fetch_page(client, url):
    for attempt in range(3):
        try:
            response = client.get(url)
            if (
                response.status_code not in (502, 503, 504)
                or attempt == 2
                or "retry-after" in response.headers
            ):
                return response
        except (httpx.TimeoutException, httpx.NetworkError):
            if attempt == 2:
                raise
        time.sleep(0.25 * (2**attempt))
    raise RuntimeError("Retry limit reached")
