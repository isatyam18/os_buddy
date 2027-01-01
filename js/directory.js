let order = 'priority';
function clearDirectory() {
  query = group = filter = '';
  order = 'priority';
  page = 0;
  render();
  $('search').focus();
}
const evidence = new Map(snapshot.map((r) => [r.name, r]));
function info(o) {
  const record = evidence.get(o.title);
  if (!record) return;
  const i = historyData.gs.findIndex(r => r.match === o.title);
  const result = rankings.gs[i];
  return {...record, rank:result?.rank, priority:result?.total};
}
function rankSort(a, b) {
  let x = info(a.o),
    y = info(b.o);
  if (order === 'trial')
    return (score(b.o) ?? -1) - (score(a.o) ?? -1) || (x?.rank ?? 999) - (y?.rank ?? 999);
  return (y?.[order] ?? -1) - (x?.[order] ?? -1) || (x?.rank ?? 999) - (y?.rank ?? 999);
}
function rankingMenu() {
  return '<label>Sort archive <select id="rankBy" onchange="order=this.value;page=0;render()"><option value="priority">GSoC program priority</option><option value="trial" '+(order==='trial'?'selected':'')+'>Your trial scores</option></select></label><p>Historical directory · January–March 2026 activity followed through April. Only qualifying recurring GSoC organizations receive a program rank.</p>';
}
function rankCard(o) {
  const x = info(o);
  if (!x) return '<small>Outside the ranked snapshot</small>';
  let rows = [
    [
      'Paid route',
      x.matchedYears
        ? 'GSoC ' + x.matchedYears + ' yr' + (x.outreachyArchive ? ' + Outreachy' : '')
        : 'Unverified',
    ],
    ['GSoC accounts', x.gsocAccounts ?? 'Unknown'],
    ['Threads answered in 7d', x.threads ? x.replies7d + ' / ' + x.threads : 'Unknown'],
    ['PRs reviewed in 7d', x.PRs ? x.reviews7d + ' / ' + x.PRs : 'Unknown'],
    ['PRs merged in 30d', x.PRs ? x.merged30d + ' / ' + x.PRs : 'Unknown'],
    ['Projects 2025 / 2026', (x.projects2025 ?? '—') + ' / ' + (x.projects2026 ?? '—')],
  ];
  return `<section class="rank"><div class="row"><b>GSoC ${x.rank ? '#' + x.rank : 'Research only'}</b><strong>${x.priority != null ? x.priority.toFixed(1) + ' / 100' : ''}</strong></div><small>${x.sample === 'Small' ? 'Under 20 PRs' + (x.subproject ? ' · subproject' : '') : x.sample === 'Direct' ? 'Direct repository' : x.sample}${order !== 'priority' && order !== 'trial' ? ' · Sort score ' + (x[order] ?? 'unknown') : ''}</small>${rows.map(([k, v]) => '<div class="row"><span>' + k + '</span><b>' + v + '</b></div>').join('')}<div class="links">${link(x.sampleRepo, x.sampleRepo.replace(gh, ''))} ${link(x.outreachyArchive, 'Outreachy history')} ${link(x.profile, 'Past projects')}</div></section>`;
}
function exportRanking() {
  const fields = [
    'rank', 'priority',
    ...Object.keys(snapshot[0]).filter((k) => k !== 'rank'),
    ...Object.keys(schema.Organizations),
    'years',
    'history',
    'policy',
    'topics',
    'site',
    'personalTrial',
  ];
  let rows = [
    fields,
    ...selectOrgs(
      data.Organizations.map((o, i) => ({ o, i })).filter(({ o }) => !filter || o.stage === filter),
    ).map(({ o }) => {
      const x = { ...o, ...info(o), name: o.title, personalTrial: score(o) };
      return fields.map((k) => x[k]);
    }),
  ];
  download(
    'Directory.csv',
    '\ufeff' +
      rows
        .map((r) =>
          r
            .map(
              (v) =>
                '"' +
                String(v ?? '')
                  .replace(/^[\s]*[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(','),
        )
        .join('\r\n'),
    'text/csv;charset=utf-8',
  );
}

let query = '',
  group = '',
  page = 0;
const isRepo = (u) => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(u);
const starter = [
  'Mesa',
  'Joplin',
  'OpenWISP',
  'stdlib',
  'OpenVINO',
  'Minikube',
  'KDE',
  'Django Software Foundation',
  'Zulip',
  'Meshery',
  'Jenkins',
  'AnkiDroid',
  'SymPy',
  'Open Food Facts',
  'Wagtail',
  'Kornia',
  'Gemini CLI',
  'webpack',
  'Kubeflow',
  'JabRef e.V.',
];
function selectOrgs(list) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return list
    .filter(({ o }) => {
      const text = [o.title, o.stack, o.area, o.company, o.topics, o.repo, o.route, o.years, o.notes]
        .join(' ')
        .toLowerCase();
      return (
        words.every((w) => text.includes(w)) &&
        (!group ||
          {
            outreach: info(o)?.outreachyArchive,
            direct: info(o)?.sample === 'Direct',
            discuss: info(o)?.threads,
            large: info(o)?.PRs >= 20,
            companies: o.company,
            gsoc: o.slug,
            repeat: (historyData.gs||[]).some((r) => r.match === o.title),
            short: ['Primary', 'Backup', 'Trial'].includes(o.stage),
            start: starter.includes(o.title),
            listed: o.verified === 'Listed for GSoC 2027',
            repos: isRepo(o.repo),
          }[group])
      );
    })
    .sort(rankSort);
}
function controls() {
  return `<section class="strip"><div class="row"><strong>Historical research directory</strong>${link('https://summerofcode.withgoogle.com/programs/2026/organizations', 'Google archive')}</div>
${rankingMenu()}<p>Company connections include projects started or supported by a company. They do not imply hiring, sponsorship or a 2027 slot. Past years match Google’s 2023–26 names or slugs. Renames may be missed.</p>
<div class="links"><input style="flex:2;min-width:180px" id="search" aria-label="Search organizations" placeholder="Search company, project or stack" value="${esc(query)}" oninput="searchOrgs(this)"><select style="flex:1;min-width:170px" aria-label="Directory" onchange="group=this.value;page=0;render()">${Object.entries(
    {
      '': 'All projects',
      outreach: 'Outreachy history',
      direct: 'Direct samples · 20+ PRs',
      large: 'All samples · 20+ PRs',
      discuss: 'GSoC threads observed',
      start: 'Starter mix',
      companies: 'Company projects',
      gsoc: 'GSoC 2026',
      repeat: 'GSoC every year 2024–26',
      repos: 'GitHub repositories',
      short: 'My shortlist',
      listed: 'Marked listed for 2027',
    },
  )
    .map(
      ([v, l]) => '<option value="' + v + '" ' + (group === v ? 'selected' : '') + '>' + l + '</option>',
    )
    .join(
      '',
    )}</select><button onclick="clearDirectory()">Clear filters</button><button onclick="exportRanking()">Export matches</button></div></section>`;
}
function searchOrgs(input) {
  query = input.value;
  page = 0;
  let pos = input.selectionStart;
  render();
  $('search').focus({ preventScroll: true });
  $('search').setSelectionRange(pos, pos);
}
function pager(n) {
  page=Math.max(0,Math.min(page,Math.ceil(n/12)-1));
  return (
    '<div class="row pager" tabindex="-1" style="margin-top:12px"><strong>' +
    n +
    ' matches ' +
    (n ? ' / page ' + (page + 1) + ' of ' + Math.ceil(n / 12) : '') +
    '</strong><div class="links"><button ' +
    (page <= 0 ? 'disabled' : '') +
    ' onclick="flipPage(-1)">Previous</button><button ' +
    ((page + 1) * 12 >= n ? 'disabled' : '') +
    ' onclick="flipPage(1)">Next</button></div></div>'
  );
}
function suggestion(o) {
  if (tab !== 'Organizations') return '';
  if (o.external)
    return 'Find the external ticket tracker in the contribution guide. Check for an existing fix before starting.';
  if (!isRepo(o.repo))
    return 'Choose one subproject from the community page. Save its exact repository in Edit and check its own contribution rules.';
  if (/sdk|client|driver/i.test(o.area))
    return 'Check whether the SDK is generated. Reproduce a reported edge case with a local fixture before editing code.';
  if (/ML|inference|model/i.test(o.area))
    return 'Check hardware needs. Run a minimal example and compare results with the documented output.';
  return 'Read the contribution rules and two recent reviews. Identify one reproducible issue with no competing PR and run a focused test.';
}
function more(o) {
  let u = o.repo?.replace(/\/$/, '');
  return (
    ' ' +
    [
      link(o.site, 'Website'),
      link(o.history, 'Past ideas'),
      link(o.policy, 'AI policy'),
      link(o.channel, 'Community'),
      o.slug
        ? link(
            'https://summerofcode.withgoogle.com/programs/2026/organizations/' +
              encodeURIComponent(o.slug),
            '2026 profile',
          )
        : '',
      isRepo(u) && !o.external ? link(u + '/contribute', 'First issues') : '',
    ].join(' ')
  );
}
function logWork(i, t) {
  let o = data.Organizations[i];
  go(t);
  edit(-1,{source:'directory/'+o.uid,defaults:{org:o.title,notes:[o.repo,o.guide].filter(Boolean).join('\n')}});
}
async function refreshPR(i, btn) {
  let o = data.Contributions[i],
    m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\/?(?:[?#].*)?$/.exec(o.pr);
  if (!m || [m[1], m[2]].some((x) => /^\.+$/.test(x)))
    return alert('Enter a public GitHub pull request URL.');
  btn.disabled = true;
  btn.textContent = 'Checking…';
  try {
    let r = await fetch('https://api.github.com/repos/' + m[1] + '/' + m[2] + '/pulls/' + m[3], {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error();
    let p = await r.json();
    let stage = p.merged_at
      ? 'Merged'
      : p.state === 'closed'
        ? 'Closed'
        : p.draft
          ? 'Draft PR'
          : o.stage === 'Changes requested'
            ? 'Changes requested'
            : 'In review';
    if (o !== data.Contributions[i] || o.pr !== m[0]) return;
    const previous=o.stage;
    Object.assign(o, { stage, opened: p.created_at.slice(0, 10), last: p.updated_at.slice(0, 10) });
    if(p.merged_at)o.mergedOn=p.merged_at.slice(0,10);
    recordStage(o,previous);
    save();
    announce('PR updated · '+stage,null,stage==='Merged'&&stage!==previous);
  } catch {
    notify(
      'Could not read this public PR. Check the link, connection or GitHub rate limit. You can still update it manually.',null,true,
    );
  } finally {
    btn.disabled = false;
    btn.textContent = 'Refresh PR';
  }
}
