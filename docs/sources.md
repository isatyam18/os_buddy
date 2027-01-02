# Distribution review · 28 December 2026

**The full public dashboard has unresolved redistribution questions.** This review covers the public data inputs and rendered dashboard. The findings record what the linked notices cover. They do not establish unrestricted rights to an entire dataset. See [credits](../README.md#credits-and-acknowledgements) for original sources and their terms.

## Sources with reuse terms

| Material | Evidence and scope | Treatment |
|---|---|---|
| Google Developers timeline and stipend guidance | [Site policy](https://developers.google.com/terms/site-policies) and [timeline notice](https://developers.google.com/open-source/gsoc/timeline) allow reuse of covered content under CC BY 4.0. Brand assets and separately marked content are excluded. | Credit Google and identify summarized dates and amounts. Do not extend this to the organization directory or third-party API. |
| Outreachy cohort pages | [Past projects](https://www.outreachy.org/past-projects/) link to [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) with exceptions for logos and separately credited photos. | Credit Outreachy for normalized community names and cohort evidence, preserve the source license and omit images. |
| CNCF mentoring lists | [Mentoring repository](https://github.com/cncf/mentoring) lists Apache 2.0 and [CC BY 4.0 for content](https://github.com/cncf/mentoring/blob/main/LICENSE-CONTENT). | Credit CNCF mentoring contributors for normalized term lists. Keep separate third-party links and code outside this grant. |
| LF Decentralized Trust | [Mentorship repository](https://github.com/LF-Decentralized-Trust-Mentorships/mentorship-program) lists [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). | Use project names, factual counts and links. Before distributing repository material, include the license, retained notices, applicable NOTICE information and modification notices. |
| Linux Foundation and KubeStellar | [Foundation terms](https://www.linuxfoundation.org/legal/terms) default to CC BY 3.0 for covered site content. [KubeStellar](https://kubestellar.io/en/programs/ifos) identifies Apache 2.0. | Use factual summaries and links. No blanket license inferred for LFX API data, partner sites or logos. |
| Djangonaut Space | [Program repository](https://github.com/djangonaut-space/program) is MIT licensed. | Keep repository notices if copying that material. The separate [session page](https://djangonaut.space/sessions/2027-session-8/) is linked for dates only. |

## Open decisions

| Review group | What was checked | Disposition |
|---|---|---|
| directory | [GSoC Organizations API](https://api.gsocorganizations.dev/), [Google archive](https://summerofcode.withgoogle.com/programs/2026/organizations) and [participant terms](https://summerofcode.withgoogle.com/terms) | API availability and participant grants to Google do not establish a downstream dataset license. Check provenance for catalog, historyData, legacy, listings and snapshot fields. Retain independently supported facts or replace uncertain fields before release. |
| events | [GitHub terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service), [acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies), [GH Archive](https://www.gharchive.org/) and [ClickHouse](https://clickhouse.com/demos/explore-github-with-clickhouse-powered-real-time-analytics) | GH Archive describes aggregate processing. No blanket license for republishing underlying messages was established. Review the aggregate counts in snapshot and projectSamples. Exclude event payloads, author IDs and comments. |
| programs | [MLH terms](https://www.mlh.com/terms) restrict republication of site materials outside personal noncommercial use without written consent. No broad grant established for [KDE](https://kde.org/community/whatiskde/impressum/), [Summer of Bitcoin](https://www.summerofbitcoin.org/organizations), [FOSS Hack](https://fossunited.org/fosshack/2026), [Hacktoberfest](https://hacktoberfest.com/), [Summer of Haskell](https://summer.haskell.org/), [Open Mainframe](https://openmainframeproject.org/community/mentorship-program/) or [LFX listings](https://mentorship.linuxfoundation.org/programs). | Keep links and independently written factual summaries. Verify the basis for each retained roster and remove unlicensed expression. Do not distribute scraped pages, complete live rosters, branding or proposal archives. |
| credits | [README credits](../README.md#credits-and-acknowledgements), data files, generated page and dashboard image | Check that required credits and notices travel with every distribution. Verify the source repository and earlier commits separately before making them public. |

## GitHub Pages review

`docs/source-inventory.json` maps source groups to local files. In `docs/distribution.json` record a decision of `permitted` or `removed`, evidence, a reviewer and a date for each group. Record the digest from `python -m tests.test_distribution` only after resolving the issues above. It covers the [dashboard files and inventory](#before-publishing), with line endings normalized. Branch publishing bypasses this check. Review repository history and screenshots separately and keep private correspondence out of Git.

## Dashboard audit

Local audit on 29 December 2026. It does not grant redistribution rights.

### Scope checked

The dashboard has 219 directory entries, 14 programs, 165 recurring entries, 87 ranks and 12 calendar events. The static page embeds the data in JSON. Anyone who can view the site can retrieve the data, even when its Git repository is private. The footer links to the source notices. This review excludes the Python server, Git history, screenshots, raw refresh downloads and user records.

| Group | Findings | Remaining decision |
| --- | --- | --- |
| Directory | The official [2026 organization endpoint](https://summerofcode.withgoogle.com/api/program/2026/organizations/) returned 183 organizations. All 183 distinct local organization slugs matched. The other entries are 35 company projects and one cloud practice entry. The 128 recurring GSoC entries had matching annual links in the 2024, 2025 and 2026 rosters. | Establish rights to reuse the compiled fields, including tags, links, annual participation and project counts. The [third-party API](https://api.gsocorganizations.dev/) describes scraped data. Its download instructions alone do not establish reuse rights. The project endpoints returned HTTP 401, so this audit could not independently reproduce historical counts there. |
| Events | The shipped snapshot and ranking metrics contain aggregates and links. They omit raw comments, author lists and event payloads. The embedded browser data had no email addresses. | Record the original collection method and applicable conditions for the historical ClickHouse sample. [GH Archive](https://www.gharchive.org/) describes aggregation. [GitHub acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) addresses research using public non-personal information. Confirm this use meets the applicable terms or replace the measurements with a documented permitted sample. |
| Programs | The full footer credits Google Developers, Outreachy and CNCF. MLH appears as a program link and funding summary, with no recurring MLH roster. | Check remaining program fields and funding summaries against [the source register](sources.md). Retain original factual summaries and permitted adaptations with notices. Review any copied content separately. |
| Credits | The repository includes LICENSE and the credits section of README.md. The page links to credits. | Match the final sources and any additional notice requirements to the reviewed site before signing off. |

### Permission requests ready for review

No request has been sent. Keep correspondence private. A provider can only grant rights it controls. A public archive match establishes accuracy, not permission.

#### Google Summer of Code

[Program contact](https://developers.google.com/open-source/gsoc/contact) · gsoc-support@google.com

> I maintain OS Buddy, my personal planner for open-source contributions. May I publish a free GitHub Pages dashboard that includes organization names, participation years, technology and topic tags, project counts and public resource links from the GSoC archives? Visitors can download the site data and export filtered results. I calculate my own rankings and will credit the sources. I exclude submitted proposals, logos and personal contact details. Please identify applicable terms, attribution requirements, any restricted fields and whether periodic updates are allowed.

#### GSoC Organizations API

[API contact](https://api.gsocorganizations.dev/) · contact@gsocorganizations.dev

> May OS Buddy display, aggregate and redistribute historical organization participation and project counts from your API in a free public GitHub Pages dashboard, including embedded JSON, filtered CSV exports and periodic refreshes? Could you confirm the license for your compilation, any upstream restrictions and the attribution you require? I can link to your service and identify my modifications.

## Before publishing

1. Run `python app.py build` from the [project environment](../README.md#run-the-python-app) and complete the [verification suite](maintenance.md#verification). Inspect the rendered dashboard, embedded research data and credits.
2. Run `python -m tests.test_distribution`. It prints the current dashboard digest and exits with an error if the inventory or [redistribution review](#open-decisions) is incomplete or stale. All four decisions are currently open.
3. Review each source group against the [dashboard audit](#dashboard-audit). Record supporting evidence or remove unapproved material. Record the reviewed digest in `docs/distribution.json` only after checking the final files. Repeat the strict check before publishing.

The digest covers `index.html`, the listed stylesheets and scripts, `LICENSE`, `README.md`, the ranking methodology, source register and inventory. It normalizes line endings. Review other public files, raw data, screenshots and repository history separately. A matching digest only confirms that the checked files match the recorded review.

### Rollback

Restore a previously reviewed static build through a new change on the publishing branch. Verify the live dashboard and credits afterward.
