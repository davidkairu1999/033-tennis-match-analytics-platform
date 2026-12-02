"""Validated fictional player, match, and statistical response contracts."""

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Surface = Literal["hard", "clay", "grass", "indoor_hard"]
SURFACES = ("hard", "clay", "grass", "indoor_hard")
Identifier = Annotated[str, Field(strict=True, min_length=1, max_length=64)]


def valid_date(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("Use a calendar date in YYYY-MM-DD format")
    date.fromisoformat(value)
    return value


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PlayerInput(Contract):
    name: Annotated[str, Field(strict=True, min_length=1, max_length=80)]
    hand: Literal["right", "left"] = "right"
    bio: Annotated[str, Field(strict=True, max_length=500)] = ""

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("Player name cannot be blank")
        return value


class Player(PlayerInput):
    id: str
    created_at: str


class MatchInput(Contract):
    player_a_id: Identifier
    player_b_id: Identifier
    winner_id: Identifier
    played_on: str
    tournament: Annotated[str, Field(strict=True, min_length=1, max_length=120)]
    surface: Surface

    @field_validator("tournament")
    @classmethod
    def trim_tournament(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tournament cannot be blank")
        return value

    @field_validator("played_on")
    @classmethod
    def calendar_date(cls, value: str) -> str:
        return valid_date(value)

    @model_validator(mode="after")
    def match_participants(self):
        if self.player_a_id == self.player_b_id:
            raise ValueError("Match opponents must differ")
        if self.winner_id not in {self.player_a_id, self.player_b_id}:
            raise ValueError("Winner must be one of the match opponents")
        return self


class Match(MatchInput):
    id: str
    player_a_name: str
    player_b_name: str
    winner_name: str
    created_at: str
    updated_at: str


class Performance(Contract):
    matches: int
    wins: int
    losses: int
    win_percentage: float | None


class SurfacePerformance(Performance):
    surface: Surface


class FormPoint(Contract):
    match_id: str
    played_on: str
    opponent_id: str
    opponent_name: str
    result: Literal["win", "loss"]
    surface: Surface
    tournament: str
    cumulative_matches: int
    cumulative_wins: int
    cumulative_win_percentage: float


class PlayerStatistics(Performance):
    player: Player
    surfaces: list[SurfacePerformance]
    form: list[FormPoint]


class HeadToHead(Contract):
    player_a: Player
    player_b: Player
    matches: int
    player_a_wins: int
    player_b_wins: int
    player_a_win_percentage: float | None
    player_b_win_percentage: float | None
    history: list[Match]


class Health(Contract):
    status: Literal["ok"]
    application: Literal["project100-tennis"]
    schema_version: Literal[1]
