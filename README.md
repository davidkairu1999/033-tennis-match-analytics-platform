# Baseline — Tennis Match Analytics Platform

Project 033 of Project 100, Level 4 — Full-Stack Engineering. A React/TypeScript and FastAPI application for fictional singles matches, player profiles, surface statistics and head-to-head comparisons backed by SQLite.

**Implemented — local verification and source release PASS.** The published application passed 83 backend tests, 22 frontend tests and eight real full-stack browser tests, with a matching successful CI run. See the [verified release checkpoint](docs/release.md). Personal documentation review, walkthrough and independent practice remain pending; the project is not Completed.

## Install and run

Use Python 3.12 and Node 24.22.3 (`.nvmrc`). Dependencies remain in project-local environments.

```sh
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements-dev.txt
backend/.venv/bin/python -m pip install --no-build-isolation -e backend
cd frontend
npm ci
npm run build
cd ..
backend/.venv/bin/python -m tennis --db .data/tennis.sqlite --frontend frontend/dist --port 8033 --seed
```

Open `http://127.0.0.1:8033`. The production frontend and actual Python API share that loopback origin. Use `--seed` for the UI startup: it creates the five fictional player profiles expected by the initial selections and eight October–November 2026 matches once. Restarting the same database preserves edits.

For frontend development, keep the backend on port 8033 and run `npm run dev` inside `frontend`; Vite listens on loopback port 5033 and proxies `/api`. The educational API has no authentication and must remain local. No paid service or private data is needed.

## Features and semantics

- Search/select player profiles, compare opponents and swap selection order.
- Create, edit and confirm deletion of persisted singles match records.
- Record calendar dates, tournament labels, winner and hard/clay/grass/indoor-hard surface.
- Explore overall and surface-specific wins/losses, chronological form, head-to-head results and accessible data tables.
- Apply common date/surface filters to the displayed evidence, with loading, empty, validation, failure and retry states.

The start date is included and the end date is excluded. A win percentage is wins divided by matches in the selected population, rounded to two decimal places. Empty histories have a null percentage displayed as **No matches**. Form statistics accumulate only the filtered chronological history. Opponents must differ, and the winner must be one of them.

All records are fictional. There is no live scraping, wagering, prediction service, real athlete analysis or public Python backend. Elo ratings are deliberately unimplemented and reserved for independent practice.

## Verify

```sh
cd backend
.venv/bin/ruff check --config pyproject.toml . ../scripts
.venv/bin/ruff format --config pyproject.toml --check . ../scripts
.venv/bin/pytest --cov=tennis --cov-branch --cov-report=term-missing --cov-report=json
.venv/bin/python -m pip check
.venv/bin/pip-audit --disable-pip --no-deps -r requirements-dev.txt
.venv/bin/python -m build --no-isolation
cd ..
backend/.venv/bin/python scripts/verify_wheel.py
cd frontend
npm ci
npm run lint
npm run typecheck
npm test
npm run build
PLAYWRIGHT_BROWSERS_PATH=../.qa/browsers npx playwright install chromium
npm run test:e2e
npm audit
```

`npm test` measures V8 coverage. Playwright starts an isolated real backend and SQLite database, drives the production frontend and captures screenshots. Leave port 8033 free. CI installs Chromium's required system dependencies. Installed-wheel checks use a fresh environment and real HTTP.

See [architecture](docs/architecture.md), [verification](docs/verification.md), [demonstration](docs/demo.md), [learning guide](docs/learning-guide.md) and [project report](docs/project-report.md). Local generated API references are `/docs` and `/openapi.json`.
