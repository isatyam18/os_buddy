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

## Safe extension points

Keep shared size limits in the contract. Update both validators and test fixtures when changing a field. Use record UIDs rather than display order for mutations. `persist` validates, reconciles remote changes, writes history and acknowledges IndexedDB completion. The browser and SQLite revisions are independent. Only explicit sync transfers planner records.

The SQLite owner and expected revision are verified under a write transaction before applying a delta. A delta replaces metadata, upserts or removes selected rows and supplies their resulting collection order. The server reconstructs and validates the result before saving it. Existing full snapshots remain supported. The client currently reads a full snapshot on Sync and the server still reconstructs records for verification.

The local Python application is intended for one trusted computer. Keep server code and stored profiles off public static hosts.
