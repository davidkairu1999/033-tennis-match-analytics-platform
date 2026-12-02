"""Verify the installed wheel over real HTTP, including a persisted restart."""

import json
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import venv
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    qa = root / ".qa"
    qa.mkdir(exist_ok=True)
    wheels = list((root / "backend" / "dist").glob("*.whl"))
    assert len(wheels) == 1, "Expected one wheel"
    with tempfile.TemporaryDirectory(prefix="wheel-", dir=qa) as folder:
        temporary = Path(folder)
        environment = temporary / "environment"
        venv.EnvBuilder(with_pip=True).create(environment)
        python = environment / "bin" / "python"
        subprocess.run(
            [
                str(python),
                "-m",
                "pip",
                "--disable-pip-version-check",
                "install",
                "--constraint",
                str(root / "backend/requirements-dev.txt"),
                str(wheels[0]),
            ],
            check=True,
            cwd=temporary,
        )
        subprocess.run(
            [
                str(python),
                "-I",
                "-c",
                "import tennis,pathlib,sys; "
                "p=pathlib.Path(tennis.__file__).resolve(); "
                "assert 'site-packages' in p.parts; "
                "assert p.is_relative_to(pathlib.Path(sys.prefix)); "
                "print('PASS: installed import outside source tree')",
            ],
            check=True,
            cwd=temporary,
        )
        subprocess.run([str(python), "-m", "pip", "check"], check=True, cwd=temporary)
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        base = f"http://127.0.0.1:{port}"

        def request(path, payload=None, method=None):
            headers = {"Origin": base, "X-Requested-With": "Project100"}
            if payload is not None:
                headers["Content-Type"] = "application/json"
            req = urllib.request.Request(
                base + path,
                data=json.dumps(payload).encode() if payload else None,
                headers=headers,
                method=method,
            )
            with urllib.request.urlopen(req, timeout=5) as response:
                return None if response.status == 204 else json.load(response)

        def start():
            process = subprocess.Popen(
                [
                    str(python),
                    "-I",
                    "-m",
                    "tennis",
                    "--db",
                    str(temporary / "probe.sqlite"),
                    "--port",
                    str(port),
                ],
                cwd=temporary,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError("Installed server failed to start")
                try:
                    request("/api/health")
                    return process
                except (urllib.error.URLError, TimeoutError):
                    time.sleep(0.05)
            process.terminate()
            process.wait(timeout=10)
            raise RuntimeError("Installed server not ready")

        process = start()
        try:
            players = [
                request(
                    "/api/players",
                    {
                        "name": name,
                        "hand": "right",
                        "bio": "Fictional installed-package fixture",
                    },
                )
                for name in ["Installed Player One", "Installed Player Two"]
            ]
            payload = {
                "player_a_id": players[0]["id"],
                "player_b_id": players[1]["id"],
                "winner_id": players[0]["id"],
                "played_on": "2026-11-12",
                "tournament": "Installed Wheel Open",
                "surface": "hard",
            }
            match = request("/api/matches", payload)
            path = "/api/matches/" + match["id"]
            stats_path = "/api/players/" + players[0]["id"] + "/stats"
            assert request(stats_path)["wins"] == 1
            forward = request(
                "/api/head-to-head?player_a_id="
                + players[0]["id"]
                + "&player_b_id="
                + players[1]["id"]
            )
            reverse = request(
                "/api/head-to-head?player_a_id="
                + players[1]["id"]
                + "&player_b_id="
                + players[0]["id"]
            )
            assert forward["history"] == reverse["history"]
            assert forward["player_a_wins"] == reverse["player_b_wins"] == 1
        finally:
            process.terminate()
            process.wait(timeout=10)
        process = start()
        try:
            assert request(path) == match
            assert request(stats_path)["win_percentage"] == 100
            updated = request(
                path,
                {**payload, "winner_id": players[1]["id"], "surface": "clay"},
                method="PUT",
            )
            assert updated["winner_id"] == players[1]["id"]
            assert request(stats_path)["win_percentage"] == 0
            assert request(stats_path + "?surface=hard")["matches"] == 0
            assert request(stats_path + "?end=2026-11-12")["matches"] == 0
            request(path, method="DELETE")
            assert request("/api/matches") == []
            empty = request(stats_path)
            assert empty["matches"] == 0 and empty["win_percentage"] is None
        finally:
            process.terminate()
            process.wait(timeout=10)
    print(
        "PASS: installed wheel, real HTTP CRUD, filtered statistics, "
        "reverse H2H and restart persistence"
    )


if __name__ == "__main__":
    main()
