# Research lifecycle

`python updates.py --year 2026 --monitor` checks sources and writes local review material under `.agent/`. An incomplete roster retains the last good evidence. By default an empty roster or a drop below half of a same-year baseline of at least five records triggers review. Adjust `--minimum-ratio` between 0 and 1 where the program requires it. Confirm source changes directly before accepting a reduction.

Page fetches retry transient network failures and selected gateway errors up to three total attempts. Respect rate limiting. Monitor checks and refresh writers take an OS lock. Timestamped reports preserve failures. Refresh does not publish rankings. The [scheduled workflow](../.github/workflows/refresh.yml) runs weekly only when `OSB_REFRESH=enabled`. A manual dispatch also runs the check. Reports on the runner are temporary. Run the command locally to inspect the files.

Use `review.py preview` before applying a reviewed change. Reviewed JSON is authoritative. A pending-review marker allows the next apply or rollback to repair the generated page after interruption if the JSON matches a recorded generation. If the marker reports unexpected content, preserve both files and inspect the difference first. Rebuild the page and run package verification before sharing.
