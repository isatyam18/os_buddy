# Personal maintenance notes

I use these steps to update the dataset and rebuild OS Buddy. Start with the [local setup](../README.md#run-the-python-app) and use synthetic records when testing. Keep private notes and credentials outside the project. Record sources and license requirements in [README credits](../README.md#credits-and-acknowledgements).

## Where to start

Use the [source map](../README.md#how-it-works) to locate the code. Edit templates and Python sources, then rebuild the generated `index.html` with `python app.py build`. Use UTC timestamps ending in Z for exact event times and YYYY-MM-DD for date-only events.

- `data/routes.json` maps program IDs to the display name, tracker title, category and notes. Keep tracker titles aligned with `programs.json` and `funding.json`.
- `data/historyData.json` holds yearly source links. `listings.json` contains program project counts. `catalog.json` and `snapshot.json` supply the original research directory and GSoC evidence. `projectSamples.json` supplies non-GSoC repository samples.
- `data/plan.json` and `schema.json` define the starting plan and form fields.
- `js/` manages browser-only actions, including filters, personal records, downloads and PR refresh. `css/layout.css` controls layout.

## Safe extension points

Keep shared size limits in the contract. Update both validators and test fixtures when changing a field. Use record UIDs rather than display order for mutations. `persist` validates, reconciles remote changes, writes history and acknowledges IndexedDB completion. The browser and SQLite revisions are independent. Only explicit sync transfers planner records.

The SQLite owner and expected revision are verified under a write transaction before applying a delta. A delta replaces metadata, upserts or removes selected rows and supplies their resulting collection order. The server reconstructs and validates the result before saving it. Existing full snapshots remain supported. The client currently reads a full snapshot on Sync and the server still reconstructs records for verification.

The Python server is intended for one trusted computer. Keep it on loopback and protect local profiles.

## Correcting data

Include the official URL, program year, exact project name and a short reason for each change. Check for renamed projects and umbrella organizations. Add one evidence link per confirmed year. Verify funding independently. Preserve ordering for old backups that use numeric shortlist positions. Review the capacity counts and update the methodology and tests when the snapshot changes.

## Checking GSoC rosters

Run `python -m scripts.updates --through 2026` with internet access to compare the official 2024–2026 lists with the GSoC entries in `data/historyData.json`. Read the ignored report at `.agent/gsoc-2026.json`. Use `python -m scripts.updates --through 2027` once the next roster is public. A failed check leaves the previous report in place.

The script recognizes identifiers from existing source links. New candidates need the same identifier in all three years. Check renames, mergers and umbrella projects by hand. The script leaves rankings, dates and source files unchanged. Review other programs using their own archives.

## Annual data review

Run `python -m scripts.updates --year 2026` to refresh [all 14 program views](../README.md#refresh-all-14-program-tabs). Append `--watch` for a daily check while the command stays open. Ctrl+C stops it. Look in Community or `.agent/updates.json`. Reopen Community after each refresh.

`scripts/updates.py` combines annual and current records. `osbuddy/program_sources.py` defines coverage labels, additional parsers and LFX pagination. Keep coverage keys aligned with `data/routes.json`. Haskell shares the GSoC response. Open Mainframe shares the LFX catalog. An incomplete directory must not replace the previous successful data. Check candidates, missing names and aliases against source pages before editing rankings or dates. The latest report keeps one selected year at a time.

Use synthetic responses in `tests/test_updates.py` when changing parsers. After a real refresh, run `python tests/browser_server.py --rosters` to check all 14 panels on the running local server.

The Community tab exports local corrections as JSON. Review its source, year, name and proposed change manually. Never import arbitrary files directly into the dataset. Credit a public handle only with its owner's consent.

`python -m scripts.updates --year 2026 --monitor` checks sources and writes local review material under `.agent/`. An incomplete roster retains the last good evidence. By default an empty roster or a drop below half of a same-year baseline of at least five records triggers review. Adjust `--minimum-ratio` between 0 and 1 where the program requires it. Confirm source changes directly before accepting a reduction.

Page fetches retry transient network failures and selected gateway errors up to three total attempts. Respect rate limiting. Monitor checks and refresh writers take an OS lock. Timestamped reports preserve failures. Refresh does not publish rankings. Run checks locally to keep the reports.

Use `python -m scripts.review preview .agent/changes.json` before applying a reviewed change. Reviewed JSON is authoritative. A pending-review marker allows the next apply or rollback to repair the generated page after interruption if the JSON matches a recorded generation. If the marker reports unexpected content, preserve both files and inspect the difference first. Rebuild the page and run `python -m tests.test_distribution` before sharing.

## Review format

Place a JSON array in `.agent/changes.json`. Each entry needs a public HTTPS source with no query string, a date checked and a program key from `data/routes.json`. The following example records an existing decision.

```json
[
  {
    "kind": "funding",
    "program": "mainframe",
    "name": "Zowe",
    "year": 2026,
    "value": "Unpaid",
    "source": "https://mentorship.linuxfoundation.org/programs",
    "checked": "2026-12-27"
  }
]
```

| Kind | Value |
| --- | --- |
| funding | Stipend, Unpaid, Varies by listing, No stipend advertised, Unknown or Historical |
| capacity | Nonnegative integer count for the comparison year |
| community | Object with topic, url and refs. Each of the three required year strings maps to a list of public links. |
| activity | Reviewed 90-day cohort described below. |
| retire | The boolean true removes a community from the reviewed comparison. Preserve its history in the base data. |
| event | Date or UTC timestamp matching the year. The name identifies the event within that program and year. |

Preview with `python -m scripts.review preview .agent/changes.json`. Apply an individual entry with `python -m scripts.review apply .agent/changes.json --item 1`. Omitting the item applies the complete batch. A saved review file in `.agent/reviews/` is a complete prior overlay. Pass its path to `python -m scripts.review rollback` to restore it. Review and rollback rebuild the page. Run `python -m unittest discover -s tests` to check the result.

Annual reviews written by `python -m scripts.season YEAR --write` keep a copy of the current JSON files in a year folder under `.agent/seasons/<timestamp>/`. For a cycle rollover, update the reviewed comparison end in `osbuddy/cycle.py`, check three-year links, archive metrics, event dates, funding provenance and overlay years together. Keep the 219-entry archive and data/legacy.json fixed. The Directory displays reviewed program ranks alongside the archive. Verify new public claims against primary sources.

## Verification

Start in the [project environment](../README.md#run-the-python-app). Install Chrome and Node.js. The [checks workflow](../.github/workflows/checks.yml) pins the development tools. Run these commands from the project root in PowerShell.

```powershell
python -m pip install coverage==7.15.2 mypy==1.16.1 ruff==0.17.0
python -m ruff check .
python -m ruff format --check .
python -m mypy
python app.py build
python -m coverage run -m unittest discover -s tests
python -m coverage report
npm ci --ignore-scripts
npm test
python tests/browser_server.py
```

Use Chrome by default. For Playwright Firefox or WebKit install the engine and set `OSB_BROWSER` to `firefox` or `webkit`. Browser profiles and fixtures are synthetic. The planner test also checks that the contribution list renders at most 24 cards with 10,000 synthetic records.

Check zoom, keyboard-only navigation and blocked storage separately. The tests compare the checked-in offline page with a fresh render.

### Redistribution review

The regular suite warns while all four decisions are pending. It rejects partial or stale approvals. Run `python -m tests.test_distribution` for the strict [pre-publication check](sources.md). It exits unsuccessfully until the review is complete.

### Manual checks still required

- With a configured local OAuth app and a test account, start sign-in from Sync. Cancel once, then complete sign-in and verify the expected account. Disconnect and verify the local planner remains. Keep authorization values out of logs and reports.
- On a physical narrow phone, add a contribution, open the keyboard, save, rotate the device and reload. Verify that controls remain reachable and the contribution appears exactly once.
- With a screen reader, check skip navigation, the current page, dialog name, required fields, error announcements, save status and focus return after closing the editor. Record the operating system, browser and assistive technology versions separately.

The checks workflow runs Python, Chrome and the local server tests on pushes and pull requests. Run it manually to include Firefox and WebKit. Security checks include secret scanning, CodeQL and dependency review on public pull requests. If a browser fails to launch, verify that its engine is installed.

## Activity evidence

Use public aggregate counts and omit author identifiers. A rolling sample is a quick check. To reproduce the 90-day historical metric, prepare a JSON array of normalized PRs from one public repository. Each unique row has repo, number, created_at, bot, first_peer_review and merged_at. Use UTC timestamps with an offset. Use null for missing reviews and merges. Exclude self-reviews and automated accounts before selecting the earliest peer review. Include opened PRs regardless of outcome.

```sh
python -m scripts.measurements example/project --events .agent/events.json --period 2026-01-01 2026-04-01 2026-05-01
```

The period includes the opening day and excludes the end day. Supply at least 30 days of follow-up. For an activity review use the standard change fields with kind **activity**. Its value contains PRs, reviews7d, merged30d, start, end and sampleRepo. Include a public source, verify the cohort and preview the changes. Single-repository overrides receive the subproject discount. Keep public discussion and capacity measurements separate. The original raw archive is not bundled.
