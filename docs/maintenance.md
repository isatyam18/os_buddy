# Personal maintenance notes

I use these steps to update the dataset and rebuild OS Buddy. Start with the [local setup](../README.md#run-the-python-app) and use synthetic records when testing. Keep private notes and credentials outside the project. Record sources and license requirements in [Attributions](../ATTRIBUTIONS.md).

## Where to start

Use the [source map](../README.md#how-it-works) and [architecture guide](architecture.md) to locate the code. Edit templates and Python sources, then rebuild the generated `index.html` with `python app.py build`. Use UTC timestamps ending in Z for exact event times and YYYY-MM-DD for date-only events.

- `data/routes.json` maps program IDs to the display name, tracker title, category and notes. Keep tracker titles aligned with `programs.json` and `funding.json`.
- `data/historyData.json` holds yearly source links. `listings.json` contains program project counts. `catalog.json` and `snapshot.json` supply the original research directory and GSoC evidence. `projectSamples.json` supplies non-GSoC repository samples.
- `data/plan.json` and `schema.json` define the starting plan and form fields.
- `js/` manages browser-only actions, including filters, personal records, downloads and PR refresh. `css/site.css` controls layout.

## Correcting data

Include the official URL, program year, exact project name and a short reason for each change. Check for renamed projects and umbrella organizations. Add one evidence link per confirmed year. Verify funding independently. Preserve ordering for old backups that use numeric shortlist positions. Review the capacity counts and update the methodology and tests when the snapshot changes.

## Checking GSoC rosters

Run `python refresh.py` with internet access to compare the official 2024–2026 lists with the GSoC entries in `data/historyData.json`. Read the ignored report at `.agent/gsoc-2026.json`. Use `python refresh.py --through 2027` once the next roster is public. A failed check leaves the previous report in place.

The script recognizes identifiers from existing source links. New candidates need the same identifier in all three years. Check renames, mergers and umbrella projects by hand. The script leaves rankings, dates and source files unchanged. Review other programs using their own archives.

## Annual data review

Run `python updates.py --year 2026` to refresh [all 14 program views](../README.md#refresh-all-14-program-tabs). Append `--watch` for a daily check while the command stays open. Ctrl+C stops it. Look in Community or `.agent/updates.json`. Reopen Community after each refresh.

`updates.py` combines annual and current records. `program_sources.py` defines coverage labels, additional parsers and LFX pagination. Keep coverage keys aligned with `data/routes.json`. Haskell shares the GSoC response. Open Mainframe shares the LFX catalog. An incomplete directory must not replace the previous successful data. Check candidates, missing names and aliases against source pages before editing rankings or dates. The latest report keeps one selected year at a time.

Use synthetic responses in `tests/test_updates.py` when changing parsers. After a real refresh, set `OSB_TEST_ROSTERS=1` in the browser test environment to check all 14 panels on the running local server.

The Community tab exports local corrections as JSON. Review its source, year, name and proposed change manually. Never import arbitrary files directly into the dataset. Credit a public handle only with its owner's consent.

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

Preview with `python review.py preview .agent/changes.json`. Apply an individual entry with `python review.py apply .agent/changes.json --item 1`. Omitting the item applies the complete batch. A saved review file in `.agent/reviews/` is a complete prior overlay. Pass its path to `python review.py rollback` to restore it. Review and rollback rebuild the page. Repackage the ZIP separately.

For a cycle rollover, update the reviewed comparison end in `cycle.py`, check three-year links, archive metrics, event dates, funding provenance and overlay years together. Keep the 219-entry archive and data/legacy.json fixed. The Directory displays reviewed program ranks alongside the archive. Verify new public claims against primary sources.

## Verification

Run the [local checks](testing.md) with synthetic records. The coverage floor is 90%. Review dependency pins and GitHub Actions revisions manually. Run the dependency audits in [checks.yml](../.github/workflows/checks.yml) before changing a pin. Use the [deployment guide](deployment.md) to verify a local package.

## Activity evidence

Use public aggregate counts and omit author identifiers. A rolling sample is a quick check. To reproduce the 90-day historical metric, prepare a JSON array of normalized PRs from one public repository. Each unique row has repo, number, created_at, bot, first_peer_review and merged_at. Use UTC timestamps with an offset. Use null for missing reviews and merges. Exclude self-reviews and automated accounts before selecting the earliest peer review. Include opened PRs regardless of outcome.

```sh
python measurements.py example/project --events .agent/events.json --period 2026-01-01 2026-04-01 2026-05-01
```

The period includes the opening day and excludes the end day. Supply at least 30 days of follow-up. For an activity review use the standard change fields with kind **activity**. Its value contains PRs, reviews7d, merged30d, start, end and sampleRepo. Include a public source, verify the cohort and preview the changes. Single-repository overrides receive the subproject discount. Keep public discussion and capacity measurements separate. The original raw archive is not bundled.
