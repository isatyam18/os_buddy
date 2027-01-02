# OS Buddy v1.0

I built OS Buddy to choose where to contribute to open source. It brings program research, project comparisons and my weekly contribution tracker into one dashboard.

[Open the dashboard](https://isatyam18.github.io/os_buddy/) · [Run locally](#run-the-python-app) · [First steps](#your-first-ten-minutes) · [Rankings](#how-rankings-work) · [Backups](#keep-your-progress) · [Refresh data](#refresh-all-14-program-tabs) · [How it works](#how-it-works) · [GitHub Pages](#github-pages) · [Credits](#credits-and-acknowledgements)

![OS Buddy dashboard showing project discovery, shared paid opportunities and upcoming deadlines](docs/images/dashboard.png)

[Mobile layout](docs/images/mobile.png)

Open the dashboard in your browser to compare programs and track contributions. No installation is required. Run the Python app locally for bulk imports, repository samples and optional SQLite sync.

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

**Prefer to work offline?** Open `index.html` from the downloaded project folder. Keep `css/`, `js/`, `docs/`, `README.md` and `LICENSE` alongside it. The offline dashboard includes the directory, rankings, tracker and backups. Live GitHub search, bulk imports and repository samples require the Python app and internet access. Optional SQLite sync runs through the local server.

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

Compare scores within the same program. For a community such as Debian, review its GSoC and Outreachy opportunities separately. See the [ranking methodology](docs/ranking-methodology.md) and [source credits](#credits-and-acknowledgements).

## Keep your progress

OS Buddy saves work in your browser by default. Different browser profiles, local files, hostnames and ports can have separate storage.

- **Before switching or upgrading**, save unfinished forms and open **Backup & export → Encrypted backup**. Keep the passphrase separately. Ordinary JSON backups can contain private notes.
- **To move your work**, open **Backup & export** at the destination and choose **Restore backup**. Export any existing work there first. Restoring replaces the current workspace. CSV exports are for analysis.
- **To recover a previous save**, open **Storage & recovery**. If two tabs changed the same record, export both copies before resolving the conflict.
- **For optional local sync**, open **Sync**, create a temporary profile and choose **Save to SQLite**. Save a backup before disconnecting a temporary profile. Stop the server before copying the database.

On mobile, open **More** to find **Backup & export**. See [recovery steps](PRIVACY.md#recovery-and-conflicts) and [troubleshooting](#troubleshooting).

## Refresh all 14 program tabs

The bundled research is a snapshot. Run a check in a second terminal with the Python environment active.

```sh
python -m scripts.updates --year 2026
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
| Check daily while the terminal stays open | `python -m scripts.updates --year 2026 --watch` |
| Check funding and calendar sources | `python -m scripts.updates --monitor` |
| Compare three GSoC rosters | `python -m scripts.updates --through 2026` |
| Preview proposed corrections | `python -m scripts.review preview .agent/suggestions.json` |

Use **Ctrl+C** to stop a daily check. Review proposed changes against the source before applying them. See the [maintenance guide](docs/maintenance.md).

## How it works

Python loads the program data, calculates rankings and renders the dashboard with Jinja2. FastAPI serves the same dashboard and provides the local API. On GitHub Pages, JavaScript runs in your browser and saves your progress there.

<details>
<summary>Where to edit the code and data</summary>

| What to change | Where to edit |
| --- | --- |
| Reviewed changes and comparison period | [data/reviewed.json](data/reviewed.json), [review.py](scripts/review.py) and [cycle.py](osbuddy/cycle.py) |
| Ranking weights, funding categories and ties | [ranking.py](osbuddy/ranking.py) |
| Local account, sync and recovery | [accounts.py](osbuddy/accounts.py), [storage.py](osbuddy/storage.py), [js/recovery.js](js/recovery.js) |
| Evidence and refresh | [evidence.py](osbuddy/evidence.py), [updates.py](scripts/updates.py) |
| Local routes and data loading | [app.py](app.py) |
| Skill tags and project matches | [discovery.py](osbuddy/discovery.py) and [js/tools.js](js/tools.js) |
| Public search and imports | [github_search.py](osbuddy/github_search.py) and [templates/tools.html](templates/tools.html) |
| Calendar dates | [data/events.json](data/events.json) |
| Dashboard and shared paid opportunities | [templates/dashboard.html](templates/dashboard.html) |
| Community cards and evidence | [templates/community.html](templates/community.html) |
| Programs and funding | [data/programs.json](data/programs.json) and [data/funding.json](data/funding.json) |
| Recurring hosts and source links | [data/historyData.json](data/historyData.json) |
| Personalization, drafts and profiles | [js/planner.js](js/planner.js) |
| Work filters, insights and responsive controls | [js/insights.js](js/insights.js) and [css/components.css](css/components.css) |
| Board stages and form groups | [presentation.py](osbuddy/presentation.py) |
| Dashboard actions, progress and board | [js/journey.js](js/journey.js) |
| Navigation, feedback and appearance | [js/navigation.js](js/navigation.js) and [js/interaction.js](js/interaction.js) |
| Styles | [css/base.css](css/base.css), [css/layout.css](css/layout.css) and [css/components.css](css/components.css) |

</details>

## GitHub Pages

GitHub Pages serves `index.html` from the root of `main`. After editing templates, Python rendering logic or data, run these commands from the project folder.

```sh
python app.py build
python -m unittest discover -s tests
```

Reload the page to see changes to existing JavaScript and CSS files. The [maintenance guide](docs/maintenance.md#verification) covers browser tests, coverage and CI.

**Before publishing**, run `python -m tests.test_distribution`. All four [redistribution decisions](docs/sources.md) are still open, so this check currently fails. A push to `main` can update the live site independently of test results.

## Troubleshooting

- **Missing features** — Start `python app.py` and use its local address for imports, repository samples and SQLite sync.
- **Missing records** — Check your browser profile, address and port. Private sessions start empty. See [recovery steps](PRIVACY.md#recovery-and-conflicts) before restoring anything.
- **Refresh is busy** — Wait for the previous command to finish. Keep the current data until the new report has been reviewed.

## Security

[Report a vulnerability privately](https://github.com/isatyam18/os_buddy/security/advisories/new). See the [security policy](SECURITY.md) for reporting guidance and the [privacy guide](PRIVACY.md) for browser storage, exports and optional sync.

## Project notes

[Maintenance and testing](docs/maintenance.md) · [Source review](docs/sources.md) · [MIT license](LICENSE)

## Credits and acknowledgements

OS Buddy is a personal project by [@isatyam18](https://github.com/isatyam18). Thanks to the program organizers, maintainers and authors whose public records and research helped me build OS Buddy. OS Buddy is independent of the programs listed below. Source links document where the information came from. They do not grant permission to republish it.

### Program information

| Program | Evidence used |
| --- | --- |
| GSoC | [Google’s organization directory](https://summerofcode.withgoogle.com/programs/2026/organizations), [timeline](https://developers.google.com/open-source/gsoc/timeline), [stipends](https://developers.google.com/open-source/gsoc/help/student-stipends/) and [GSoC Organizations](https://api.gsocorganizations.dev/) for historical counts |
| Outreachy | [Past projects and cohorts](https://www.outreachy.org/past-projects/) |
| CNCF LFX | [CNCF mentoring term lists](https://github.com/cncf/mentoring/tree/main/programs/lfx-mentorship/2026) |
| LF Decentralized Trust | [Mentorship project tables](https://lf-decentralized-trust-mentorships.github.io/mentorship-program/latest/projects/2026/) |
| Open Mainframe | [Mentorship announcements](https://openmainframeproject.org/community/mentorship-program/) and [LFX term listings](https://mentorship.linuxfoundation.org/programs) |
| Djangonaut Space | [Team announcements](https://djangonaut.space/comms/) and [sessions](https://djangonaut.space/sessions/) |
| Season of KDE | [KDE Mentorship announcements](https://mentorship.kde.org/blog/) |
| Summer of Bitcoin | [Program blog](https://blog.summerofbitcoin.org/) and [participating organizations](https://www.summerofbitcoin.org/organizations) |
| MLH Fellowship | [Fellowship tracks](https://fellowship.mlh.com/) |
| KubeStellar IFoS | [Program timeline](https://kubestellar.io/en/programs/ifos) |
| FOSS Hack India | [FOSS United partner projects](https://www.fossunited.org/fosshack/2026/partner-projects) |
| Summer of Haskell | [Haskell program](https://summer.haskell.org/) and Google’s directory above |
| LFX | [Linux Foundation mentorship catalog](https://mentorship.linuxfoundation.org/programs) |
| Hacktoberfest | [Event site](https://hacktoberfest.com/) and [GitHub topic](https://github.com/topics/hacktoberfest) for current examples |

### Research and tools

- The [GitHub REST API](https://docs.github.com/en/rest) supplies public repository activity. Historical samples use [GitHub events from ClickHouse](https://clickhouse.com/demos/explore-github-with-clickhouse-powered-real-time-analytics). The [ranking guide](docs/ranking-methodology.md) explains the sampling, grouping and scoring.
- [yashisrani’s program directory](https://github.com/yashisrani/List-of-OpenSource-Programs) and [satwiksps’s GSoC proposal archive](https://github.com/satwiksps/GSoC_archive_2026) helped identify research leads. Authors retain rights to their proposals.
- The Python app uses [FastAPI](https://github.com/fastapi/fastapi), [Jinja](https://github.com/pallets/jinja), [Uvicorn](https://github.com/encode/uvicorn) and [HTTPX](https://github.com/encode/httpx). These packages are installed separately and retain their own licenses.

### License and reuse

The [MIT License](LICENSE) covers OS Buddy’s code. Third-party data, proposals and other materials retain their own terms.

Previously licensed documentation and analysis © 2026 OS Buddy contributors remain available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the authors, link to the license and indicate changes when reusing that work.

### Adaptations and original notices

- OS Buddy summarizes dates and stipend guidance shared by [Google](https://developers.google.com/open-source/gsoc/timeline) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Times and amounts have been reformatted.
- © 2026 [Outreachy](https://www.outreachy.org/past-projects/), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Community labels were normalized and cohort entries grouped. Logos and photographs are excluded.
- [CNCF mentoring contributors](https://github.com/cncf/mentoring), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for covered content. OS Buddy groups term listings and calculates counts.

These credits imply no endorsement. The [distribution review](docs/sources.md) identifies material whose reuse remains unresolved.
