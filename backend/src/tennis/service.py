"""Shared match selection powers every count, comparison, and form point."""

import sqlite3
from datetime import UTC, datetime
from uuid import uuid4

from .db import Database
from .models import SURFACES, MatchInput, PlayerInput, valid_date

SELECT_MATCH = """SELECT m.*,a.name AS player_a_name,b.name AS player_b_name,
w.name AS winner_name FROM matches m
JOIN players a ON a.id=m.player_a_id JOIN players b ON b.id=m.player_b_id
JOIN players w ON w.id=m.winner_id"""
SELECT_PLAYER = "SELECT id,name,hand,bio,created_at FROM players"


class MissingResource(ValueError):
    pass


class Conflict(ValueError):
    pass


def now() -> str:
    return datetime.now(UTC).isoformat()


def percentage(wins: int, matches: int) -> float | None:
    return round(wins * 100 / matches, 2) if matches else None


def performance(rows: list[dict], player_id: str) -> dict:
    wins = sum(row["winner_id"] == player_id for row in rows)
    return {
        "matches": len(rows),
        "wins": wins,
        "losses": len(rows) - wins,
        "win_percentage": percentage(wins, len(rows)),
    }


class Tennis:
    def __init__(self, database: Database):
        self.database = database

    @staticmethod
    def _player(conn: sqlite3.Connection, identifier: str) -> dict:
        row = conn.execute(SELECT_PLAYER + " WHERE id=?", (identifier,)).fetchone()
        if row is None:
            raise MissingResource("Player does not exist")
        return dict(row)

    @staticmethod
    def _match(conn: sqlite3.Connection, identifier: str) -> dict:
        row = conn.execute(SELECT_MATCH + " WHERE m.id=?", (identifier,)).fetchone()
        if row is None:
            raise MissingResource("Match does not exist")
        return dict(row)

    def players(self, q: str = "") -> list[dict]:
        with self.database.connect() as conn:
            rows = [
                dict(row)
                for row in conn.execute(SELECT_PLAYER + " ORDER BY name_key,id")
            ]
        q = q.strip().casefold()
        return [row for row in rows if q in (row["name"] + " " + row["bio"]).casefold()]

    def player(self, identifier: str) -> dict:
        with self.database.connect() as conn:
            return self._player(conn, identifier)

    def save_player(self, data: PlayerInput, identifier: str | None = None) -> dict:
        with self.database.connect(write=True) as conn:
            duplicate = conn.execute(
                "SELECT id FROM players WHERE name_key=?", (data.name.casefold(),)
            ).fetchone()
            if duplicate is not None and duplicate["id"] != identifier:
                raise Conflict("A player with this name already exists")
            if identifier is None:
                identifier = str(uuid4())
                conn.execute(
                    "INSERT INTO players VALUES (?,?,?,?,?,?)",
                    (
                        identifier,
                        data.name,
                        data.name.casefold(),
                        data.hand,
                        data.bio,
                        now(),
                    ),
                )
            else:
                self._player(conn, identifier)
                conn.execute(
                    "UPDATE players SET name=?,name_key=?,hand=?,bio=? WHERE id=?",
                    (
                        data.name,
                        data.name.casefold(),
                        data.hand,
                        data.bio,
                        identifier,
                    ),
                )
            return self._player(conn, identifier)

    def match(self, identifier: str) -> dict:
        with self.database.connect() as conn:
            return self._match(conn, identifier)

    def save_match(self, data: MatchInput, identifier: str | None = None) -> dict:
        with self.database.connect(write=True) as conn:
            for player_id in (data.player_a_id, data.player_b_id):
                self._player(conn, player_id)
            timestamp = now()
            values = (
                data.player_a_id,
                data.player_b_id,
                data.winner_id,
                data.played_on,
                data.tournament,
                data.surface,
            )
            if identifier is None:
                identifier = str(uuid4())
                conn.execute(
                    "INSERT INTO matches VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        identifier,
                        *values,
                        timestamp,
                        timestamp,
                    ),
                )
            else:
                self._match(conn, identifier)
                conn.execute(
                    """UPDATE matches SET player_a_id=?,player_b_id=?,winner_id=?,
                             played_on=?,tournament=?,surface=?,updated_at=?
                             WHERE id=?""",
                    (*values, timestamp, identifier),
                )
            return self._match(conn, identifier)

    def delete_match(self, identifier: str) -> None:
        with self.database.connect(write=True) as conn:
            if (
                conn.execute("DELETE FROM matches WHERE id=?", (identifier,)).rowcount
                != 1
            ):
                raise MissingResource("Match does not exist")

    @staticmethod
    def _matches(
        conn: sqlite3.Connection,
        start: str | None,
        end: str | None,
        surface: str | None,
        player_id: str | None = None,
    ) -> list[dict]:
        if start is not None:
            valid_date(start)
        if end is not None:
            valid_date(end)
        if start and end and start >= end:
            raise ValueError("End date must be later than start date")
        clauses, values = [], []
        for value, clause in [
            (start, "m.played_on>=?"),
            (end, "m.played_on<?"),
            (surface, "m.surface=?"),
        ]:
            if value is not None:
                clauses.append(clause)
                values.append(value)
        if player_id is not None:
            clauses.append("(m.player_a_id=? OR m.player_b_id=?)")
            values.extend([player_id, player_id])
        where = " WHERE " + " AND ".join(clauses) if clauses else ""
        return [
            dict(row)
            for row in conn.execute(
                SELECT_MATCH + where + " ORDER BY m.played_on DESC,m.id ASC",
                values,
            )
        ]

    def matches(
        self,
        start: str | None,
        end: str | None,
        surface: str | None,
        player_id: str | None,
    ) -> list[dict]:
        with self.database.connect() as conn:
            if player_id is not None:
                self._player(conn, player_id)
            return self._matches(conn, start, end, surface, player_id)

    def statistics(
        self, identifier: str, start: str | None, end: str | None, surface: str | None
    ) -> dict:
        with self.database.connect() as conn:
            player = self._player(conn, identifier)
            rows = self._matches(conn, start, end, surface, identifier)
        ordered = sorted(rows, key=lambda row: (row["played_on"], row["id"]))
        wins = 0
        form = []
        for count, row in enumerate(ordered, start=1):
            won = row["winner_id"] == identifier
            wins += won
            side = "player_b" if row["player_a_id"] == identifier else "player_a"
            form.append(
                {
                    "match_id": row["id"],
                    "played_on": row["played_on"],
                    "opponent_id": row[side + "_id"],
                    "opponent_name": row[side + "_name"],
                    "result": "win" if won else "loss",
                    "surface": row["surface"],
                    "tournament": row["tournament"],
                    "cumulative_matches": count,
                    "cumulative_wins": wins,
                    "cumulative_win_percentage": percentage(wins, count),
                }
            )
        return {
            "player": player,
            **performance(rows, identifier),
            "form": form,
            "surfaces": [
                {
                    "surface": name,
                    **performance(
                        [row for row in rows if row["surface"] == name], identifier
                    ),
                }
                for name in SURFACES
            ],
        }

    def head_to_head(
        self,
        player_a_id: str,
        player_b_id: str,
        start: str | None,
        end: str | None,
        surface: str | None,
    ) -> dict:
        if player_a_id == player_b_id:
            raise ValueError("Head-to-head players must differ")
        with self.database.connect() as conn:
            player_a = self._player(conn, player_a_id)
            player_b = self._player(conn, player_b_id)
            rows = self._matches(conn, start, end, surface, player_a_id)
        rows = [
            row
            for row in rows
            if player_b_id in {row["player_a_id"], row["player_b_id"]}
        ]
        a_wins = sum(row["winner_id"] == player_a_id for row in rows)
        b_wins = len(rows) - a_wins
        return {
            "player_a": player_a,
            "player_b": player_b,
            "matches": len(rows),
            "player_a_wins": a_wins,
            "player_b_wins": b_wins,
            "player_a_win_percentage": percentage(a_wins, len(rows)),
            "player_b_win_percentage": percentage(b_wins, len(rows)),
            "history": rows,
        }

    def seed(self) -> None:
        with self.database.connect(write=True) as conn:
            if conn.execute("SELECT 1 FROM metadata WHERE key='seeded'").fetchone():
                return
            if conn.execute("SELECT 1 FROM players LIMIT 1").fetchone():
                raise ValueError("Seed requires an empty tennis database")
            timestamp = "2026-12-01T12:00:00+00:00"
            players = [
                (
                    "p1",
                    "Maya Rowan",
                    "right",
                    "Fictional baseline player with an all-court game.",
                ),
                (
                    "p2",
                    "Eli Mercer",
                    "left",
                    "Fictional left-handed player with a varied serve.",
                ),
                (
                    "p3",
                    "Noor Vale",
                    "right",
                    "Fictional clay-court player who builds long rallies.",
                ),
                (
                    "p4",
                    "Kai Linden",
                    "right",
                    "Fictional player developing an attacking indoor game.",
                ),
                (
                    "p5",
                    "Alex River",
                    "left",
                    "Fictional new player with no recorded matches.",
                ),
            ]
            conn.executemany(
                "INSERT INTO players VALUES (?,?,?,?,?,?)",
                [
                    (identifier, name, name.casefold(), hand, bio, timestamp)
                    for identifier, name, hand, bio in players
                ],
            )
            matches = [
                ("m1", "p1", "p2", "p1", "2026-10-02", "Autumn Open", "hard"),
                ("m2", "p1", "p3", "p3", "2026-10-08", "Terrace Classic", "clay"),
                ("m3", "p2", "p4", "p2", "2026-10-14", "Meadow Invitational", "grass"),
                ("m4", "p1", "p2", "p2", "2026-10-20", "Lantern Cup", "indoor_hard"),
                ("m5", "p1", "p4", "p1", "2026-11-03", "Harbor Open", "hard"),
                ("m6", "p2", "p3", "p3", "2026-11-10", "Terrace Finals", "clay"),
                ("m7", "p1", "p2", "p1", "2026-11-19", "Meadow Cup", "grass"),
                ("m8", "p3", "p4", "p4", "2026-11-26", "Lantern Finals", "indoor_hard"),
            ]
            conn.executemany(
                "INSERT INTO matches VALUES (?,?,?,?,?,?,?,?,?)",
                [(*row, timestamp, timestamp) for row in matches],
            )
            conn.execute("INSERT INTO metadata VALUES ('seeded','1')")
