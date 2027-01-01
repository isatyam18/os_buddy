# Architecture and release boundaries

1. Python reads public JSON, validates historical records, applies reviewed overrides, computes ranks and renders Jinja templates. The static build and loopback server use the same context.
2. The browser reads the embedded public data. IndexedDB stores editable records, preferences and a previous copy under the current origin. New builds reconcile official fields when opening an existing planner. The immutable legacy index resolves positional saves.
3. Optional FastAPI endpoints query public GitHub data and store manual snapshots. SQLite transactions verify profile and revision. Browser merge logic handles different records. Conflicts require a decision. The shared planner rules live in data/contract.json.
4. Refresh and monitoring reports, snapshots and annual review packets remain under .agent. Review commands rebuild public data only after explicit selection. Monitor digests flag text changes and can include unrelated edits.
5. release.py packages an explicit asset list. Serve only the extracted ZIP on a dedicated, trusted static origin. A repository path alone does not isolate browser storage from other sites on the same origin. Avoid personal entries on shared origins.

## Recovery

Keep browser and stopped SQLite backups separately. Preserve the original encryption key. Restore reviewed data using review.py rollback. Before reverting code after a schema change, restore compatible copies in a test profile and verify saved counts.
