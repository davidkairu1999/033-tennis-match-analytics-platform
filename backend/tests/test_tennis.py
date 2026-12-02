import sqlite3

import pytest
from fastapi.testclient import TestClient

from tennis import create_app
from tennis.models import MatchInput

from .conftest import HEADERS, ORIGIN


def create(client, match_data, **changes):
    response = client.post("/api/matches", json={**match_data, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def test_health_schema_docs_and_empty_catalog(client):
    assert client.get("/api/health").json() == {
        "status": "ok",
        "application": "project100-tennis",
        "schema_version": 1,
    }
    assert client.get("/api/players").json() == []
    assert client.get("/api/matches").json() == []
    assert "/api/matches" in client.get("/openapi.json").json()["paths"]
    assert "OpenAPI JSON" in client.get("/docs").text


def test_player_create_edit_search_and_unique_names(client):
    row = client.post(
        "/api/players",
        json={
            "name": "  Maya   Rowan ",
            "hand": "right",
            "bio": "Fictional baseline player",
        },
    ).json()
    assert row["name"] == "Maya Rowan"
    assert client.post("/api/players", json={"name": "maya rowan"}).status_code == 409
    assert client.get("/api/players?q=BASELINE").json() == [row]
    assert client.get("/api/players?q=maya").json() == [row]
    assert client.get("/api/players?q=missing").json() == []
    assert client.get(f"/api/players/{row['id']}").json() == row
    data = {"name": "Maya Rowan", "hand": "left", "bio": "Edited fictional profile"}
    edited = client.put(f"/api/players/{row['id']}", json=data).json()
    assert edited["hand"] == "left"
    assert edited["created_at"] == row["created_at"]
    assert (
        client.put(
            "/api/players/missing", json={**data, "name": "New Name"}
        ).status_code
        == 404
    )
    assert client.get("/api/players?q=" + "x" * 201).status_code == 422


@pytest.mark.parametrize(
    "payload",
    [
        {"name": ""},
        {"name": "  "},
        {"name": "x" * 81},
        {"name": True},
        {"name": "Name", "hand": "both"},
        {"name": "Name", "bio": "x" * 501},
        {"name": "Name", "bio": 2},
        {"name": "Name", "rating": 1000},
    ],
)
def test_invalid_profiles(client, payload):
    assert client.post("/api/players", json=payload).status_code == 422
    assert client.get("/api/players").json() == []


def test_match_crud_and_persistent_statistics(client, match_data, db_path):
    row = create(client, match_data)
    identifier = row["id"]
    assert row["winner_name"] == "Player Alpha"
    assert client.get(f"/api/matches/{identifier}").json() == row
    payload = {
        **match_data,
        "winner_id": match_data["player_b_id"],
        "surface": "clay",
        "tournament": " Edited Open ",
    }
    edited = client.put(f"/api/matches/{identifier}", json=payload).json()
    assert edited["tournament"] == "Edited Open"
    assert edited["winner_name"] == "Player Beta"
    assert edited["created_at"] == row["created_at"]
    with TestClient(create_app(db_path), base_url=ORIGIN, headers=HEADERS) as reopened:
        assert reopened.get(f"/api/matches/{identifier}").json() == edited
        stats = reopened.get(f"/api/players/{match_data['player_a_id']}/stats").json()
        assert (
            stats["matches"],
            stats["wins"],
            stats["losses"],
            stats["win_percentage"],
        ) == (1, 0, 1, 0)
        assert reopened.delete(f"/api/matches/{identifier}").status_code == 204
    assert client.get("/api/matches").json() == []
    assert client.delete(f"/api/matches/{identifier}").status_code == 404
    assert client.put("/api/matches/missing", json=match_data).status_code == 404


@pytest.mark.parametrize(
    "field,value",
    [
        ("played_on", "2026-02-29"),
        ("played_on", "20261112"),
        ("played_on", "2026-1-01"),
        ("played_on", "2026-11-12T12:00:00"),
        ("played_on", 1),
        ("played_on", True),
        ("tournament", "  "),
        ("tournament", "x" * 121),
        ("tournament", 5),
        ("surface", "Hard"),
        ("surface", "carpet"),
        ("winner_id", "unknown"),
        ("player_a_id", True),
        ("score", "6-0"),
    ],
)
def test_invalid_match_contract(client, match_data, field, value):
    assert (
        client.post("/api/matches", json={**match_data, field: value}).status_code
        == 422
    )
    assert client.get("/api/matches").json() == []


def test_opponents_and_winner_must_belong(client, match_data):
    assert (
        client.post(
            "/api/matches",
            json={**match_data, "player_b_id": match_data["player_a_id"]},
        ).status_code
        == 422
    )
    gamma = next(
        row["id"]
        for row in client.get("/api/players").json()
        if row["name"] == "Player Gamma"
    )
    assert (
        client.post("/api/matches", json={**match_data, "winner_id": gamma}).status_code
        == 422
    )
    assert (
        client.post(
            "/api/matches",
            json={**match_data, "player_a_id": "unknown", "winner_id": "unknown"},
        ).status_code
        == 404
    )


def test_seed_statistics_surface_splits_and_form_table_consistency(client, app):
    app.state.tennis.seed()
    stats = client.get("/api/players/p1/stats").json()
    assert (
        stats["matches"],
        stats["wins"],
        stats["losses"],
        stats["win_percentage"],
    ) == (5, 3, 2, 60)
    assert [row["surface"] for row in stats["surfaces"]] == [
        "hard",
        "clay",
        "grass",
        "indoor_hard",
    ]
    assert sum(row["matches"] for row in stats["surfaces"]) == stats["matches"]
    assert sum(row["wins"] for row in stats["surfaces"]) == stats["wins"]
    assert [row["match_id"] for row in stats["form"]] == ["m1", "m2", "m4", "m5", "m7"]
    assert [row["result"] for row in stats["form"]] == [
        "win",
        "loss",
        "loss",
        "win",
        "win",
    ]
    assert [row["cumulative_wins"] for row in stats["form"]] == [1, 1, 1, 2, 3]
    assert [row["cumulative_win_percentage"] for row in stats["form"]] == [
        100,
        50,
        33.33,
        50,
        60,
    ]
    assert [row["cumulative_matches"] for row in stats["form"]] == [1, 2, 3, 4, 5]
    for row in stats["form"]:
        match = client.get("/api/matches/" + row["match_id"]).json()
        assert row["result"] == ("win" if match["winner_id"] == "p1" else "loss")
        assert row["opponent_id"] in {match["player_a_id"], match["player_b_id"]} - {
            "p1"
        }


@pytest.mark.parametrize(
    "filters",
    [
        {},
        {"surface": "hard"},
        {"surface": "clay"},
        {"surface": "grass"},
        {"surface": "indoor_hard"},
        {"start": "2026-10-20", "end": "2026-11-19"},
        {"end": "2026-10-01"},
    ],
)
def test_reversed_head_to_head_invariant(client, app, filters):
    app.state.tennis.seed()
    forward = client.get(
        "/api/head-to-head",
        params={"player_a_id": "p1", "player_b_id": "p2", **filters},
    ).json()
    reverse = client.get(
        "/api/head-to-head",
        params={"player_a_id": "p2", "player_b_id": "p1", **filters},
    ).json()
    assert forward["history"] == reverse["history"]
    assert forward["matches"] == reverse["matches"]
    assert forward["player_a_wins"] == reverse["player_b_wins"]
    assert forward["player_b_wins"] == reverse["player_a_wins"]
    assert forward["player_a_win_percentage"] == reverse["player_b_win_percentage"]
    assert forward["player_b_win_percentage"] == reverse["player_a_win_percentage"]
    assert forward["player_a_wins"] + forward["player_b_wins"] == forward["matches"]


def test_half_open_dates_filter_every_stat_and_exclude_later_matches(client, app):
    app.state.tennis.seed()
    params = {"start": "2026-10-20", "end": "2026-11-19"}
    rows = client.get("/api/matches", params={**params, "player_id": "p1"}).json()
    assert [row["id"] for row in rows] == ["m5", "m4"]
    stats = client.get("/api/players/p1/stats", params=params).json()
    assert (
        stats["matches"],
        stats["wins"],
        stats["losses"],
        stats["win_percentage"],
    ) == (2, 1, 1, 50)
    assert [row["match_id"] for row in stats["form"]] == ["m4", "m5"]
    assert [row["cumulative_win_percentage"] for row in stats["form"]] == [0, 50]
    h2h = client.get(
        "/api/head-to-head", params={**params, "player_a_id": "p1", "player_b_id": "p2"}
    ).json()
    assert h2h["matches"] == h2h["player_b_wins"] == 1
    future = {
        "player_a_id": "p1",
        "player_b_id": "p2",
        "winner_id": "p1",
        "played_on": "2026-11-19",
        "tournament": "Later Synthetic Event",
        "surface": "hard",
    }
    create(client, future)
    assert client.get("/api/players/p1/stats", params=params).json() == stats
    assert len(client.get("/api/matches", params={"start": "2026-11-19"}).json()) == 3
    assert len(client.get("/api/matches", params={"end": "2026-10-08"}).json()) == 1
    hard = client.get("/api/players/p1/stats?surface=hard&end=2026-11-19").json()
    assert hard["matches"] == hard["wins"] == 2
    assert all(row["surface"] == "hard" for row in hard["form"])


def test_empty_player_has_no_invented_statistics(client, app):
    app.state.tennis.seed()
    stats = client.get("/api/players/p5/stats").json()
    assert stats["matches"] == stats["wins"] == stats["losses"] == 0
    assert stats["win_percentage"] is None
    assert stats["form"] == []
    assert all(
        row["matches"] == 0 and row["win_percentage"] is None
        for row in stats["surfaces"]
    )
    h2h = client.get("/api/head-to-head?player_a_id=p1&player_b_id=p5").json()
    assert h2h["history"] == []
    assert h2h["player_a_win_percentage"] is h2h["player_b_win_percentage"] is None


@pytest.mark.parametrize(
    "filters",
    [
        {"start": "bad"},
        {"end": "2026-02-30"},
        {"start": "2026-11-01", "end": "2026-11-01"},
        {"start": "2026-11-02", "end": "2026-11-01"},
        {"surface": "carpet"},
    ],
)
def test_filter_validation_is_shared(client, app, filters):
    app.state.tennis.seed()
    for path in [
        "/api/matches",
        "/api/players/p1/stats",
        "/api/head-to-head?player_a_id=p1&player_b_id=p2",
    ]:
        assert (
            client.get(
                path,
                params={
                    **filters,
                    **(
                        {"player_a_id": "p1", "player_b_id": "p2"}
                        if "head-to-head" in path
                        else {}
                    ),
                },
            ).status_code
            == 422
        )


def test_unknown_resources_and_invalid_comparison(client):
    for path in [
        "/api/players/missing",
        "/api/players/missing/stats",
        "/api/matches/missing",
        "/api/matches?player_id=missing",
        "/api/head-to-head?player_a_id=missing&player_b_id=other",
    ]:
        assert client.get(path).status_code == 404
    assert (
        client.get("/api/head-to-head?player_a_id=same&player_b_id=same").status_code
        == 422
    )


def test_database_constraints_and_failed_update_rollback(client, match_data, app):
    item = create(client, match_data)
    for statement in [
        "UPDATE matches SET player_b_id=player_a_id",
        "UPDATE matches SET winner_id='missing'",
        "UPDATE matches SET surface='carpet'",
    ]:
        with (
            pytest.raises(sqlite3.IntegrityError),
            app.state.tennis.database.connect(write=True) as conn,
        ):
            conn.execute(
                "UPDATE matches SET tournament='Must roll back' WHERE id=?",
                (item["id"],),
            )
            conn.execute(statement)
        assert client.get(f"/api/matches/{item['id']}").json() == item
    with app.state.tennis.database.connect(write=True) as conn:
        conn.execute(
            "CREATE TRIGGER fail_update AFTER UPDATE ON matches "
            "BEGIN SELECT RAISE(ABORT,'injected failure'); END"
        )
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tennis.save_match(
            MatchInput(**{**match_data, "winner_id": match_data["player_b_id"]}),
            item["id"],
        )
    assert client.get(f"/api/matches/{item['id']}").json() == item


def test_ordering_stable_for_same_day_and_profile_rename(client, match_data):
    first = create(client, match_data)
    second = create(client, match_data)
    assert [row["id"] for row in client.get("/api/matches").json()] == sorted(
        [first["id"], second["id"]]
    )
    stats = client.get(f"/api/players/{match_data['player_a_id']}/stats").json()
    assert [row["match_id"] for row in stats["form"]] == sorted(
        [first["id"], second["id"]]
    )
    assert (
        client.put(
            f"/api/players/{match_data['player_a_id']}",
            json={"name": "Updated Fictional Name"},
        ).status_code
        == 200
    )
    assert (
        client.get(f"/api/matches/{first['id']}").json()["winner_name"]
        == "Updated Fictional Name"
    )


def test_seed_once_and_refuse_existing_data(client, app):
    app.state.tennis.seed()
    assert len(client.get("/api/players").json()) == 5
    assert len(client.get("/api/matches").json()) == 8
    assert client.delete("/api/matches/m1").status_code == 204
    app.state.tennis.seed()
    assert len(client.get("/api/matches").json()) == 7


def test_seed_rejects_existing_players(client, match_data, app):
    with pytest.raises(ValueError, match="empty"):
        app.state.tennis.seed()
    assert len(client.get("/api/players").json()) == 3


def test_seed_failure_rolls_back_players_and_matches(client, app):
    with app.state.tennis.database.connect(write=True) as conn:
        conn.execute(
            "CREATE TRIGGER fail_match BEFORE INSERT ON matches "
            "BEGIN SELECT RAISE(ABORT,'injected failure'); END"
        )
    with pytest.raises(sqlite3.IntegrityError):
        app.state.tennis.seed()
    assert client.get("/api/players").json() == []
    assert client.get("/api/matches").json() == []
