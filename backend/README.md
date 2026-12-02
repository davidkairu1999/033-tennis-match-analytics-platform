# Tennis Match Analytics API

Python 3.12 and FastAPI serve an owned SQLite database of fictional singles matches.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -e . -r requirements-dev.txt
.venv/bin/python -m tennis --db .data/tennis.sqlite3 --port 8033 --seed --frontend ../frontend/dist
```

Open http://127.0.0.1:8033. Generated local API documentation is at `/docs` and
OpenAPI JSON at `/openapi.json`. Mutations require an allowed `Origin` plus
`X-Requested-With: Project100`. There are no external feeds, predictions or odds.
See the repository README and docs for architecture, verification and learning.
