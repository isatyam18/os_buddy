# Architecture

`python app.py` runs the loopback FastAPI server. `python app.py build` renders the Jinja2 page for offline use. Python owns the catalog, scoring, public context and SQLite services. Browser JavaScript handles local interaction without requiring a server.

| Responsibility | Entry points |
| --- | --- |
| Public context, routes and templates | `app.py`, `templates/`, `presentation.py` |
| Ranking and evidence | `ranking.py`, `evidence.py`, `discovery.py` |
| Planner validation | `data/contract.json`, `js/state.js`, `storage.py` |
| Local transactions and recovery | `js/state.js`, `js/recovery.js`, `js/planner.js` |
| Account and revision checks | `accounts.py`, `storage.py`, `osbuddy/snapshots.py` |
| Single-writer updates | `osbuddy/maintenance.py`, `updates.py`, `review.py` |
| Packaging and blank data | `release.py`, `osbuddy/edition.py` |

## Data flow

1. Python reads public JSON, validates historical records, applies reviewed overrides, computes ranks and renders Jinja templates. The static build and loopback server use the same context.
2. The browser reads the embedded public data. IndexedDB stores editable records, preferences and up to four previous saves under the current origin. New builds reconcile official fields when opening an existing planner. The immutable legacy index resolves positional saves.
3. Optional FastAPI endpoints query public GitHub data and store manual snapshots. SQLite transactions verify profile and revision. Browser merge logic handles different records. Conflicts require a decision. The shared planner rules live in data/contract.json.
4. Refresh and monitoring reports, snapshots and annual review packets remain under `.agent/`. Review commands rebuild public data only after explicit selection. Monitor digests flag text changes and can include unrelated edits.
5. `release.py` packages an explicit asset list. Serve only the extracted ZIP on a dedicated, trusted static origin. A repository path alone does not isolate browser storage from other sites on the same origin. Avoid personal entries on shared origins.

## Safe extension points

Keep shared size limits in the contract. Update both validators and test fixtures when changing a field. Use record UIDs rather than display order for mutations. `persist` validates, reconciles remote changes, writes history and acknowledges IndexedDB completion. The browser and SQLite revisions are independent. Only explicit sync transfers planner records.

The SQLite owner and expected revision are verified under a write transaction before applying a delta. A delta replaces metadata, upserts or removes selected rows and supplies their resulting collection order. The server reconstructs and validates the result before saving it. Existing full snapshots remain supported. The client currently reads a full snapshot on Sync and the server still reconstructs records for verification.

The Python server is intended for one trusted computer. Keep it on loopback and protect local profiles.

## Recovery

Back up browser records and the stopped SQLite database separately. Preserve the original encryption key. Before reverting a schema change, restore a compatible copy in a test profile and verify saved counts. See [recovery](recovery.md), [research updates](data-pipeline.md) and [deployment](deployment.md).
