// The Python build supplies the searchable index and scores. User choices stay local.
let compared = [],
  shown = [],
  found = [],
  calendarRows = [],
  limit = 12;
function renderTool(name) {
  $('view').replaceChildren($(name.toLowerCase() + '-view').content.cloneNode(true));
  if (name === 'Explore') setupExplore();
  if (name === 'GitHub') setupLookup();
  if (name === 'Calendar') setupCalendar();
}

function controlsToPreferences() {
  return {
    skills: Array.from(document.querySelectorAll('.chips input:checked'), (x) => x.value),
    paid: $('paidPick').value,
    program: $('programPick').value,
    topic: $('topicPick').value.trim(),
    sample: $('samplePick').checked,
  };
}
function savePreferences() {
  rememberExplore();
  data.preferences = controlsToPreferences();
  persist();announce('Preferences saved');
  if($('sheet').open)$('sheet').close();
}
function resetExplore() {
  exploreState=null;
  lastView.delete('Explore');
  delete data.preferences;
  save();
}
function setupExplore() {
  restoreComparison();
  $('skillOptions').open = !matchMedia('(max-width:650px)').matches;
  const prefs = exploreState||data.preferences;
  if (prefs) {
    $('savedPick').checked=!!prefs.saved;
    $('sortPick').value=prefs.sort||'';
    $('programPick').value = prefs.program;
    $('paidPick').value = prefs.paid;
    $('topicPick').value = prefs.topic;
    $('samplePick').checked = !!prefs.sample;
    document
      .querySelectorAll('.chips input')
      .forEach((x) => (x.checked = prefs.skills.includes(x.value)));
  }
  document.querySelectorAll('#view input,#view select').forEach(
    (el) =>
      (el.oninput = () => {
        limit = 12;
        showChoices();
      }),
  );
  $('skillSearch').oninput=e=>document.querySelectorAll('.chips label').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.toLowerCase()));
  limit=prefs?.limit||12;
  showChoices();
}
function choose(i) {
  if (compared.includes(i)) compared = compared.filter((j) => j !== i);
  else if (compared.length < 5) compared.push(i);
  showChoices();
  if(!$('comparison').open)restoreFocus('[data-compare="'+i+'"]');
  else restoreFocus('#comparison button');
}
function markChoice(i) {
  const c = choices[i];
  togglePick(c.id, c.index, false);
  showChoices();
  restoreFocus('[data-choice="'+i+'"]');
}
function comparePanel() {
  if (!compared.length)
    return '<p>Select two to five entries to compare. Selections stay while you change filters.</p>';
  const rows = compared.map((i) => choices[i]),skills=controlsToPreferences().skills;
  const fields = [
    ['Program', (c) => routes[c.id][0]],
    [
      'Funding',
      (c) => historyData[c.id][c.index].funding?.status || terms({ title: routes[c.id][1] })[0],
    ],
    ['Selected skills', c=>skills.filter(x=>c.skills.includes(x)).join(', ')||(skills.length?'None':'Any')],
    ['Skills & topics', (c) => c.topic],
    ['Rank in program', (c) => (c.rank ? '#' + c.rank : 'Unranked')],
    ['Verified years', (c) => c.years],
    ['Reviews in 7 days', (_, m) => (m.count ? m.reviewed + ' / ' + m.count : 'Unknown')],
    ['Merges in 30 days', (_, m) => (m.count ? m.merged + ' / ' + m.count : 'Unknown')],
    ['Discussion accounts', (_, m) => m.accounts ?? 'Unknown'],
    ['Project listings', (_, m) => m.volume ?? 'Unknown'],
    ['Evidence confidence', (c) => c.confidence],
    ['Available signals', (c) => c.evidence + ' / 5'],
  ];
  return comparisonView(rows,fields);
}
function showChoices() {
  const p = controlsToPreferences(),
    saved = $('savedPick').checked;
  shown = choices
    .map((c, i) => ({ c, i, hits: p.skills.filter((skill) => c.skills.includes(skill)) }))
    .filter(
      ({ c, hits }) =>
        (!p.program || p.program === c.id) &&
        (!p.paid || String(c.funded) === p.paid) &&
        (!p.sample || rankings[c.id][c.index].metrics.count >= 20) &&
        (!saved || pinned(c.id, c.index)) &&
        (!p.skills.length || hits.length) &&
        [c.topic, c.name].join(' ').toLowerCase().includes(p.topic.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(a.c.confidence === 'Limited') - Number(b.c.confidence === 'Limited') ||
        b.hits.length - a.hits.length,
    );
  if($('sortPick').value==='name')shown.sort((a,b)=>a.c.name.localeCompare(b.c.name));
  if($('sortPick').value==='sample')shown.sort((a,b)=>(rankings[b.c.id][b.c.index].metrics.count||0)-(rankings[a.c.id][a.c.index].metrics.count||0));
  rememberExplore();
  discoveryTools();
  const selected = document.querySelectorAll('.chips input:checked').length;
  $('skillCount').textContent=selected ? '· '+selected+' selected' : '· Any skill';
  $('comparison').innerHTML = comparePanel();
  $('suggestions').innerHTML =
    `<div class="row"><h3 role="status">${shown.length} matches</h3><button onclick="exportTool()">Export matches</button></div>
  <div class="grid ${layout}">${
    shown
      .slice(0, limit)
      .map(
        ({ c, i, hits }) => `<article>
   <div class="row"><span class="pill">${routes[c.id][0]} · ${c.rank ? '#' + c.rank : 'Research only'} · ${esc(c.confidence)} evidence</span>
    <button data-choice="${i}" onclick="markChoice(${i})" aria-pressed="${!!pinned(c.id, c.index)}">${pinned(c.id, c.index) ? 'Saved ✓' : 'Save'}</button></div>
    <h3>${esc(c.name)}</h3><small>${esc(c.topic)}</small>
    ${hits.length ? '<b>Matches ' + hits.map(esc).join(', ') + '</b>' : ''}
    <small>${historyData[c.id][c.index].funding?.status || terms({ title: routes[c.id][1] })[0]} · ${c.evidence}/5 signals</small>
    <div class="links"><button data-compare="${i}" class="${compared.includes(i) ? 'primary' : ''}" onclick="choose(${i})" ${!compared.includes(i) && compared.length >= 5 ? 'disabled' : ''}>${compared.includes(i) ? 'Remove' : 'Compare'}</button>
    <button onclick="profilePanel(${i})">Profile</button><button onclick="projectPanel(${i})">Preview</button><button onclick="openMatch('${c.id}',${c.index})">Evidence</button>
    ${c.repo ? `<button onclick="issueSearch(choices[${i}].repo)">Find issues</button><button onclick="inspectRepo(${i})">${localApp?'Activity':'GitHub activity ↗'}</button>` : link(c.url, 'Project')}</div></article>`,
      )
      .join('') || '<article>No matches. Try fewer filters.</article>'
  }</div>
    ${limit < shown.length ? '<button onclick="limit+=12;showChoices()">Show more</button>' : ''}`;
}

// Only explicit searches contact the local Python API. Preview every import.
function issueSearch(repo) {
  go('GitHub');
  $('lookupKind').value = 'issues';
  changeMode();
  $('target').value = repo;
  $('target').focus();
}
function changeMode() {
  const issues = $('lookupKind').value === 'issues';
  $('issueOptions').hidden = !issues;
  $('targetLabel').textContent = issues ? 'GitHub repository' : 'GitHub username';
  $('target').placeholder = issues ? 'owner/repository' : 'username';
  $('target').value = '';
  $('lookupResults').replaceChildren();
  found = [];
}
function setupLookup() {
  found = [];
  $('lookupKind').onchange = changeMode;
  $('lookup').onsubmit = (e) => {
    e.preventDefault();
    const request = {
      kind: $('lookupKind').value,
      target: $('target').value.trim(),
      label: $('issueLabel').value,
      days: Number($('age').value),
      available: $('freeOnly').checked,
      page: 1,
    };
    lookup(request);
  };
  if (!localApp)
    $('lookupResults').textContent =
      'Live import requires python app.py. You can still open a public search on GitHub.';
}
async function lookup(request) {
  const form = $('lookup'),
    box = $('lookupResults');
  if (!localApp) {
    const q =
      request.kind === 'prs'
        ? 'is:pr author:' + request.target
        : 'is:issue is:open repo:' +
          request.target +
          (request.label === 'any' ? '' : ' label:"' + request.label + '"') +
          (request.available ? ' no:assignee -linked:pr' : '') +
          (request.days
            ? ' updated:>=' + new Date(Date.now() - request.days * 86400000).toISOString().slice(0, 10)
            : '');
    box.innerHTML =
      'Start python app.py for import. ' +
      link('https://github.com/search?type=issues&q=' + encodeURIComponent(q), 'Open search on GitHub');
    return;
  }
  found = [];
  box.setAttribute('aria-busy','true');
  box.textContent = 'Checking public GitHub activity…';
  form.querySelectorAll('button,input,select').forEach((el) => (el.disabled = true));
  try {
    const r = await fetch('api/github', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(16000),
      credentials: 'omit',
    });
    if (!box.isConnected) return;
    if (!r.headers.get('content-type')?.includes('application/json')) throw Error();
    const payload = await r.json();
    if (!box.isConnected) return;
    if (!r.ok) {
      box.textContent =
        typeof payload.detail === 'string'
          ? payload.detail
          : 'Enter a valid username or owner/repository.';
      return;
    }
    found = payload.items;
    renderResults(request, payload);
  } catch {
    box.textContent =
      'Live search unavailable. Run python app.py and open the local server, then try again.';
  } finally {
    box.removeAttribute('aria-busy');
    form.querySelectorAll('button,input,select').forEach((el) => (el.disabled = false));
  }
}
function sameEntry(item) {
  const field = item.pr ? 'pr' : 'issue';
  const canonical = (s) =>
    String(s || '')
      .split(/[?#]/)[0]
      .replace(/\/$/, '')
      .toLowerCase();
  return data.Contributions.find((old) => canonical(old[field]) === canonical(item[field]));
}
function importResults(items) {
  for (const item of items) {
    const existing = sameEntry(item);
    if (existing) {
      if (item.pr && (!existing.last || item.last >= existing.last)) {
        if (existing.stage === 'Merged' && item.stage !== 'Merged') continue;
        existing.opened = item.opened;
        existing.last = item.last;
        if (existing.stage !== 'Changes requested' || item.stage !== 'In review')
          {const old=existing.stage;existing.stage = item.stage;recordStage(existing,old);}
      }
      continue;
    }
    const { comments, labels, assigned, ...record } = item;
    recordStage(record);
    data.Contributions.push({ ...record, kind: 'Other', ci: 'Unchecked' });
  }
  persist();
  go('Contributions');
}
function renderResults(req, result) {
  const box = $('lookupResults'),
    prs = req.kind === 'prs';
  const merged = found.filter((o) => o.stage === 'Merged').length;
  const closed = found.filter((o) => o.stage === 'Closed').length;
  box.innerHTML = `<div class="row"><h3>${result.total} public results · page ${req.page}</h3>
  <div class="links"><button id="prevPage" ${req.page === 1 ? 'disabled' : ''}>Previous</button><button id="nextPage" ${req.page * 20 >= Math.min(1000, result.total) ? 'disabled' : ''}>Next</button></div></div>
  ${result.partial ? '<p>GitHub returned a partial result. Try a narrower query.</p>' : ''}
  ${prs && found.length ? `<div class="row"><p>This page · ${merged} merged / ${found.length - merged - closed} open / ${closed} closed</p><button class="primary" id="allPRs">Import or update ${found.length} PRs</button></div>` : ''}
  <div class="grid">${
    found
      .map(
        (o, i) => `<article><b>${esc(o.org)}</b><h3>${esc(o.title)}</h3>
    <small>${prs ? esc(o.stage) : o.assigned ? 'Assigned' : 'Unassigned'} · Updated ${date(o.last)} · ${o.comments} comments</small>
    <small>${(o.labels || []).map(esc).join(' · ')}</small>
    <div class="links">${link(o.pr || o.issue, 'Open on GitHub')}<button onclick="importResults([found[${i}]])">${sameEntry(o) ? (prs ? 'Update tracked PR' : 'In tracker') : prs ? 'Import PR' : 'Track issue'}</button></div></article>`,
      )
      .join('') || '<article>No results for this search.</article>'
  }</div>`;
  $('prevPage').onclick = () => lookup({ ...req, page: req.page - 1 });
  $('nextPage').onclick = () => lookup({ ...req, page: req.page + 1 });
  if ($('allPRs')) $('allPRs').onclick = () => importResults(found);
}

// Keep exact UTC instants and day-only deadlines distinct, including in the ICS file.
function setupCalendar() {
  $('lead').value = data.lead || '7';
  $('lead').onchange = () => {
    data.lead = $('lead').value;
    persist();
  };
  $('zone').textContent =
    'Times use ' +
    Intl.DateTimeFormat().resolvedOptions().timeZone +
    '. Day-only entries have no confirmed cutoff time.';
  $('personal').onchange = showCalendar;
  $('past').onchange = showCalendar;
  showCalendar();
}
function showCalendar() {
  const items = programEvents.map((e) => ({
    ...e,
    label: routes[e.program][0],
    url: e.source || programs.find((p) => p.title === routes[e.program][1])?.url || '',
  }));
  if ($('personal').checked) {
    for (const t of ['Plan', 'Programs', 'Applications', 'Contributions', 'Contacts']) {
      data[t].forEach((o, i) => {
        if (t === 'Programs' && active(o) && /^\d{4}-\d\d-\d\d$/.test(o.reminder) && Number.isFinite(Date.parse(o.reminder)))
          items.push({label:t,title:o.title + ' reminder',when:o.reminder,position:i,uid:o.uid + '-reminder'});
        if (!active(o) || !/^\d{4}-\d\d-\d\d$/.test(o.date) || isNaN(Date.parse(o.date))) return;
        if (
          t === 'Programs' &&
          programEvents.some((e) => e.program === o.programId && (e.when.startsWith(o.date)||e.when===o.closing))
        )
          return;
        items.push({ label: t, title: o.title, when: o.date, position: i, uid: o.uid });
      });
    }
  }
  calendarRows = items
    .map((o) => {
      const timed = o.when.includes('T');
      const time = new Date(timed ? o.when : o.when + 'T00:00:00');
      const key = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
      const days = (key(time) - key(new Date())) / 86400000;
      return { ...o, time, timed, days, past: timed ? time.getTime() < Date.now() : days < 0 };
    })
    .filter((o) => $('past').checked || !o.past)
    .sort((a, b) => a.time - b.time);
  $('calendarRows').innerHTML =
    calendarRows
      .map(
        (o) => `<div class="row event"><div><small>${esc(o.label)} ${o.source ? '· '+esc(o.status)+' · checked '+esc(o.checked)+' · '+esc(o.timezone)+(o.previous ? ' · previously '+esc(o.previous) : '') : ''}</small><h3>${esc(o.title)}</h3>
   ${esc(o.timed ? o.time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : o.time.toLocaleDateString(undefined, { dateStyle: 'long' }))}</div>
   <div class="links"><span class="pill ${!o.past && o.days <= 7 ? 'warn' : ''}">${o.past ? 'Past' : o.days === 0 ? 'Today' : o.days === 1 ? 'Tomorrow' : o.days + ' days'}</span>
   ${o.url ? link(o.url, 'Verify') : `<button onclick="go('${o.label}',${o.position})">Edit</button>`}</div></div>`,
      )
      .join('') || '<p>No upcoming dates in this view.</p>';
}
function exportCalendar() {
  if (!calendarRows.length) return alert('There are no dates to export.');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OS Buddy//Planner//EN'];
  const escapeICS = (s) =>
    s
      .replaceAll('\\', '\\\\')
      .replace(/[\r\n]+/g, '\\n')
      .replace(/[,;]/g, '\\$&');
  for (const row of calendarRows) {
    const id = row.program
      ? row.program + '-' + row.title.replaceAll(' ', '-')
      : row.label + '-' + encodeURIComponent(row.uid);
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + escapeICS(id) + (row.program ? '-' + row.when.slice(0, 4) : '') + '@os-buddy.local',
      'DTSTAMP:' + stamp,
      (row.timed ? 'DTSTART:' : 'DTSTART;VALUE=DATE:') + row.when.replace(/[-:]/g, ''),
      'SUMMARY:' + escapeICS(row.label + ' - ' + row.title),
      'TRANSP:TRANSPARENT',
    );
    if (row.url) lines.push('URL:' + row.url);
    if ($('lead').value !== '0' && !row.past)
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:OS Buddy reminder',
        'TRIGGER:-P' + $('lead').value + 'D',
        'END:VALARM',
      );
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const encoder = new TextEncoder();
  const folded = lines.map((line) => {
    let size = 0,
      out = '';
    for (const ch of line) {
      const len = encoder.encode(ch).length;
      if (size + len > 75) {
        out += '\r\n ';
        size = 1;
      }
      out += ch;
      size += len;
    }
    return out;
  });
  download('os-buddy.ics', folded.join('\r\n') + '\r\n', 'text/calendar;charset=utf-8');
}
function exportTool() {
  let rows;
  if (tab === 'Explore')
    rows = [
      ['Program', 'Community', 'Matches', 'Ranking', 'Signals', 'URL'],
      ...shown.map(({ c, hits }) => [
        routes[c.id][0],
        c.name,
        hits.join(', '),
        c.rank,
        c.evidence,
        c.url,
      ]),
    ];
  if (tab === 'GitHub')
    rows = [
      ['Project', 'Title', 'Status', 'Last activity', 'URL'],
      ...found.map((o) => [o.org, o.title, o.stage, o.last, o.pr || o.issue]),
    ];
  if (tab === 'Calendar')
    rows = [
      ['Type', 'Event', 'Date or UTC time', 'Source'],
      ...calendarRows.map((o) => [o.label, o.title, o.when, o.url]),
    ];
  if (rows.length === 1) return alert('No matching rows to export.');
  download(
    tab + '.csv',
    '\ufeff' +
      rows
        .map((row) =>
          row
            .map(
              (value) =>
                '"' +
                String(value ?? '')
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

function rememberExplore(){
  exploreState={...controlsToPreferences(),saved:$('savedPick').checked,sort:$('sortPick').value,limit};
}
function rememberProject(id,index){
  const i=choices.findIndex(c=>c.id===id&&c.index===index);
  if(i>=0)recent=[i,...recent.filter(j=>j!==i)].slice(0,3);
}
function sampleBars(c){
  const m=rankings[c.id][c.index].metrics;
  return m.count?bar('Reviewed · 7d',m.reviewed,m.count,' / '+m.count)+bar('Merged · 30d',m.merged,m.count,' / '+m.count):'<p>No PR sample available</p>';
}
function projectPanel(i){
  const c=choices[i];
  rememberProject(c.id,c.index);
  panel(c.name,`<b class="pill">${routes[c.id][0]} · ${c.rank?'#'+c.rank:'Research only'}</b>
    <p>${esc(c.topic)}</p><h3>Funding</h3><p>${esc(historyData[c.id][c.index].funding?.status||terms({title:routes[c.id][1]})[0])}</p>
    <h3>${esc(c.confidence)} evidence · ${c.evidence}/5 signals</h3>
    ${sampleBars(c)}<p>Historical PR samples describe repository activity. Selection odds are unknown.</p>
    <div class="links"><button class="primary" onclick="openMatch('${c.id}',${c.index})">Full evidence</button>${link(c.url,'Project link')}</div>`,'preview');
}
function toggleLayout(){
  layout=layout==='grid'?'compact':'grid';
  showChoices();
}
function mobileFilters(){
  const block=$('filterBlock'),home=$('filterHome');
  panel('Filters','<button id="applyFilters" onclick="$(\'sheet\').close()">Show results</button>','filters-sheet');
  $('sheetBody').prepend(block);
  $('sheet').addEventListener('close',()=>home.append(block),{once:true});
  $('programPick').focus();
  $('skillOptions').open=true;
}
function clearCompare(){
  $('comparison').close();compared=[];showChoices();
}
function discoveryTools(){
  $('density').textContent=layout==='grid'?'Compact list':'Cards';
  const applied=$('applied');
  applied.replaceChildren();
  const filters=[$('topicPick'),$('programPick'),$('paidPick'),$('savedPick'),$('samplePick'),...document.querySelectorAll('.chips input')];
  for(const el of filters){
    const check=el.type==='checkbox';
    if(!(check?el.checked:el.value))continue;
    const b=document.createElement('button');
    b.textContent=(check?el.parentElement.textContent.trim():el.selectedOptions?.[0].textContent||el.value)+' ×';
    b.onclick=()=>{if(check)el.checked=false;else el.value='';limit=12;showChoices();(applied.firstChild||$('topicPick')).focus();};
    applied.append(b);
  }
  if($('applyFilters'))$('applyFilters').textContent='Show '+shown.length+' results';
  if(compared.length<2)$('comparison').close();
  if(data.keepComparison)storeComparison();
  $('tray').innerHTML=compared.length?`<div class="compare-bar"><strong>${compared.length} / 5</strong>
    <button class="primary" onclick="$('comparison').showModal()" ${compared.length<2?'disabled':''}>View comparison</button>
    <button onclick="clearCompare()">Clear</button></div>`:'';
}
