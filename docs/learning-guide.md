# Learning guide

Personal documentation review, walkthrough and independent practice remain pending. Passing implementation checks do not establish learner mastery or a Completed milestone.

## Read in order

1. `backend/src/tennis/models.py`: opponents, winner membership, dates, surfaces and nullable percentages.
2. `backend/src/tennis/db.py`: ownership, foreign keys, constraints and transaction lifecycle.
3. `backend/src/tennis/service.py`: shared filtering, denominators, surface grouping, chronological form and symmetric comparisons.
4. `backend/src/tennis/app.py`: validated routes, request-origin boundaries and generated contracts.
5. `frontend/src/api.ts` and view components: response validation, player selection, filtered charts/tables and mutation recovery.
6. Backend tests and `frontend/e2e/tennis.spec.ts`: distinguish computation checks from real browser/API/database evidence.

## Predict and debug

- Reverse Maya/Eli selection. Predict which values swap and which match history must remain identical.
- Set the interval to `[2026-10-20, 2026-11-19)`. Explain why the October 20 match counts and the November 19 match does not.
- Select hard court and explain why the denominator changes for both overall and surface statistics.
- Select Alex River, who has no recorded matches. Explain why the percentage is null, not a fabricated zero-percent performance record.
- Make the last included match a loss. Recalculate each cumulative point and explain why earlier points are unchanged.
- Try to record a winner who is neither opponent. Trace validation through the API and database constraints.
- Interrupt an API request while editing a fictional match. Explain retained input, retry behavior and persisted state.

## Interview prompts

- What makes a pairwise comparison symmetric while its presentation remains directional?
- Why should a chart expose its denominator and a tabular alternative?
- How can filtering before accumulation differ from filtering already accumulated statistics?
- Why use both request validation and database constraints for opponent relationships?
- How do transaction rollback and stable ordering support reproducible evidence?
- What does a browser persistence test prove that a mocked component test cannot?

## Reserved independent challenge — unimplemented

Implement **chronological Elo rating history with a configurable K factor and surface-specific ratings**, using synthetic historical matches and focused tests. Define initialization, date/ID ordering, expected-score math, K-factor bounds and how surface histories relate to overall ratings. Recompute deterministically after historical edits, and distinguish ratings from predictions. Add API/frontend controls and tests yourself.

Elo is deliberately absent from the delivered implementation. Do not mark this exercise or the personal learning flags complete until the learner independently implements and explains it.
