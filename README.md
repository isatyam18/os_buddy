# OS Buddy

I built OS Buddy to choose where to contribute to open source. It brings program research, project comparisons and my weekly contribution tracker into one dashboard.

[Open the dashboard](https://isatyam18.github.io/os_buddy/) · [Run locally](#run-the-python-app) · [First steps](#your-first-ten-minutes) · [Rankings](#how-rankings-work) · [Backups](#keep-your-progress) · [Refresh data](#refresh-all-14-program-tabs) · [How it works](#how-it-works)

![OS Buddy dashboard showing project discovery, shared paid opportunities and upcoming deadlines](docs/dashboard.png)

[Mobile layout](docs/mobile.png) · [Dark mode](docs/dark.png) · [Personalization](docs/setup.png) · [Project comparison](docs/compare.png)

## Run the Python app

Use Python 3.11 or newer. From the project folder, run these commands in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

On macOS or Linux, use the following commands.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

Open [OS Buddy on your computer](http://127.0.0.1:8000/). Press **Ctrl+C** to stop the server. If the port is busy, run `python app.py --port 8001` and open [port 8001](http://127.0.0.1:8001/).

If PowerShell blocks activation, skip the activation step and use `.\.venv\Scripts\python.exe` in place of `python` for subsequent commands. You can reuse the same environment next time.

**Prefer to work offline?** Open `index.html` from the downloaded project folder. Keep `css/`, `js/` and `docs/` alongside it. The offline dashboard includes the directory, rankings, tracker and backups. Live GitHub search, bulk imports and repository samples require the Python app and internet access. Optional SQLite sync runs through the local server.

## Your first ten minutes

1. On **Dashboard**, choose **Personalize**. Set your weekly goal and leave skills empty to explore a mix of technologies.
2. Open **Explore** and save two or three promising projects. Select **Compare** to see funding, review activity and sample sizes side by side.
3. Open a program and choose **View evidence**. Follow the year links to check past participation. Confirm current deadlines, eligibility and funding on the program’s official site.
4. Read the project’s contribution guide. Choose **Log contribution** to record an issue, a next action and a follow-up date.
5. Return to **Progress** to log time. Use **Applications** and **Proposals** to develop an idea for a specific community.

For a **6–8 hour week**, spend one hour choosing an issue, four to six hours reproducing it and testing a fix, and one hour responding to feedback and updating the tracker.

## How rankings work

The dashboard covers **14 programs**. The directory and rankings answer different questions.

| View | Current snapshot | What it tells you |
| --- | ---: | --- |
| Directory | 219 entries | 183 GSoC 2026 organizations, 35 additional company projects and one cloud practice entry |
| Recurring communities | 165 entries across 8 programs | Which organizations or project families appeared in 2024, 2025 and 2026 |
| Ranked | 87 entries | Which recurring entries have enough evidence for a within-program comparison |
| Research only | 78 entries | Which recurring entries still need stronger evidence |

A community can appear in several programs. The 87 ranked and 78 research-only entries together make up the 165 recurring entries. The directory is a separate count.

**Funding** is a filter. **Shared paid opportunities** highlights communities that appear in multiple stipend programs. Check the individual listing before applying. A stipend for a selected project does not guarantee payment for a contribution.

Priority scores combine merge outcomes (30%), peer reviews or replies (25%), historical project capacity (25%) and public discussion activity (20%). A response can come from a peer. Public mentions are an indirect measure of interest. A score of 80 does **not** mean an 80% chance of selection.

Compare scores within the same program. For a community such as Debian, review its GSoC and Outreachy opportunities separately. See the [ranking methodology](docs/ranking-methodology.md) and [source credits](ATTRIBUTIONS.md).

## Keep your progress

OS Buddy saves work in your browser by default. Different browser profiles, local files, hostnames and ports can have separate storage.

- **Before switching or upgrading**, save unfinished forms and choose **Backup & export → Encrypted backup**. Keep the passphrase separately. Ordinary JSON backups can contain private notes.
- **To move your work**, open the destination and choose **Restore backup**. Export any existing work there first. Restoring replaces the current workspace. CSV exports are for analysis.
- **To recover a previous save**, open **Storage & recovery**. If two tabs changed the same record, export both copies before resolving the conflict.
- **For optional local sync**, open **Sync**, create a temporary profile and choose **Save to SQLite**. Save a backup before disconnecting a temporary profile. Stop the server before copying the database.

Read the [recovery guide](docs/recovery.md), [privacy notes and GitHub sign-in setup](PRIVACY.md) and [troubleshooting guide](docs/troubleshooting.md).

## Refresh all 14 program tabs

The bundled research is a snapshot. Run a check in a second terminal with the Python environment active.

```sh
python updates.py --year 2026
```

Open **Community → Program data review** in the Python app to inspect the results. Reopen the view after each check. The report stays in `.agent/updates.json`. A refresh collects evidence for review and leaves the published rankings, calendar and your personal tracker unchanged.

<details>
<summary>What each program check measures</summary>

| Program | What the refresh checks |
| --- | --- |
| GSoC | Organizations in Google’s annual directory |
| Outreachy | Communities across the May and December cohorts |
| CNCF LFX | Accepted projects across three terms |
| LF Decentralized Trust | Project families in the annual mentorship tables |
| Open Mainframe | LFX titles matching Open Mainframe, Mainframe Open Education or Zowe |
| Djangonaut Space | Projects in selected team announcements, including sessions 6 and 7 for 2026 |
| Season of KDE | Selected project headings from the annual welcome post |
| Summer of Bitcoin | Organizations listed in the cohort announcement |
| FOSS Hack India | Partner projects for that edition |
| Summer of Haskell | Haskell entries in the GSoC organization directory |
| LFX directory | Distinct program titles with a term starting in the selected year |
| MLH Fellowship | Currently advertised fellowship tracks |
| KubeStellar IFoS | Current host and rolling application timeline |
| Hacktoberfest | Up to 30 recently updated public GitHub repositories tagged `hacktoberfest`, excluding archived repositories |

The last three checks show current information even for a past year. A repository topic alone cannot confirm event eligibility. If a source is unavailable or its format changes, check the last successful result and the original source before accepting changes.

</details>

| Task | Command |
| --- | --- |
| Check daily while the terminal stays open | `python updates.py --year 2026 --watch` |
| Check funding and calendar sources | `python updates.py --monitor` |
| Compare three GSoC rosters | `python refresh.py --through 2026` |
| Preview proposed corrections | `python review.py preview .agent/suggestions.json` |

Use **Ctrl+C** to stop a daily check. Review proposed changes against the source before applying them. See the [data pipeline](docs/data-pipeline.md) and [maintenance notes](docs/maintenance.md).

## How it works

Python, FastAPI and Jinja2 load data, calculate rankings and render the dashboard. JavaScript handles browser interactions and local saves. Edit the source files, then run `python app.py build` to regenerate `index.html`.

<details>
<summary>Where to edit the code and data</summary>

| What to change | Where to edit |
| --- | --- |
| Reviewed changes and comparison period | [data/reviewed.json](data/reviewed.json), [review.py](review.py) and [cycle.py](cycle.py) |
| Ranking weights, funding categories and ties | [ranking.py](ranking.py) |
| Local routes and data loading | [app.py](app.py) |
| Skill tags and project matches | [discovery.py](discovery.py) and [js/tools.js](js/tools.js) |
| Public search and imports | [github_search.py](github_search.py) and [templates/tools.html](templates/tools.html) |
| Calendar dates | [data/events.json](data/events.json) |
| Dashboard and shared paid opportunities | [templates/dashboard.html](templates/dashboard.html) |
| Community cards and evidence | [templates/community.html](templates/community.html) |
| Programs and funding | [data/programs.json](data/programs.json) and [data/funding.json](data/funding.json) |
| Recurring hosts and source links | [data/historyData.json](data/historyData.json) |
| Personalization, drafts and profiles | [js/planner.js](js/planner.js) |
| Work filters, insights and responsive controls | [js/insights.js](js/insights.js) and [css/planner.css](css/planner.css) |
| Board stages and form groups | [presentation.py](presentation.py) |
| Dashboard actions, progress and board | [js/journey.js](js/journey.js) |
| Navigation, feedback and appearance | [js/navigation.js](js/navigation.js) and [js/interaction.js](js/interaction.js) |
| Styles | [css/site.css](css/site.css), [css/layout.css](css/layout.css) and [css/experience.css](css/experience.css) |

</details>

### Test the interface locally

Run the Python tests in the environment you created above.

```sh
python -m unittest discover -s tests -v
```

For browser tests, install Node.js and Chrome, then run the following from the project folder.

```sh
python app.py build
npm ci --ignore-scripts
npm test
python tests/browser_server.py
```

The browser suites use temporary profiles and synthetic records. The final command starts a temporary loopback server. See [verification instructions](docs/testing.md) for coverage, accessibility and cross-browser checks.

## Distribution scope

The repository and dashboard are public. Pages currently serves the root of `main`. A push to that branch can update the site without passing the manual release checks. **Data redistribution review is still open.** See the [source review](docs/sources.md) before sharing any build.

Run `python release.py` to create `dist/os-buddy-preview.zip` for local review. Extract the whole archive before opening `index.html`. The full release check, `python release.py --check-public`, remains blocked pending clearance.

The separate [blank package](docs/blank-distribution.json) omits research data and uses its own browser storage. The manual Pages workflow requires the full dashboard review and never substitutes the blank package. See [deployment checks](docs/deployment.md).

## Rights and credits

I reserve all rights in my new original work after [`b1eb907`](https://github.com/isatyam18/os_buddy/tree/b1eb9073b5d10de52446790bcd934e09d8c93951), unless stated otherwise. Earlier MIT and CC BY 4.0 grants remain in effect for the material they covered. Third-party sources keep their own terms.

[Software notice](LICENSE) · [Documentation and data](DATA_LICENSE.md) · [Source credits](ATTRIBUTIONS.md) · [Architecture](docs/architecture.md) · [Personal roadmap](ROADMAP.md) · [Security](SECURITY.md)
