"""Run browser checks on a private loopback port with an isolated database."""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def run():
    with TemporaryDirectory() as tmp, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        url = f"http://127.0.0.1:{port}/"
        env = {k: v for k, v in os.environ.items() if not k.startswith("OSB_")}
        env.update(OSB_TEST_TEMP="1")
        if "--rosters" in sys.argv:
            env["OSB_TEST_ROSTERS"] = "1"
        server = subprocess.Popen(
            [
                sys.executable,
                "-c",
                "import app,sys,uvicorn,pathlib; from osbuddy import accounts; accounts.DB=pathlib.Path(sys.argv[1]); "
                "uvicorn.run(app.app,host='127.0.0.1',port=int(sys.argv[2]),access_log=False)",
                str(Path(tmp) / "test.sqlite"),
                str(port),
            ],
            cwd=ROOT,
            env=env,
        )
        try:
            for _ in range(150):
                if server.poll() is not None:
                    raise RuntimeError("Test server exited")
                try:
                    with urlopen(url + "health", timeout=3) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(0.1)
            else:
                raise TimeoutError("Test server unavailable")
            subprocess.run(["node", "tests/browser.cjs", url], env=env, cwd=ROOT, check=True)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    run()
