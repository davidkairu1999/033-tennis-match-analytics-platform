import pytest
from fastapi.testclient import TestClient

from tennis import create_app

ORIGIN = "http://127.0.0.1:8033"
HEADERS = {"Origin": ORIGIN, "X-Requested-With": "Project100"}


@pytest.fixture
def db_path(tmp_path):
    return tmp_path / "tennis.sqlite3"


@pytest.fixture
def app(db_path):
    return create_app(db_path)


@pytest.fixture
def client(app):
    with TestClient(app, base_url=ORIGIN, headers=HEADERS) as connection:
        yield connection


@pytest.fixture
def match_data(client):
    players = [
        client.post(
            "/api/players",
            json={"name": name, "hand": "right", "bio": "Fictional player"},
        ).json()
        for name in ["Player Alpha", "Player Beta", "Player Gamma"]
    ]
    return {
        "player_a_id": players[0]["id"],
        "player_b_id": players[1]["id"],
        "winner_id": players[0]["id"],
        "played_on": "2026-11-12",
        "tournament": "Fictional Open",
        "surface": "hard",
    }
