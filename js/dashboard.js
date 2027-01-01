const routeKeys = Object.keys(routes);
let phrase = '',
  subset = '',
  by = 'rank';
function openMatch(id, index) {
  go(id);
  subset='';page=0;
  rememberProject(id,index);
  phrase = historyData[id][index].name;
  render();
  $('historySearch').focus({ preventScroll: true });
}
function methodology(id) {
  return $('method-' + id).innerHTML;
}
function filtered() {
  return allMatches()
    .filter(
      ({ id, o, i }) =>
        id === tab &&
        (!subset || (subset === 'research' ? rankings[id][i].rank === null : subset === 'four' ? o.refs[cycle.previous] : pinned(id, i))) &&
        [o.name, o.topic, o.match].join(' ').toLowerCase().includes(phrase.toLowerCase().trim()),
    )
    .sort((a, b) => {
      const value = (x) => {
        const r = rankings[tab][x.i];
        if (by === 'years') return r.metrics.years;
        if (by === 'az') return 0;
        return (by === 'rank' ? r.total : r.factors[by]) ?? -1;
      };
      if (by === 'rank') {
        const diff =
          Number(rankings[tab][a.i].confidence === 'Limited') -
          Number(rankings[tab][b.i].confidence === 'Limited');
        if (diff) return diff;
      }
      return value(b) - value(a) || a.o.name.localeCompare(b.o.name);
    });
}
function exportHistory() {
  const rows = tab === 'Dashboard' ? allMatches() : filtered();
  if (!rows.length) return alert('No records match this view.');
  const csvRows = [
    [
      'Program',
      'Community or project',
      'Area',
      'Project link',
      'Saved',
      'Rank',
      'Priority',
      ...Object.keys(weights),
      'Confidence',
      'Signals', 'Activity period',
      'Sample',
      'PRs',
      'Reviewed 7d',
      'Merged 30d',
      'Program accounts',
      cycle.end + ' capacity proxy',
      ...cycle.years,
    ],
    ...rows.map(({ id, i, o }) => {
      const r = rankings[id][i],
        m = r.metrics;
      return [
        routes[id][0],
        o.name,
        o.topic,
        o.url,
        pinned(id, i) ? 'Yes' : 'No',
        r.rank,
        r.total,
        ...Object.values(r.factors).map((v) => (v == null ? '' : v.toFixed(1))),
        r.confidence,
        r.known, m.period,
        m.repo,
        m.count || '',
        m.reviewed,
        m.merged,
        m.accounts,
        m.volume,
        ...cycle.years.map((y) => (o.refs[y] || []).join(' | ')),
      ];
    }),
  ];
  download(
    tab + '-history.csv',
    '\ufeff' +
      csvRows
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

function pinfo(id) {
  return data.Programs.find((o) => o.programId === id);
}
function pickKey(id, i) {
  return id + '/' + historyData[id][i].name;
}
function pinned(id, i) {
  return data.picks?.includes(pickKey(id, i));
}
async function togglePick(id, i, redraw = true) {
  let choice = pickKey(id, i);
  data.picks = pinned(id, i)
    ? data.picks.filter((x) => x !== choice)
    : [...(data.picks || []), choice];
  const wasAdded=pinned(id,i);
  const originTab = tab,epoch=plannerEpoch;
  await persist();
  if(epoch!==plannerEpoch)return;
  if (redraw && originTab === tab) {
    render();restoreFocus('[data-bookmark="'+i+'"]');
  }
  announce(historyData[id][i].name+(wasAdded?' added to shortlist':' removed from shortlist'),()=>{
    if(!!pinned(id,i)!==!!wasAdded)return;
    data.picks=wasAdded?data.picks.filter(x=>x!==choice):[...(data.picks||[]),choice];
    persist();if(tab==='Explore')showChoices();else if(tab===id||tab==='Dashboard')render();
  });
}
function allMatches() {
  return Object.entries(historyData).flatMap(([id, rows]) => rows.map((o, i) => ({ id, o, i })));
}
function related(id, i, t) {
  let o = historyData[id][i];
  const org=o.name+' / '+routes[id][0],community=choices.find(c=>c.id===id&&c.index===i).uid;
  go(t);
  edit(-1,{source:'community/'+community,defaults:{org,notes:[o.url,o.refs[cycle.end][0]].join('\n')},meta:{community,originalOrg:org}});
}
function viewRank(id, i) {
  let o = historyData[id][i];
  go('Organizations');
  query = o.match || o.name;
  render();
}
function browsePrograms() {
  $('programList').focus();
  $('programList').scrollIntoView();
}
function filterPrograms(filter) {
  const cards = Array.from(document.querySelectorAll('.route'));
  let count=0;
  for (const card of cards) {
    const {pay,repeat}=card.dataset;
    card.hidden=!(filter==='all'||(filter==='stipend'&&pay==='Stipend')||
      (filter==='mixed'&&pay==='Varies by listing')||(filter==='repeat'&&repeat==='yes'));
    if(!card.hidden) count++;
  }
  for(const button of $('programFilters').querySelectorAll('button'))
    button.setAttribute('aria-pressed',button.dataset.filter===filter);
  $('programCount').textContent=count+' of '+cards.length+' programs';
  for(const grid of document.querySelectorAll('#view > .grid')){
    const empty=!grid.querySelector('.route:not([hidden])');
    grid.hidden=empty;
    const prev=grid.previousElementSibling;
    prev.hidden=empty;
    if(prev.matches('p')) prev.previousElementSibling.hidden=empty;
  }
}
function nextCard() {
  const queue = ['Programs','Applications','Contributions','Contacts']
    .flatMap(t=>data[t].map((o,i)=>({t,i,o})))
    .filter(({o})=>active(o)&&o.date&&Number.isFinite(Date.parse(o.date)))
    .sort((a,b)=>a.o.date.localeCompare(b.o.date));
  const upcoming=queue.filter(({o})=>timed(o)?!due(o):o.date>=today());
  const past=queue.length-upcoming.length;
  const milestone=data.Plan.filter(active).sort((a,b)=>(a.date||'z').localeCompare(b.date||'z'))[0];
  const items=upcoming.slice(0,3).map(({t,o,i})=>{
    const day=new Date(timed(o)?o.closing:o.date+'T12:00:00');
    return `<button class="deadline" onclick="go('${t}',${i})">
      <time datetime="${esc(o.date)}">${day.toLocaleString('en',{month:'short'})}<b>${day.getDate()}</b></time>
      <span><strong>${esc(o.title)}</strong><small>${t==='Programs'?'Applications close':t+' follow-up'} · ${day.getFullYear()}${timed(o)?' · '+day.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',timeZoneName:'short'}):''}</small></span>
      ${icon('arrow')}</button>`;
  }).join('');
  return (items||'<p>No upcoming dates. Add a follow-up or check the calendar.</p>')+
    `<button class="text-action" onclick="${past?'attentionPanel()':"go('Plan')"}">${past?past+(past===1?' overdue item':' overdue items'):milestone?'Next · '+esc(milestone.title):'View weekly plan'} →</button>`;
}
function homeView() {
  const panel = $('home-layout').content.cloneNode(true);
  panel.querySelector('#introGuide').hidden = data.guided === false;
  const filters=panel.querySelector('#programFilters');
  filters.querySelectorAll('button').forEach(b=>b.onclick=()=>filterPrograms(b.dataset.filter));
  panel.querySelector('#programCount').textContent=Object.keys(routes).length+' programs';
  const pins = allMatches().filter(({ id, i }) => pinned(id, i));
  const stats = {
    pins: pins.length,
    prs: data.Contributions.filter((o) => o.pr && active(o)).length,
    applications: data.Applications.filter(active).length,
  };
  for (const element of panel.querySelectorAll('[data-stat]')) {
    element.textContent = stats[element.dataset.stat];
  }
  for (const element of panel.querySelectorAll('[data-program]')) {
    const entry = pinfo(element.dataset.program);
    element.textContent = entry?.date ? 'Closes ' + date(entry.date) : entry?.stage || '';
  }
  panel.querySelector('[data-next]').innerHTML = nextCard();
  const shortlist = panel.querySelector('[data-shortlist]');
  if (pins.length) shortlist.replaceChildren();
  const unresolved = (data.picks || []).filter(k => !pins.some(p => pickKey(p.id,p.i) === k));
  if (unresolved.length) shortlist.append("Review unavailable saved projects · " + unresolved.join(", "));
  const moved = data.Programs.filter(o => o.previousDeadline);
  if (moved.length) panel.querySelector('[data-next]').prepend("Updated closing dates · " +
    moved.map(o => o.title + " from " + o.previousDeadline + " to " + (o.date || "unconfirmed")).join(", "));
  for (const { id, o, i } of pins) {
    const button = document.createElement('button');
    button.textContent = routes[id][0] + ' / ' + o.name + ' →';
    button.onclick = () => {
      openMatch(id,i);
    };
    shortlist.append(button);
  }
  journey(panel);
  dashboardPlus(panel);
  panel.querySelectorAll('.overview b').forEach(n=>{if(Number(n.textContent)>20)countUp(n,Number(n.textContent));});
  return panel;
}
function routeMenu() {
  return `<div class="switch-program">
    <button class="text-action" onclick="go('Dashboard');browsePrograms()">← All programs</button>
    <select aria-label="Switch program" onchange="go(this.value)">${routeKeys.map(id=>
      `<option value="${id}" ${tab===id?'selected':''}>${esc(routes[id][0])}</option>`
    ).join('')}</select></div>`;
}
function historySearch(input) {
  phrase = input.value;
  let n = input.selectionStart;
  page = 0;
  render();
  $('historySearch').focus({ preventScroll: true });
  $('historySearch').setSelectionRange(n, n);
}
function historyCard({ id, i, o }) {
  const card = $('community-card').content.firstElementChild.cloneNode(true);
  const r = rankings[id][i],
    m = r.metrics;
  const content = (selector, value) => {
    card.querySelector(selector).textContent = value;
  };
  content('.pill', m.years + ' years');
  content('h3', o.name);
  content('.topic', o.topic);
  content('strong', r.rank ? '#' + r.rank + ' · ' + r.total.toFixed(1) + '/100' : 'Research only');
  content(
    '.coverage',
    r.confidence +
      ' evidence · ' +
      r.known +
      '/5 signals' +
      (m.count && m.count < 20 ? ' · small sample' : ''),
  );
  for (const node of card.querySelectorAll('[data-factor]')) {
    const k = node.dataset.factor;
    node.textContent =
      k === 'funding'
        ? o.funding?.status || terms({ title: routes[id][1] })[0]
        : r.factors[k] == null
          ? 'Unknown'
          : Math.round(r.factors[k]);
  }
  const proof = card.querySelector('.evidence');
  proof.textContent = m.period + ' · ' + r.explanation + (o.parent ? ' Parent · '+o.parent : '');
  const fundingInfo = o.funding || fundingEvidence[id];
  proof.insertAdjacentHTML(
    'beforeend',
    ' ' +
      (o.activity ? link(o.activity.source,'Activity evidence') : '') +
    link(m.repo, m.subproject ? 'Sample subproject' : 'Sample repo') +
      ' ' +
      link(o.capacitySource, 'Capacity source') +
      ' ' +
      link(
        fundingInfo.source,
        'Funding · ' + fundingInfo.year + ' · recorded ' + esc(fundingInfo.checked) + (fundingInfo.verification === 'Manual check only' ? ' · manual check only' : ''),
      ),
  );
  const years = Object.entries(o.refs);
  card.querySelector('.proof').innerHTML = years
    .map(
      ([year, urls]) =>
        '<div>' +
        link(urls[0], esc(year)) +
        (urls.length > 1 ? ' +' + (urls.length - 1) : '') +
        '</div>',
    )
    .join('');
  if (years.some(([, urls]) => urls.length > 1)) {
    card
      .querySelector('.proof')
      .insertAdjacentHTML(
        'afterend',
        '<details><summary>All cohort links</summary>' +
          years
            .map(([year, urls]) => urls.map((u, j) => link(u, esc(year) + ' · ' + (j + 1))).join(' '))
            .join('<br>') +
          '</details>',
      );
  }
  card.querySelector('.project').innerHTML =
    link(o.url, 'Project') +
    (id === 'gs' && evidence.has(o.match)
      ? `<button onclick="viewRank('${id}',${i})">Directory details</button>`
      : '');
  const button = card.querySelector('[aria-pressed]');
  button.dataset.bookmark=i;
  button.setAttribute('aria-description',o.name);
  button.setAttribute('onclick', `togglePick('${id}',${i})`);
  if (pinned(id, i)) {
    button.setAttribute('aria-pressed', 'true');
    button.className = 'primary';
    button.textContent = 'Saved ✓';
  }
  for (const action of card.querySelectorAll('[data-target]'))
    action.setAttribute('onclick', `related('${id}',${i},'${action.dataset.target}')`);
  const share = document.createElement('a');
  share.href = '#project=' + encodeURIComponent(pickKey(id,i));
  share.textContent = 'Project link';
  card.querySelector('.project').append(share);
  const n=choices.findIndex(c=>c.id===id&&c.index===i);
  if(n>=0)card.querySelector('.project').insertAdjacentHTML('afterbegin',`<button onclick="profilePanel(${n})">Profile</button>`);
  return card.outerHTML;
}
function routeView() {
  let [label, , , note] = routes[tab],
    o = pinfo(tab),
    rows = filtered();
  const program=programs.find(p=>p.programId===tab);
  const title=routes[tab][1];
  const closing=programEvents.find(e=>e.program===tab && e.title==='Applications close' && e.when.startsWith(String(cycle.current)));
  const cutoff=closing?.when.includes('T') ? new Date(closing.when).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : date(closing?.when);
  const top=routeMenu()+`<div class="row"><h1>${esc(label)}</h1>
    ${o ? `<button onclick="go('Programs',${data.Programs.indexOf(o)})">Update status · ${esc(o.stage)}</button>` : ''}</div>
    <p class="sub">${esc(note)}</p>
    <div class="strip funding-summary"><div class="row"><b>${esc(funding[title][0])}</b>
    ${cutoff ? '<strong>Closes '+esc(cutoff)+'</strong>' : ''}
    ${link(program?.url,'Program page')}</div>
    <p>${esc(funding[title][1])} ${link(fundingEvidence[tab]?.source,'Funding details')}</p>
    ${o ? '<small>'+esc(cutoff ? o.action : [o.window,o.action].filter(Boolean).join(' · '))+'</small>' : ''}</div>`;
  if (!historyData[tab]) return top;
  return (
    top +
    ` ${methodology(tab)}<p class="sub">Each year opens the public record. Four years requires evidence for ${cycle.previous} as well. These records establish past participation only.</p>
 <div class="links tools"><input id="historySearch" type="search" aria-label="Find a community" placeholder="Search names or technologies" value="${esc(phrase)}" oninput="historySearch(this)"><select aria-label="History filter" onchange="subset=this.value;page=0;render()"><option value="">All 3+ years</option><option value="research" ${subset === 'research' ? 'selected' : ''}>Research only</option><option value="four" ${subset === 'four' ? 'selected' : ''}>4 years verified</option><option value="saved" ${subset === 'saved' ? 'selected' : ''}>My shortlist</option></select><select aria-label="Program sort" onchange="by=this.value;page=0;render()">${Object.entries(
   { rank: 'Program priority', ...factorNames, years: 'Longest history', az: 'Name A–Z' },
 )
   .map(([k, v]) => `<option value="${k}" ${by === k ? 'selected' : ''}>${v}</option>`)
   .join('')}</select><button onclick="exportHistory()">Export matches</button></div>
 ${pager(rows.length)}<div class="grid">${
   rows
     .slice(12 * page, 12 * page + 12)
     .map(historyCard)
     .join('') || '<article>No matches. Clear the search or change the filter.</article>'
 }</div>`
  );
}
