# How OS Buddy ranks communities

Ranks prioritize research. They cannot predict an individual application outcome.

## Which records qualify?

A name must appear in the same program in 2024, 2025 and 2026. Multiple cohorts in one year count as one year. A fourth year requires 2023 evidence. Each year on a card links to the source. Some programs list organizations, others list projects or project families.

The snapshot contains 165 program entries. GSoC has 128, Outreachy 11, CNCF LFX 18 and LF Decentralized Trust 4. Only 87 entries qualify for ranks across GSoC, Outreachy and CNCF LFX. The remaining 78 entries are available for research. Open Mainframe, Djangonaut Space, Season of KDE and Summer of Bitcoin each have one verified example. Those four remain unranked. This is partial coverage, particularly for smaller programs.

## Five factors

| Factor | Weight | How to read it |
| --- | ---: | --- |
| Funding | Filter | Verified project and cycle terms override the program default. Values of 100, 50 and 0 indicate a stipend route, mixed listings and unpaid or no advertised funding respectively. Unknown terms stay unknown. Funding contributes no points. |
| Lower public mention count | 20% | Fewer distinct accounts mentioning the program in public issue or PR discussions get a higher score. No observed mentions means unknown. Mentors can be included. |
| Peer review or reply | 25% | Fraction of sampled PRs formally reviewed by another account within seven days. GSoC can also include another account replying to a GSoC thread in seven days. Available signals are averaged after adjustment. A reply may come from a peer. |
| Merge outcomes | 30% | Fraction of sampled PR openings with a merge event in 30 days. Regular contributors are included. |
| Capacity | 25% | Number of 2026 archived projects or listings in that program. This is a proxy for past opportunity volume. It lacks applicant counts and does not measure acceptance rates. |

Scores use the **full eligible list** for that program even after filtering. For each quantitative signal, the lowest value gets 0 and the highest 100. Tied values receive the average position. The formula is 100 × (number below + half the other ties) / (number observed − 1). Interest reverses this number. Fewer than two observations gives an unknown factor.

For noisy activity, OS Buddy adjusts the score toward 50. Multiply the distance from 50 by n / (n + k), then restore the midpoint. Use k = 30 for PR counts, 5 for threads and 4 for discussion accounts. A proxy subproject retains 60% of the adjusted distance. For example, a 90th-percentile direct sample of 30 PRs becomes 70.

Unknown values contribute a neutral 50. Funding alone is insufficient for a rank. Funding and capacity alone do not qualify. Inspect the coverage count and raw figures before acting. Totals round to one decimal. Equal scores share a rank and the next rank skips the tie. Factor sorts put unknown values last.

## Confidence and sorting

Limited evidence means fewer than four known signals or fewer than 20 sampled PRs. Strong evidence requires all five signals, at least 50 PRs and a direct sample. Other comparable entries have moderate evidence. These are coverage labels, not statistical confidence intervals. A ranking remains relative to its original program. Limited entries receive no total or rank. Default sorting moves them to the end, while explicit factor sorts use the requested signal.

Live repository samples do not rewrite historical PR evidence. Activity uses GitHub author association labels for first-time contributors and owner, member or collaborator reviews. These labels do not identify the assigned mentor. No formal review means no qualifying review was observed within the sample.

## Sources and limitations

- [Google archive](https://summerofcode.withgoogle.com/programs/2026/organizations) and [GSoC Organizations](https://api.gsocorganizations.dev/) supply historical names and project counts. [Google's stipend page](https://developers.google.com/open-source/gsoc/help/student-stipends/) explains project and location differences.
- [Outreachy cohorts](https://www.outreachy.org/past-projects/) use project cards in May and December 2026. [CNCF LFX](https://github.com/cncf/mentoring/tree/main/programs/lfx-mentorship/2026) uses project headings across three terms for matching project names. Separate headings for Knative Functions and Volcano subprojects are excluded.
- [LF Decentralized Trust](https://lf-decentralized-trust-mentorships.github.io/mentorship-program/latest/projects/2026/) uses rows explicitly naming the project in the related projects column. Fabric-X alone is excluded from Fabric. Funding can differ between tracks and years.
- [Public GitHub events via ClickHouse](https://clickhouse.com/demos/explore-github-with-clickhouse-powered-real-time-analytics) cover January through March 2026 in UTC, with follow-up through April. PRs are matched by repository and number. Accounts ending in [bot] were excluded, along with several common automated PR accounts. Events can be incomplete and automation may remain. Many projects use other platforms. Unobserved activity is not evidence of inactivity.
- Discussion counts use case-insensitive matches for GSoC or Google Summer of Code, LFX, Outreachy, Djangonaut or Summer of Bitcoin in sampled issue and comment events. Mentions can be unrelated. No private conversations or applicant lists were accessed.
- [Program directory](https://github.com/yashisrani/List-of-OpenSource-Programs) and [community proposal archive](https://github.com/satwiksps/GSoC_archive_2026) are discovery resources. Program rules take precedence.

## Shared paid routes

Only programs with a documented stipend route and verified three-year records qualify. OS Buddy matches exact community names or an explicit community mapping, including GNOME and GNOME Foundation. Each program counts at most once. A parent foundation and a related project do not automatically match. Each button opens the relevant program and its own evidence.

The Directory combines 183 GSoC 2026 organizations, 35 company projects and one cloud practice entry. This 219-entry archive retains its earlier weights, four-year funding history, 2025–26 capacity calculation and personal trial scores. Its in-app explanation describes that model. Those legacy totals do not feed the program rankings.
