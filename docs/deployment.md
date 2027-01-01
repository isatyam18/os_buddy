# Packaging and deployment

## Current site

The [public dashboard](https://isatyam18.github.io/os_buddy/) is served from the root of `main`. GitHub Pages currently builds from the branch. A push can publish `index.html` and other repository files without invoking `release.py` or checking `OSB_PUBLICATION`. Disabling that variable alone does not stop branch deployments.

**The full review remains open.** Check the [source register](sources.md) and [full dashboard audit](full-dashboard-review.md). The public repository and its history are accessible independently of the site. Only the static planner belongs on Pages. Keep FastAPI, SQLite, credentials and personal exports local.

## Build locally

Run these commands from the project root in the [Python environment](../README.md#run-the-python-app). None deploys a site.

| Command | Output |
| --- | --- |
| `python app.py build` | Regenerates the offline `index.html` from the current data and templates |
| `python release.py` | Creates the full local preview in `dist/os-buddy-preview.zip` |
| `python release.py --blank` | Creates both the full preview and `dist/os-buddy-blank.zip` |
| `python release.py --blank --check-public` | Verifies and packages only the blank edition |
| `python release.py --check-public` | Requires the full review before writing the full ZIP |

Extract each archive into its own empty folder. Check the ZIP against the adjacent SHA-256 file. A failed build can leave an older ZIP in `dist/`. Check the command result before using an archive.

## Manual workflow

The [publication workflow](../.github/workflows/publish.yml) has three destinations. Preview uploads the reviewed blank ZIP. Release attaches that same edition to a GitHub release. Pages checks and extracts the full ZIP only. Both release and Pages require `OSB_PUBLICATION=enabled`. All destinations require successful quality and secret checks on `main`.

To replace branch publishing with the reviewed Pages workflow, follow these steps.

1. Resolve each source group in `docs/distribution.json` with evidence, reviewer, date and disposition. Inspect the full preview, including its embedded JSON and notices, before binding the digest. The blank review cannot authorize the full package.
2. Run the [verification suite](testing.md) and `python release.py --check-public`. Recheck whenever the packaged files change.
3. Select GitHub Actions as the Pages source and restrict the `github-pages` environment to `main`. Enable the variable, dispatch the workflow with destination `pages` and verify the deployed commit and dashboard. Disable the variable after publication.

## Rollback

For branch deployment, restore a reviewed static build through a new change on the publishing branch. For Actions, deploy a previously approved revision through the same checks. Verify the site and credits after rollback. For local database recovery, stop the server before restoring a compatible backup and its original encryption key.
