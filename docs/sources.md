# Distribution review · 28 December 2026

**The full public dashboard has unresolved redistribution questions.** This review covers the public data inputs, rendered planner and downloadable bundle. The findings record what the linked notices cover. They do not establish unrestricted rights to an entire dataset. OS Buddy’s [data license](../DATA_LICENSE.md) covers original contributions only. See [credits](../ATTRIBUTIONS.md) for individual source pages.

## Sources with reuse terms

| Material | Evidence and scope | Treatment |
|---|---|---|
| Google Developers timeline and stipend guidance | [Site policy](https://developers.google.com/terms/site-policies) and [timeline notice](https://developers.google.com/open-source/gsoc/timeline) allow reuse of covered content under CC BY 4.0. Brand assets and separately marked content are excluded. | Credit Google and identify summarized dates and amounts. Do not extend this to the organization directory or third-party API. |
| Outreachy cohort pages | [Past projects](https://www.outreachy.org/past-projects/) link to [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) with exceptions for logos and separately credited photos. | Credit Outreachy for normalized community names and cohort evidence, preserve the source license and omit images. |
| CNCF mentoring lists | [Mentoring repository](https://github.com/cncf/mentoring) lists Apache 2.0 and [CC BY 4.0 for content](https://github.com/cncf/mentoring/blob/main/LICENSE-CONTENT). | Credit CNCF mentoring contributors for normalized term lists. Keep separate third-party links and code outside this grant. |
| LF Decentralized Trust | [Mentorship repository](https://github.com/LF-Decentralized-Trust-Mentorships/mentorship-program) lists [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). | Use project names, factual counts and links. Before distributing repository material, include the license, retained notices, applicable NOTICE information and modification notices. |
| Linux Foundation and KubeStellar | [Foundation terms](https://www.linuxfoundation.org/legal/terms) default to CC BY 3.0 for covered site content. [KubeStellar](https://kubestellar.io/en/programs/ifos) identifies Apache 2.0. | Use factual summaries and links. No blanket license inferred for LFX API data, partner sites or logos. |
| Djangonaut Space | [Program repository](https://github.com/djangonaut-space/program) is MIT licensed. | Keep repository notices if copying that material. The separate [session page](https://djangonaut.space/sessions/2027-session-8/) is linked for dates only. |

## Remaining decisions for the full research preview

| Review group | What was checked | Disposition |
|---|---|---|
| directory | [GSoC Organizations API](https://api.gsocorganizations.dev/), [Google archive](https://summerofcode.withgoogle.com/programs/2026/organizations) and [participant terms](https://summerofcode.withgoogle.com/terms) | API availability and participant grants to Google do not establish a downstream dataset license. Check provenance for catalog, historyData, legacy, listings and snapshot fields. Retain independently supported facts or replace uncertain fields before release. |
| events | [GitHub terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service), [acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies), [GH Archive](https://www.gharchive.org/) and [ClickHouse](https://clickhouse.com/demos/explore-github-with-clickhouse-powered-real-time-analytics) | GH Archive describes aggregate processing. No blanket license for republishing underlying messages was established. Review the aggregate counts in snapshot and projectSamples. Exclude event payloads, author IDs and comments. |
| programs | [MLH terms](https://www.mlh.com/terms) restrict republication of site materials outside personal noncommercial use without written consent. No broad grant established for [KDE](https://kde.org/community/whatiskde/impressum/), [Summer of Bitcoin](https://www.summerofbitcoin.org/organizations), [FOSS Hack](https://fossunited.org/fosshack/2026), [Hacktoberfest](https://hacktoberfest.com/), [Summer of Haskell](https://summer.haskell.org/), [Open Mainframe](https://openmainframeproject.org/community/mentorship-program/) or [LFX listings](https://mentorship.linuxfoundation.org/programs). | Keep links and independently written factual summaries. Verify the basis for each retained roster and remove unlicensed expression. Do not distribute scraped pages, complete live rosters, branding or proposal archives. |
| credits | [Attributions](../ATTRIBUTIONS.md), data files, generated page and dashboard image | Check that required credits and notices travel with every distribution. Verify the source repository and earlier commits separately before making them public. |

## Reviewed blank release

The blank review in `docs/blank-distribution.json` resolves the four groups by exclusion for this package only. No external permission was inferred from public access. The inventory in `docs/source-inventory.json` maps each group to local files.

| Group | Verified treatment |
|---|---|
| Directory | Empty catalog, histories, choices and legacy mappings. No roster files. |
| Events | Empty snapshots and measurements. No event payloads or contributor records. |
| Programs | Empty routes, funding evidence, rankings and calendar. Resource links remain. |
| Credits | No research plan, dataset files, copied pages or screenshots. LICENSE includes the current rights notice and the original MIT text for previously licensed code. |

The blank renderer in `osbuddy/edition.py` reads the planner schema and contract. The packager in `release.py` checks inventory coverage, the exact asset list, serialized planner data and the reviewed digest before writing the ZIP. Digest inputs include file paths and contents with normalized line endings. ZIP metadata is excluded. The manual workflow uses this edition for preview and release ZIPs. The manual Pages job requires the full review. Publishing directly from a branch bypasses this check. The SHA-256 sidecar checks the resulting ZIP bytes.

## Full research preview

Keep the full review in `docs/distribution.json` separate. Each group needs a disposition of `permitted` or `removed`, evidence, a reviewer and a date. Bind those records to the full preview digest only after resolving the issues above. Keep private correspondence out of Git. Review the public history and screenshots separately. The digest covers only packaged files.
