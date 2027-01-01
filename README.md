# OS Buddy

**v6.0 · Feature freeze · Local Python app and offline planner**

The local research dashboard includes the program directory and rankings. The [reviewed blank ZIP](#distribution-scope) is a personal tracker without research data. Keep the source repository and research preview private.

Find an open-source community, compare mentorship programs and keep track of your contributions.

![OS Buddy dashboard with project discovery, shared paid opportunities and upcoming deadlines](docs/dashboard.png)

OS Buddy uses Python, FastAPI and Jinja2. Tracking stays in your browser by default. The [static version](index.html) also works offline. Run the Python app for GitHub search, live repository checks and optional SQLite sync.

## Run the Python app

Use Python 3.11 or newer. Run these commands in PowerShell from the project folder. If you already have a virtual environment, update its dependencies before starting v6.0.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Press Ctrl+C to stop. If the port is busy, use `python app.py --port 8001`. The examples below assume your Python environment is active.

[Mobile preview](docs/mobile.png) · [Dark mode preview](docs/dark.png) · [Personalization](docs/setup.png) · [Mobile comparison](docs/compare.png)

## Finding your way around

- **Discover** groups the dashboard, project search, historical directory, program tracker and calendar. Choose a program from the dashboard and switch programs from its dropdown.
- **Workspace** holds your plan, contributions, applications, proposals, contacts and progress. Use **Log contribution** on the dashboard to add an issue or PR.
- **Tools** includes GitHub search, activity checks, community data and optional sync. On phones, open the menu in the upper left.
- Press `/` to search, use the arrow keys to move through results, then press Enter to open one or Escape to close. Select the storage indicator to check your backup status.
- Use **Stipends**, **Mixed funding** or **3+ years** under Browse programs to narrow the dashboard. On phones tap **Filters** in Explore to search for skills.

## Planner features and limits

- **Storage & recovery** is under the storage indicator. Export a copy, check planner size, resume drafts or inspect up to four prior browser saves. History is local to this browser and origin.
- **Entry drafts** are separate for linked projects, directory entries and applications. Reopen the same source to resume. General add forms keep one draft per tracker. Entries are checked against stable IDs before editing.
- **Limits** are 10,000 rows per collection, 8 MB of serialized local data, 12 MB per imported backup and 3 MB for server snapshots. Smaller browser storage quotas can still apply. Contributions show 24 entries per page and work sessions show 25.
- **Sync** sends changed records when that saves space. It checks the server revision first. The server keeps up to four earlier revisions after new saves. Review the selected account before restoring.
- **Deadlines** with an exact time follow your device timezone. Dates published without a time stay on the published calendar day.
- **Research** shows sample periods and coverage. Refresh retains the last good roster when a previously sizeable source drops unexpectedly.

### Before upgrading

Export an encrypted backup and save any unfinished forms. Stop the old server before copying its SQLite database. Database schema 2 adds revision history on first access. Older software may reject the upgraded database. Keep a copy from before the upgrade. The planner JSON format remains version 2.

[Recovery and conflicts](docs/recovery.md) · [Testing](docs/testing.md) · [Architecture](ARCHITECTURE.md) · [Source refresh](docs/data-pipeline.md) · [Packaging](docs/deployment.md) · [Troubleshooting](docs/troubleshooting.md)

## Start with your workspace

Choose **Personalize** on Dashboard to set your experience, objective, weekly hours, interests and review reminder. Leave skills blank for a mix of stacks. You can hide dashboard sections or skip setup entirely.

| I want to… | Where to start |
| --- | --- |
| Find a page, program or task | Press `/`, `Ctrl+K` or `Cmd+K`, type a name and use arrows and Enter. The browser may reserve a shortcut. |
| See pending work | **Needs attention** lists due records, failed checks, requested changes and reviews waiting past your reminder. Choose one to open its editor. |
| Check a project's history | In Explore, open **Profile** for links, funding, PR samples and your linked work. **Data & methodology** explains the evidence. Corrections stay local until you export and share them. |
| Compare saved projects | **My shortlist → Compare projects** selects up to five. For larger lists, pick five yourself. Choose Overview, Evidence, Differences or Personal fit. Phones show adjacent pairs. CSV includes every selected project. |
| Resume a comparison | Tick **Remember comparison in planner**. These selections are included in planner backups and optional sync. |
| Resume an unfinished entry | Reopen the same entry or creation form in this tab. Discard removes the draft. Save entry stores the completed record. |
| Organize work | In Contributions, expand **Filter work**. Filter by community, program or repository. **Remember view** saves the current view and filters. **Schedule follow-ups** sets one date on selected visible records. |
| Check progress | Choose 7, 30, 90 or 365 days or a custom period in **Period insights**. This selector only changes that panel. Weekly and monthly charts have separate controls. |

**Draft privacy.** Ordinary entry forms use unencrypted session storage in the current tab. A browser may restore tabs after closing. Private mode and blocked storage use memory only. Unfinished entry drafts are separate from saved proposal drafts. They are excluded from backups and sync. Save entries before replacing a planner or changing browsers.

**Reading insights.** Hours use the current weekly goal prorated across the selected dates. PRs are grouped by opening date. Merge time uses recorded GitHub merge dates from explicit PR refreshes. Stage changes recorded locally can differ from a project's event dates. Application history uses locally recorded stage changes, including the starting stage. Reminders use the last known update or opening date. Verify each project's follow-up guidance before contacting maintainers.

## Which version should I use?

| Feature | Static page or offline files | Local Python app |
| --- | --- | --- |
| Discovery, planning, comparisons, analytics and backups | Yes | Yes |
| Public PR refresh | With internet access | With internet access |
| Live repository samples and issue import | Use GitHub links instead | Yes, with internet access |
| Optional local SQLite sync | No | Yes |

Use **Features** in the sidebar for details. Export a backup before switching addresses. Browser storage is specific to the origin.

## What changes as you contribute

- **Dashboard** starts with a contributor guide. Save a project or log work to see your next action, weekly goal and merged PR count. Due follow-ups take priority. Reopen the guide from **Appearance settings**.
- **Explore** lets you search skills, remove individual filters and switch between cards and a compact list. Choose **Remember preferences** to keep your skills, funding, program, topic and PR sample filter. A saved topic is part of your planner backup. Recent views and Back/Forward history stay in this tab until reload. Comparison choices are temporary unless you opt in.
- **Preview** shows funding and PR activity. Select **Compare** on two to five projects, then **View comparison**. Read the sample sizes alongside the bars. Unknown means no usable sample. A rank only compares projects in its own program.
- **Contributions** offers List, Board and Timeline after your first entry. Drag a card or use its stage menu. Dropping into Done marks it Completed. Choose Merged explicitly and include the PR URL. Update CI and follow-up dates in Edit. Use **Undo** immediately after a change. Timeline keeps up to 80 recorded changes per entry. Older entries without recorded changes show their current stage.
- **Progress** switches between eight weeks and eight months. Select a bar to inspect sessions. Review PR outcomes, application stages, communities and project skills. A contribution can count towards several skills.
- **Appearance settings** lets you follow your device theme or choose light or dark mode. Reduce motion there or in your operating system. Collapse sidebar labels on desktop. On mobile, use the bottom bar and **+** to add work.

Python supplies the project data, ranking logic, form groups and board stages. FastAPI serves the app and Jinja2 builds the offline page. Browser interactions use plain JavaScript and CSS. Node.js is only needed for browser tests.

## Your first ten minutes

1. Choose **Beginner view** for a shorter menu. Use **Advanced view** to see all tools.
2. Open **Explore**, choose your skills and save two projects. Use **Search everything** for a program, project or personal entry. Search stays in this tab.
3. Open the project’s contribution guide. Check whether recent newcomer PRs received useful reviews.
4. Add your first issue in **Contributions**, then set a follow-up date. Choose **Encrypted backup** before moving browsers.

**Project link** uses a public program and project name. Share links from a hosted copy only. Local file addresses can reveal your folder name. Never share a backup as a project link.

For a local demo, open the Python app at [the temporary workspace](http://127.0.0.1:8000/?private=1). Use a separate browser profile for a presentation. Existing server cookies still apply. Dark mode, navigation and guide preferences stay with your planner.

## Earlier planner versions

Download a JSON backup before upgrading. If you use SQLite, stop the old server and keep a private copy of its database. Open the new version at the same URL in the same browser profile. The first visit imports previous localStorage records into IndexedDB. The original browser copy stays available until you clear browser data. SQLite migrates older snapshots on first connection.

- **Two tabs** can save different records. If both edit the same record, a conflict warning stops the second save. Export the unsaved tab before reloading and reconcile the two copies.
- **Sync** shows the server revision. When another browser has saved a newer copy, export your edits and load the latest version before merging your changes. Use **Recover earlier revision** for the preceding SQLite version or **Storage & recovery** for local history.
- **Encrypted backup** protects your download with a password. Use **Restore backup** for encrypted and ordinary JSON. Keep the password safe. The ordinary JSON export is readable by anyone with the file.
- **Private workspace** in Sync starts a clean session without saving planner records in the browser. Export before leaving. Use **Clear browser data** and **Delete server data** separately when removing saved progress.

Read the [storage and privacy guide](PRIVACY.md) for account switching and optional SQLite encryption.

## Make your own changes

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

## Research a specific program

1. Open **Dashboard**. Choose a program or one of the shared paid opportunities.
2. On a program tab, search for a language or project. Use **View evidence** to see what went into the score. Click a year to check the original listing.
3. Click **Save** on two or three promising communities. Return to the dashboard to see your shortlist.
4. Use **Log work** to save an issue, **Add idea** to start a proposal or **Contact log** to record a conversation. These actions only create local notes.
5. Use **Program tracker** for funding and deadlines. Check the official program page before applying.

For example, you can open Debian under both GSoC and Outreachy. The same community can have different mentors, dates, eligibility rules and rankings in each program.

## What is included

| View | What you can do |
| --- | --- |
| Dashboard | Compare paid routes, review upcoming actions and reopen saved communities |
| Explore | Filter by skills, funding and evidence, then compare two to five projects |
| GitHub | Preview and import public PRs or find issues in a repository |
| Calendar | Check upcoming dates and download an ICS file for your calendar app |
| Progress | Log work, set a weekly goal, see a 12-week activity map and find suggested projects |
| Activity | Sample recent PRs, distinct authors, merge outcomes and review times |
| Proposals | Draft an application, check readiness, link mentor interactions and download Markdown |
| Community | Set a display name, see milestones, review refreshed rosters and export corrections |
| Sync | Save or load a private snapshot on your local Python server |
| Program tabs | Search recurring entries and sort by priority, individual factors, name or history |
| Directory | Explore the original 219 GSoC and company candidates, including projects outside the recurring lists |
| Plan | Adjust milestones and record hours |
| Contributions | Track issues, reviews, checks, PRs and follow-up dates |
| Applications and contacts | Save ideas, feedback and next steps |

The December 2026 snapshot has **14 program and directory views**. Eight have verified matches in every year from 2024 through 2026. The other six explain what could be verified. Past participation does not guarantee a 2027 opening.

## Refresh all 14 program tabs

From the project folder, run one check with internet access.

```powershell
python updates.py --year 2026
```

Open **Community → Program data review** in the Python app. Expand a program to see its coverage and results. For daily checks, run `python updates.py --year 2026 --watch` in a second terminal. It checks immediately and again every 24 hours while running. Press Ctrl+C to stop. No background service is installed.

The original three checks read annual rosters. The other programs publish different kinds of evidence, so each tab now labels what it counts.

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

The last three checks always show **Current**, even when you request a past year. A repository topic does not verify event eligibility. Some directories overlap, so avoid adding their counts together.

Change the year when a new cycle is available. Unpublished cohorts, unsupported archive formats and network failures show **Incomplete check**. Where available, the dashboard shows the last successful result for that cycle. Reopen Community after a refresh. The detailed report stays in `.agent/updates.json`.

The refresh updates evidence for review. It preserves your saved work, three-year rankings and calendar dates. Use `python refresh.py --through 2026` for a separate three-year GSoC comparison.

### Review a change before publishing it locally

Every refresh archives a timestamped report under `.agent/rosters/`. If LFX reports a changed funding status for a matching Open Mainframe project, the updater writes a proposed correction to `.agent/suggestions.json`. Other evidence needs a maintainer to prepare a change. An empty list means there are no automatic proposals.

```powershell
python review.py preview .agent/suggestions.json
# After verifying the first proposed change against the source
python review.py apply .agent/suggestions.json --item 1
```

Applying a reviewed change updates `data/reviewed.json`, recalculates program scores and rebuilds the offline page. Use `python review.py rollback .agent/reviews/<timestamp>.json` with a saved filename to revert. See [the review format](CONTRIBUTING.md#review-format) for funding, capacity, recurring communities and calendar edits. Calendar dates and rankings remain unchanged until a review is applied.

## Try a weekly routine

1. Spend an hour in **Explore**. Pick skills, select stipend routes and click **Remember preferences**. Compare two projects and check their contribution guides. Skill matches use the listed topics, so some relevant projects may be missing.
2. In the Python app, open **GitHub** and search for issues in a public repository such as `meshery/meshery`. Check the discussion before taking an issue. Reserve four to six hours to reproduce it, write a test and work on a fix.
3. Use the last hour to search your GitHub username and import your public PRs. Repeat imports match PR links and preserve notes. Review feedback and CI still need manual updates.
4. In **Calendar**, check the source before applying. The initial 12 events cover GSoC, KDE, Djangonaut Space and CNCF. CNCF dates are provisional. The calendar download is a snapshot. Download it again when dates change.

Live search and bulk import require `python app.py` and internet access. The offline version offers a link to search on GitHub. Neither version posts comments or opens PRs.

## Plan your week

**Progress** starts with a seven-hour target. Set your own goal and log each session once. Weekly hours count sessions since Monday. The heatmap and streak count sessions and PR opening dates. A streak can continue from yesterday until today ends. The Plan tab keeps its original milestone hours separate.

Save your skills and filters in Explore. Progress suggests up to five projects using matching skills, saved communities and past work. Each matching skill, shortlist entry and matching organization or repository adds one reason. Projects with limited evidence appear last and only when you already have a link to them through your shortlist or past work. Other projects are ordered by matching reasons. This does not change program rankings.

Create an idea in Applications and open **Proposals**. The checklist counts five checks and six filled sections. Use the same organization name in Contacts to find related interactions. The Markdown download includes the title, organization and draft sections. Check the program’s policy before submitting.

In **Calendar**, choose a reminder interval or turn reminders off. The dashboard lists upcoming program dates when opened. An ICS download includes alerts for future events, including personal entries if selected. Your calendar app controls delivery. OS Buddy sends no email or background browser notifications.

## Funding review · 28 December 2026

| Program | What to budget for |
|---|---|
| [MLH Fellowship](https://fellowship.mlh.com/programs/software-engineering) | Only select programs offer a stipend. Verify your track. |
| [LF Decentralized Trust](https://lf-decentralized-trust-mentorships.github.io/mentorship-program/main/) | Eligible 2026 projects paid in stages. Listings marked unpaid were excluded. |
| [FOSS Hack India](https://fossunited.org/fosshack/2026) | Jury-awarded 2026 cash prizes. No participation stipend. |
| [Summer of Haskell](https://summer.haskell.org/) | A possible route through GSoC 2027. No separate award assumed. |
| [Season of KDE](https://mentorship.kde.org/sok/) | Certificates and merchandise listed for 2027. No cash stipend advertised. |
| [Djangonaut Space 8](https://djangonaut.space/sessions/2027-session-8/) | Mentoring with no payment commitment on the session page. |
| [Hacktoberfest](https://hacktoberfest.com/) | No 2026 participant stipend advertised. Check each edition’s reward rules. |

Missing payment details do not establish that every placement is unpaid. Review the current offer before making financial plans.

## Understanding the numbers

- Each program has its own ranking. Compare scores inside that program only.
- Funding is a separate filter. A reviewed project-specific funding record takes precedence over the program label. Open Mainframe’s 2026 Zowe listing was unpaid. Check later terms separately.
- Priority uses public mention counts (20%), peer response (25%), merge outcomes (30%) and historical capacity (25%). A priority of 80 does **not** mean an 80% chance of selection. Private application numbers and mentor identities are unavailable.
- Evidence is **Limited** below 20 sampled PRs or four available signals. These entries appear under **Research only** without a numerical rank. The current snapshot has 87 ranked and 78 research-only entries. Filtering preserves program ranks and ties share a position.
- **Unknown** means the evidence is missing or too limited to compare. A single candidate stays unranked.
- The 219-entry historical Directory shows the same GSoC ranks as the program tab. Your trial score stays separate.
- Shared paid opportunities require the same community in two stipend programs. Ordinary PRs have no automatic payment.
- Activity checks a 30, 90 or 180-day window. It samples up to 24 human-authored PRs among the newest 100 and considers up to 100 reviews per PR. It flags fewer than ten closed PRs and shows first-time contributor labels, team-associated reviews and requests for changes. A team member may not be a mentor. Complete results are cached for ten minutes. Concurrent checks share a request. Partial samples show how many review histories were available and the remaining request budget when reported.

Read the [ranking method and data sources](docs/ranking-methodology.md) for details.

## Keep your progress

Moving the app, switching browsers or clearing site data may hide or erase your progress. Choose **Save backup** before moving or updating the folder. Use **Restore backup** to replace current entries with a trusted JSON backup. Backups can contain private notes.

For optional local sync, open **Sync**, create a temporary profile and choose **Save to SQLite**. Choose **Load saved snapshot** to restore. Disconnecting a temporary profile deletes its snapshot. To use two browsers with one GitHub identity, see [local setup and privacy](PRIVACY.md). Sync is manual and replaces a whole snapshot. Back up before switching accounts.

Moving from Contribution Planner or the offline file? Save a backup there first, then restore it in the Python app. Local files, different hosts and different ports have separate browser storage.

**Export matches** downloads the filtered list as CSV. CSV files are for analysis. Use JSON for recovery. Read [Privacy](PRIVACY.md) before storing sensitive information.

## Keeping public data current

Run from the repository root in your activated environment.

```powershell
python updates.py --monitor
python measurements.py owner/repository --days 90
python season.py 2027
```

- The first command also checks calendar and funding evidence. The first successful check creates a local baseline. Later text changes trigger review. Missing or unreadable evidence is unverified. See **Community** and the private reports under `.agent/`. Check the linked source before applying a change. Fresh runners compare with data/monitorBaseline.json. The December 28 check returned comparable text for all 14 funding pages and four calendar sources. Monitored text can describe a program or noncash benefit. A digest only detects text changes and cannot verify eligibility or payment.
- Replace `owner/repository` with a public GitHub repository. The second command stores dated 30, 90 or 180-day samples with the previous measurement in `.agent/activity/`. It can use up to 25 GitHub requests. [Recalculate historical evidence](CONTRIBUTING.md#activity-evidence) separately to avoid mixing different sampling windows.
- For the next season, first run `python updates.py --year 2027` when annual data exists. The last command previews matches. It rejects incomplete comparison rosters. Add `--write` for a review packet and archive under `.agent/seasons/`. Review aliases, three-year evidence and deadlines before changing the active period. The command preserves the live edition.

## Migration and conflict recovery

Old shortlist positions use the frozen roster in `data/legacy.json`. Unavailable entries remain visible for review. Official dates and links refresh on opening the planner. Personal dates on built-in programs become reminders in Calendar. Custom programs stay editable. Save the program to acknowledge a revised deadline.

If Sync shows a different profile or a newer revision, save a local backup and **Download server copy** first. **Load saved snapshot** replaces local records. **Keep local edits for next save** links your records to the displayed revision after confirmation. Review the account, combine any edits you need, then save explicitly. The server rejects subsequent stale writes. Sync has a 3 MB request limit. The browser reports the time a backup was requested and cannot verify where it was saved.

## Release and maintenance

Read the [architecture](docs/architecture.md), [source register](docs/sources.md) and [roadmap](ROADMAP.md). Run `python app.py build` and `python release.py` to prepare an offline preview in `dist/`. Extract the entire ZIP before opening index.html. Keep the Python API local.

### Distribution scope

Only the **blank offline planner** has passed the four exclusion checks. Build and verify it locally with the following command.

```powershell
python release.py --blank --check-public
```

Extract `dist/os-buddy-blank.zip` into its own folder and open `index.html`. It uses separate browser storage. The ZIP contains the planner, styles, scripts and MIT notice. It includes no organization rosters, activity samples, bundled program calendar, funding records, research plan or screenshots. You can enter your own contributions, applications and contacts.

The [review record](docs/blank-distribution.json) binds those exclusions to a digest of the actual package contents. Review changes against the [source inventory](docs/source-inventory.json) and [source register](docs/sources.md) before recording a replacement digest. A matching checksum alone cannot establish redistribution rights.

| Command | Result |
|---|---|
| `python release.py --blank --check-public` | Checks and builds only the reviewed blank package |
| `python release.py --blank` | Builds both local packages and their SHA-256 files without the publication check |
| `python release.py --check-public` | Checks the full research preview and fails while source permissions are unresolved |

**Keep the full preview, repository, images and Git history private.** Removing data from the blank package does not clear those copies. The manual workflow uses only the checked blank ZIP for artifacts, Pages and releases. Pages and releases require a separate destination and `OSB_PUBLICATION=enabled`. Weekly checks require `OSB_REFRESH=enabled`. Local verification changes no GitHub settings.

## Local secret checks

Use [Gitleaks](https://github.com/gitleaks/gitleaks) with redaction. Check all reachable Git history, the working tree including new files, and the extracted ZIP. Run the directory scan on an isolated copy containing only paths reported by `git ls-files --cached --others --exclude-standard`. Keep reports out of Git.

```powershell
gitleaks git --redact=100 --ignore-gitleaks-allow --log-opts=--all .
gitleaks dir --redact=100 --ignore-gitleaks-allow '.agent/audit-copy'
gitleaks dir --redact=100 --ignore-gitleaks-allow '.agent/extracted-preview'
```

Use the paths of your isolated folders in place of these examples. Check screenshots separately. A passing scan covers the inspected files and rules only. If a real credential appears, stop sharing, rotate it and follow [the security policy](SECURITY.md).

## License and community

OS Buddy’s original code uses the [MIT License](LICENSE). Original documentation and ranking analysis use [CC BY 4.0](DATA_LICENSE.md). External material keeps its own terms. Check [credits and sources](ATTRIBUTIONS.md) before redistributing data.

Please follow the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately using the [security policy](SECURITY.md).

## Test the interface locally

After installing the Python requirements, use Chrome and Node.js for the optional browser tests. They use temporary browser profiles and synthetic contributions.

```powershell
python app.py build
npm ci --ignore-scripts
npm test
python tests/browser_server.py
```

The first suite opens the offline build. The last command runs the main browser regression suite on a temporary loopback server. See [verification instructions](docs/testing.md) for the extracted ZIP test and Python checks.

**Stabilization results** · 53 Python tests passed with 91% statement coverage. The minimum is 90%. The single requirements file includes HTTPX for application requests and HTTPX2 for Starlette’s test client. Regression tests cover rejected OAuth profiles, callback replay, upstream outages, partial refreshes, interrupted reviews, time zone offsets and archive tampering.

A read-only public GitHub search succeeded. OAuth uses simulated responses in tests. Live account consent, a physical phone and screen reader output still need manual verification. Automated checks cover keyboard focus, accessible names, axe rules and touch emulation at 360 pixels.

## For contributors

Start with [CONTRIBUTING.md](CONTRIBUTING.md). Python calculates the rankings and renders templates. JavaScript handles browser interactions, local saves, PR refresh and exports. The public datasets are static snapshots.

The same `requirements.txt` covers the app and Python tests. If you already installed it during setup, skip the first command.

```sh
python -m pip install -r requirements.txt
python app.py build
python -m unittest discover -s tests -v
```
