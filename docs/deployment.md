# Packaging and rollback

Build with `python app.py build` and `python release.py --blank`. Check both the ZIP and adjacent checksum. A blank planner omits the research inputs and uses a distinct storage key. It is a local preview. Never copy the whole project directory to a web host.

The full edition requires `python release.py --check-public`. Decisions in `distribution.json` must record a permitted or removed disposition, evidence, reviewer and ISO date for each category, plus the reviewed digest. Check the source inventory against all data files. A structured record cannot determine legal sufficiency.

Publication is manual. The workflow depends on reusable quality and secret checks, the public review gate and protected environments. Check the exact artifact for source notices and private material. Retain a previously approved ZIP with its checksum. To roll back a static release, use the previous approved version through the normal reviewed process. For SQLite rollback, stop the server and restore a compatible pre-migration copy.

## GitHub Pages

Keep the source private. Check [Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) for the repository owner before using the workflow. A private repository needs an eligible plan. Public Pages content can be downloaded by anyone. Do not expose the source repository to enable hosting.

1. Resolve the remaining questions in [the full review](sources.md) and record the evidence in the full review manifest. Run `python app.py build` and `python release.py` for a private preview. Review the actual ZIP, including embedded JSON, before recording its digest.
2. Verify `python release.py --check-public` and run the [quality checks](testing.md). A blank package review cannot authorize the full dashboard.
3. After approval, use GitHub Actions as the Pages source, limit the github-pages environment to main, and enable the repository variable `OSB_PUBLICATION`. Dispatch the manual workflow with destination `pages`. The Pages job verifies and extracts only the reviewed full ZIP. It never uploads the source tree or falls back to a blank planner.
4. Check the deployed project URL, all program tabs, rankings, funding and the footer credits. Server-only GitHub searches and SQLite sync remain local. Keep separate backups before moving browser records between origins. Disable publication again after release.
