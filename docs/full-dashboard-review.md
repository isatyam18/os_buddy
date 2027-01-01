# Full dashboard release review

Local audit on 29 December 2026. This record is separate from the blank workspace. It does not grant redistribution rights.

## Scope checked

The full preview has 219 directory entries, 14 programs, 165 recurring entries, 87 ranks and 12 calendar events. The static page embeds the data in JSON. Anyone who can view the site can retrieve the data, even when its Git repository is private. The ZIP also includes the source notices. This review excludes the Python server, Git history, screenshots, raw refresh downloads and user records.

| Group | Findings | Remaining decision |
| --- | --- | --- |
| Directory | The official [2026 organization endpoint](https://summerofcode.withgoogle.com/api/program/2026/organizations/) returned 183 organizations. All 183 distinct local organization slugs matched. The other entries are 35 company projects and one cloud practice entry. The 128 recurring GSoC entries had matching annual links in the 2024, 2025 and 2026 rosters. | Establish rights to reuse the compiled fields, including tags, links, annual participation and project counts. The [third-party API](https://api.gsocorganizations.dev/) describes scraped data. Its download instructions alone do not establish reuse rights. The project endpoints returned HTTP 401, so this audit could not independently reproduce historical counts there. |
| Events | The shipped snapshot and ranking metrics contain aggregates and links. They omit raw comments, author lists and event payloads. The embedded browser data had no email addresses. | Record the original collection method and applicable conditions for the historical ClickHouse sample. [GH Archive](https://www.gharchive.org/) describes aggregation. [GitHub acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) addresses research using public non-personal information. Confirm this use meets the applicable terms or replace the measurements with a documented permitted sample. |
| Programs | The full footer credits Google Developers, Outreachy and CNCF. MLH appears as a program link and funding summary, with no recurring MLH roster. | Check remaining program fields and funding summaries against [the source register](sources.md). Retain original factual summaries and permitted adaptations with notices. Review any copied content separately. |
| Credits | The full bundle includes LICENSE, DATA_LICENSE.md and ATTRIBUTIONS.md. The page links to credits. The blank digest is unchanged. | Match the final sources and any additional notice requirements to the reviewed archive before signing off. |

## Permission requests ready for review

No request has been sent. Keep correspondence private. A provider can only grant rights it controls. A public archive match establishes accuracy, not permission.

### Google Summer of Code

[Program contact](https://developers.google.com/open-source/gsoc/contact) · gsoc-support@google.com

> I maintain OS Buddy, my personal planner for open-source contributions. May I publish a free GitHub Pages dashboard that includes organization names, participation years, technology and topic tags, project counts and public resource links from the GSoC archives? Visitors can download the site data and export filtered results. I calculate my own rankings and will credit the sources. I exclude submitted proposals, logos and personal contact details. Please identify applicable terms, attribution requirements, any restricted fields and whether periodic updates are allowed.

### GSoC Organizations API

[API contact](https://api.gsocorganizations.dev/) · contact@gsocorganizations.dev

> May OS Buddy display, aggregate and redistribute historical organization participation and project counts from your API in a free public GitHub Pages dashboard, including embedded JSON, filtered CSV exports and periodic refreshes? Could you confirm the license for your compilation, any upstream restrictions and the attribution you require? I can link to your service and identify my modifications.

## Release conditions

Record the evidence or documented replacements for each group in the full review manifest. Rebuild, inspect and bind the reviewed digest using the [deployment procedure](deployment.md). The source repository and Pages site are public. Existing publication does not resolve these questions. Review the deployed content and remove or replace material without sufficient permission. Never reuse the blank digest for a full site.
