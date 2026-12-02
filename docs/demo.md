# Local demonstration

Baseline uses a real local FastAPI API and SQLite database. All player profiles, tournaments and matches are fictional. No public full-stack service or prediction claim is made.

## Start and inspect

Follow the [README installation](../README.md#install-and-run), then run:

```sh
backend/.venv/bin/python -m tennis --db .data/tennis.sqlite --frontend frontend/dist --port 8033 --seed
```

Open `http://127.0.0.1:8033`. The default interval is October 1 inclusive to December 1 exclusive, 2026. A fresh seed contains Maya Rowan, Eli Mercer, Noor Vale, Kai Linden and Alex River, plus eight matches. Maya has five matches, three wins and two losses (60%); Eli has five, two and three (40%). Maya/Eli head-to-head contains three matches with wins 2–1. Alex has no recorded matches.

## Reproducible walkthrough

1. Search/select players, inspect their profiles and compare Maya with Eli. Swap the players; associated counts swap while the match history stays the same.
2. Set `[2026-10-20, 2026-11-19)`. Maya has two included matches with one win and one loss; head-to-head includes only the October 20 Eli win.
3. Clear date changes and select hard court. Maya has two wins from two matches; the hard-court head-to-head is the October 2 Maya win. Open surface/form data tables to compare exact values.
4. Select Alex River and inspect the explicit empty-history state and null percentage presentation.
5. Add a fictional match through the form, reload, edit its winner or surface, then test cancellation and confirmation of deletion. Restarting with the same database preserves committed changes.
6. Keep all data fictional. No score prediction, betting, scraping or real player connection occurs.

The eight-test browser suite passed against the production frontend and actual local API/database. It exercised these workflows, persistence through reload, chart/table/API agreement, network recovery and three responsive widths. The separate installed-wheel check also verified persistence after a process restart. See [verification](verification.md) for measured scope. The application is **Implemented**, with source publication and matching CI verified in the [release checkpoint](release.md). At that application-release checkpoint, portfolio/index integration was pending and tracked separately in the consolidated batch report; personal learning remains pending.

## Screenshots

All three actual captures were visually reviewed and passed. Each was taken after the suite confirmed the exact eight seeded match IDs; the dataset has five fictional players, while Maya's selected table displays her five matches. The mobile table deliberately scrolls inside its own region without document overflow.

- [Mobile, 375px](screenshots/tennis-375.png)
- [Tablet, 768px](screenshots/tennis-768.png)
- [Desktop, 1440px](screenshots/tennis-1440.png)

![Baseline desktop with player statistics, form, head-to-head comparison and match history](screenshots/tennis-1440.png)

## Limits

The app handles singles match results rather than point/set scoring. It has no authentication or public deployment. The chronological form curve reports the selected match history; it is not an Elo rating or forecast. Elo remains the reserved independent challenge.
