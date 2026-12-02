"""HTTP routes and loopback request boundary for the tennis application."""

import json
import re
from html import escape
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import FastAPI, Query, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .db import Database
from .models import (
    HeadToHead,
    Health,
    Match,
    MatchInput,
    Player,
    PlayerInput,
    PlayerStatistics,
    Surface,
)
from .service import Conflict, MissingResource, Tennis

DEFAULT_ORIGINS = ("http://127.0.0.1:8033", "http://127.0.0.1:5033")


def checked_origins(origins: tuple[str, ...]) -> tuple[str, ...]:
    for origin in origins:
        if not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}", origin):
            raise ValueError("Only exact http://127.0.0.1:PORT origins are supported")
        port = urlsplit(origin).port
        if port is None or not 1 <= port <= 65535:
            raise ValueError("Origin port is outside the supported range")
    if not origins:
        raise ValueError("At least one allowed origin is required")
    return origins


def create_app(
    database_path: Path,
    frontend_dir: Path | None = None,
    *,
    allowed_origins: tuple[str, ...] = DEFAULT_ORIGINS,
) -> FastAPI:
    """Create an independently configured app; import never opens a database."""
    origins = checked_origins(allowed_origins)
    hosts = {urlsplit(origin).netloc for origin in origins}
    service = Tennis(Database(database_path))
    app = FastAPI(
        title="Project 033 · Tennis Match Analytics",
        version="1.0.0",
        docs_url=None,
        redoc_url=None,
    )
    app.state.tennis = service

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        if (
            len(request.headers.getlist("host")) != 1
            or request.headers.get("host") not in hosts
        ):
            return JSONResponse({"detail": "Untrusted request host"}, status_code=400)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            if request.headers.getlist("origin") not in [
                [origin] for origin in origins
            ] or request.headers.getlist("x-requested-with") != ["Project100"]:
                return JSONResponse(
                    {"detail": "Mutation origin or request header rejected"},
                    status_code=403,
                )
            if (
                request.method in {"POST", "PUT", "PATCH"}
                and request.headers.get("content-type", "").split(";")[0]
                != "application/json"
            ):
                return JSONResponse({"detail": "Use application/json"}, status_code=415)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "connect-src 'self'; frame-ancestors 'none'"
        )
        return response

    @app.exception_handler(MissingResource)
    async def missing(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=404)

    @app.exception_handler(ValueError)
    async def invalid_value(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.get("/api/health", response_model=Health)
    def health():
        with service.database.connect() as conn:
            conn.execute("SELECT 1").fetchone()
        return {
            "status": "ok",
            "application": "project100-tennis",
            "schema_version": 1,
        }

    @app.exception_handler(Conflict)
    async def conflict(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=409)

    @app.get("/api/players", response_model=list[Player])
    def players(q: Annotated[str, Query(max_length=200)] = ""):
        return service.players(q)

    @app.post("/api/players", response_model=Player, status_code=201)
    def create_player(data: PlayerInput):
        return service.save_player(data)

    @app.get("/api/players/{identifier}", response_model=Player)
    def player(identifier: str):
        return service.player(identifier)

    @app.put("/api/players/{identifier}", response_model=Player)
    def update_player(identifier: str, data: PlayerInput):
        return service.save_player(data, identifier)

    @app.get("/api/matches", response_model=list[Match])
    def matches(
        start: str | None = None,
        end: str | None = None,
        surface: Surface | None = None,
        player_id: Annotated[str | None, Query(max_length=64)] = None,
    ):
        return service.matches(start, end, surface, player_id)

    @app.get("/api/matches/{identifier}", response_model=Match)
    def match(identifier: str):
        return service.match(identifier)

    @app.post("/api/matches", response_model=Match, status_code=201)
    def create_match(data: MatchInput):
        return service.save_match(data)

    @app.put("/api/matches/{identifier}", response_model=Match)
    def update_match(identifier: str, data: MatchInput):
        return service.save_match(data, identifier)

    @app.delete("/api/matches/{identifier}", status_code=204)
    def delete_match(identifier: str):
        service.delete_match(identifier)
        return Response(status_code=204)

    @app.get("/api/players/{identifier}/stats", response_model=PlayerStatistics)
    def statistics(
        identifier: str,
        start: str | None = None,
        end: str | None = None,
        surface: Surface | None = None,
    ):
        return service.statistics(identifier, start, end, surface)

    @app.get("/api/head-to-head", response_model=HeadToHead)
    def head_to_head(
        player_a_id: Annotated[str, Query(min_length=1, max_length=64)],
        player_b_id: Annotated[str, Query(min_length=1, max_length=64)],
        start: str | None = None,
        end: str | None = None,
        surface: Surface | None = None,
    ):
        return service.head_to_head(player_a_id, player_b_id, start, end, surface)

    @app.get("/docs", response_class=HTMLResponse, include_in_schema=False)
    def documentation():
        schema = app.openapi()
        operations = "".join(
            "<details><summary>"
            + escape(method.upper() + " " + path)
            + "</summary><pre>"
            + escape(json.dumps(operation, indent=2))
            + "</pre></details>"
            for path, methods in schema["paths"].items()
            for method, operation in methods.items()
        )
        return (
            "<!doctype html><html lang='en'><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>Tennis API reference</title><style>"
            "body{font:1rem system-ui;max-width:70rem;margin:2rem auto;padding:1rem}"
            "summary{cursor:pointer;padding:.8rem;background:#e9f1ef;margin-top:1rem}"
            "pre{white-space:pre-wrap;overflow-wrap:anywhere}"
            ":focus-visible{outline:3px solid #086b57}</style><main>"
            "<h1>Tennis API reference</h1><p>Generated from the OpenAPI contract. "
            "<a href='/openapi.json'>Download OpenAPI JSON</a>.</p>"
            "<p>Mutations require an allowed Origin and "
            "X-Requested-With: Project100 header. "
            "All players and matches are fictional.</p>"
            + operations
            + "<h2>Models</h2><pre>"
            + escape(json.dumps(schema.get("components", {}), indent=2))
            + "</pre></main></html>"
        )

    if frontend_dir is not None:
        directory = frontend_dir.resolve(strict=True)
        if not directory.is_dir() or not (directory / "index.html").is_file():
            raise ValueError("Frontend directory must contain a production index.html")
        app.mount("/", StaticFiles(directory=directory, html=True), name="frontend")
    return app
