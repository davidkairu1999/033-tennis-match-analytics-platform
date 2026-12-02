# Architecture

The production React frontend and FastAPI backend share a loopback origin. A typed API client validates unknown JSON with Zod; Pydantic validates server contracts. An explicit application factory owns configuration and an independently versioned SQLite database. There are no cross-repository runtime dependencies.

```mermaid
flowchart LR
  UI[Player comparison and match forms] --> Client[Typed client and runtime validation]
  Client --> API[FastAPI and Pydantic]
  API --> Service[Shared filters and tennis statistics]
  Service --> DB[Owned SQLite players and matches]
```

## Persistence and layers

`models.py` defines bounded profiles, match inputs and response contracts. `db.py` owns database identity, schema/path inspection and connection lifecycle. `service.py` implements CRUD and filtered statistics. `app.py` exposes HTTP routes; `__main__.py` starts Uvicorn on `127.0.0.1`.

| Table | Responsibility |
| --- | --- |
| `metadata` | Primary-key `key`, non-null `value`; ownership and seed markers; schema version also recorded in SQLite |
| `players` | Primary-key `id`, `name`, unique normalized `name_key`, right/left `hand`, `bio`, UTC `created_at` |
| `matches` | Primary-key `id`; foreign keys `player_a_id`, `player_b_id`, `winner_id`; `played_on`, `tournament`, `surface`, UTC `created_at`/`updated_at` |

Foreign keys require existing players. Constraints enforce distinct opponents, winner membership and supported surfaces. Values use parameterized SQL. Writes execute inside explicit transactions and failures roll back; connections close reliably. Read results are ordered deterministically. Startup rejects unrelated, unsupported or malformed databases and unsafe symlink/hardlink/sidecar paths. Existing files are inspected before write-capable access. These safeguards assume the documented local single-operator environment, not a hostile filesystem owner.

## Statistics and denominators

Supported surfaces are `hard`, `clay`, `grass` and `indoor_hard`. Every player-statistics response includes all four surface rows, even when a row has zero matches.

Date filters use `start <= played_on < end`; either bound may be omitted. The same date/surface predicates govern match history, overall statistics, surface statistics, form and head-to-head results. Only matches involving the selected player contribute to that player's record. Wins plus losses equal counted matches; percentage is `100 × wins / matches`, rounded to two decimal places. Empty populations return null percentages rather than invented performance.

Chronological form is ordered by ascending match date and ID. Each point reports that match's result and cumulative matches/wins/percentage within the selected filtered history. Later matches and excluded surfaces cannot contribute to earlier or filtered points. This is recorded form, not a prediction or rating model.

Head-to-head counts use the unordered pair of players while associating wins with the requested player labels. Reversing player A/B swaps their win counts and percentages but preserves the match count and ordered history. Match and head-to-head tables use descending date, then stable ID ordering. Opponents cannot be identical.

## HTTP surface

| Method and route | Purpose |
| --- | --- |
| `GET /api/health` | Application/schema health |
| `GET /api/players?q=...` | Search profiles by name/biography |
| `POST /api/players` | Create a validated profile through the API |
| `GET /api/players/{id}` / `PUT /api/players/{id}` | Read/update a profile through the API |
| `GET /api/matches` | List with optional `start`, `end`, `surface`, `player_id` |
| `POST /api/matches` | Create a validated singles match |
| `GET /api/matches/{id}` / `PUT /api/matches/{id}` / `DELETE /api/matches/{id}` | Read/update/delete a match |
| `GET /api/players/{id}/stats` | Filtered overall, surface and chronological statistics |
| `GET /api/head-to-head` | Compare `player_a_id`/`player_b_id` with common date/surface filters |

The browser focuses on profile selection and match management; profile create/update endpoints are API capabilities. Generated `/openapi.json` is the precise contract, and `/docs` renders a local reference without external scripts. Mutations require an exact allowed Origin and `X-Requested-With: Project100`, with JSON bodies where applicable. Host checks reject rebinding destinations. Unrestricted CORS is not enabled.

## UI and limits

The frontend presents searchable selectors, comparison controls, semantic tables, charts and confirmed match deletion. Runtime response validation prevents malformed payloads from entering typed state. Filters and selected players are visible so the population behind each statistic is explicit. Plain text is used for names, biographies and tournaments. Asynchronous loads, failures and empty populations receive distinct states.

This local educational app uses synthetic singles records only. No score-by-set rules, doubles, rankings, Elo, odds, betting, scraping or production scalability claim is included. SQLite serializes writes, while same-record edits follow last-writer-wins semantics. No authentication or public backend is provided. Automated tests and source review are not security certification or complete accessibility conformance.
