const intro = {
  Plan: 'Personal targets for 6–8 hours per week. Adjust them around exams. Official deadlines are in Programs.',
  Organizations:
    'Use the ranking to choose projects to investigate. Public activity is a proxy for competition and mentor response. No individual acceptance rates are available. Rate your own trial from 1 to 5 per factor in Edit.',
  Contributions:
    'Log an issue before coding. Keep one row through review, add the PR link and set a date to check feedback. Follow the project’s review cadence.',
  Programs:
    'Check the linked source before applying. Watchlist entries have no verified next deadline here. Check for conflicts before accepting overlapping commitments.',
  Applications:
    'Keep one row per idea. Use the organization’s current template, write in your own words and check its AI policy. Record submission in Programs too.',
  Contacts:
    'Use the project’s preferred public channel. Check the docs and earlier threads first. Keep private details out of this log.',
};
function go(t,i){ navigate(t,i); }
const tablePageSize = 24;
let fundingFilter = '';
function terms(o) {
  const name = routes[o.programId]?.[1] || o.title;
  return Object.hasOwn(funding, name)
    ? funding[name]
    : ['Unverified', 'Check official terms before budgeting.'];
}
function fundingMenu(rows) {
  return (
    '<div class="strip"><b>Funding for selected participants</b><p>Routine PRs carry no automatic payment. Check the relevant cycle and project before committing.</p><select aria-label="Funding" onchange="fundingFilter=this.value;render()"><option value="">All funding types</option>' +
    [...new Set(rows.map((o) => terms(o)[0]))]
      .map((s) => '<option ' + (s === fundingFilter ? 'selected' : '') + '>' + s + '</option>')
      .join('') +
    '</select></div>'
  );
}
function payInfo(o) {
  let [type, note, url] = terms(o);
  return (
    '<div class="strip"><b>' +
    esc(type) +
    '</b><p>' +
    esc(note) +
    (fundingEvidence[o.programId]?.verification === 'Manual check only' ? ' · Automatic check unavailable.' : '') +
    '</p>' +
    link(url || o.url, 'Funding source') +
    '</div>'
  );
}
function render() {
  const active=document.activeElement;
  const id=active?.id;
  const label=active?.getAttribute('aria-label');
  const inView=$('view').contains(active);
  renderContent();
  enhanceView();
  bindRows();
  if (inView && !active.isConnected){
    if(id) restoreFocus('#'+CSS.escape(id));
    else if(label) restoreFocus('#view [aria-label="'+CSS.escape(label)+'"]');
  }
  document.title=(routes[tab]?.[0]||tab)+' · OS Buddy';
  document.querySelectorAll('#dock button').forEach((btn,i)=>btn.classList.toggle('current',['Dashboard','Explore','', 'Contributions'][i]===tab));
  const pager=document.querySelector('#view .pager');
  if(pager && pager.querySelector('button:not(:disabled)')) $('view').append(pager.cloneNode(true));
}
function renderContent() {
  navigationSettings();
  renderNavigation();
  if (workspaceTabs.includes(tab)) return renderWorkspace();
  if (['Explore', 'GitHub', 'Calendar'].includes(tab)) {
    renderTool(tab);
    return;
  }
  if (tab === 'Dashboard') {
    $('view').replaceChildren(homeView());
    showReminders();
    return;
  }
  if (Object.hasOwn(routes, tab)) {
    $('view').innerHTML = routeView();
    return;
  }
  let rows = data[tab],
    c = data.Contributions,
    p = data.Plan,
    n = p.filter((o) => o.done).length;
  let output = `<div class="row"><h2>${tab === 'Plan' ? 'Weekly plan' : tab}</h2><button class="primary" onclick="edit(-1)">+ Add ${['milestone', 'organization', 'contribution', 'program', 'idea', 'contact'][tabs.indexOf(tab)]}</button></div><p class="sub">${intro[tab]}</p>`;
  if (tab === 'Plan') {
    let q = tabs
      .slice(2)
      .flatMap((t) => data[t].map((o, i) => ({ t, o, i })))
      .filter((x) => active(x.o) && x.o.date)
      .sort((a, b) => a.o.date.localeCompare(b.o.date));
    output += `<div class="stats">${[
      [n + ' / ' + p.length, 'Plan complete'],
      [p.reduce((s, o) => s + (Number(o.hours) || 0), 0), 'Hours logged'],
      [c.filter((o) => o.pr && active(o)).length, 'Active PRs'],
      [c.filter((o) => o.stage === 'Merged' && o.pr).length, 'Merged PRs'],
      [q.filter((x) => due(x.o)).length, 'Follow-ups & deadlines due'],
    ]
      .map(([a, b]) => '<div><b>' + a + '</b>' + b + '</div>')
      .join('')}</div><div class="strip"><h3>Upcoming deadlines and follow-ups</h3>${
      q
        .slice(0, Math.max(4, q.filter((x) => due(x.o)).length))
        .map(
          ({ t, o, i }) =>
            `<div class="row"><span>${date(o.date)} &nbsp; ${esc(o.title)} ${due(o) ? '<b class="pill warn">Check now</b>' : ''}</span><button onclick="go('${t}',${i})">${t} →</button></div>`,
        )
        .join('') || 'No dated follow-ups.'
    }</div><progress value="${n}" max="${p.length || 1}"></progress>`;
  }
  if (tab === 'Organizations') output += controls();
  if (tab === 'Applications')
    output +=
      '<div class="strip"><b>Proposal review</b><ol><li>Who experiences the problem? Link your reproduction, PRs and discussion.</li><li>Which modules change? Explain alternatives and show a small experiment.</li><li>Define a test for each deliverable, weekly milestones, exam breaks and a fallback.</li><li>Check mentor feedback, authorship rules and link permissions. Verify the portal receipt.</li></ol>' +
      link('https://google.github.io/gsocguides/student/writing-a-proposal', 'Contributor guide') +
      '</div>';
  if (tab === 'Contacts')
    output +=
      '<div class="strip"><b>Example question</b><br>I reproduced [issue] on [version] with [steps]. I traced it to [module] and tried [approach]. Would you prefer [A] or [B] given [trade-off]? Here is the failing test [link].</div>';
  if (tab === 'Contributions')
    output +=
      '<button onclick="go(\'GitHub\')">Import or update public PRs</button><p>Refresh PR checks public GitHub status and dates only. Update CI, review feedback and next actions manually.</p>' +
      '<details><summary>Before opening a PR</summary>Check contribution and AI rules, duplication, assignment, sign-off and the PR template. Describe the user impact, link the issue, include checks run and show before/after evidence. Review your own diff and remove unrelated changes.</details>';
  if (tab === 'Programs')
    output +=
      fundingMenu(rows) +
      '<p>Entries include umbrella directories, events and community routes. Your 6–8 hours cover preparation. Check project hours separately before committing.</p>' +
      '<p>' +
      link(gs, 'GSoC timeline') +
      ' &nbsp; ' +
      link('https://mentorship.lfx.linuxfoundation.org/', 'LFX portal') +
      ' &nbsp; ' +
      link('https://community.kde.org/SoK/', 'KDE ideas') +
      '</p>';
  let options = [...new Set(rows.map((o) => o.stage).filter(Boolean))];
  if(filter&&!options.includes(filter))filter='';
  if (options.length)
    output +=
      '<div style="max-width:260px"><select aria-label="Filter by status" onchange="filter=this.value;page=0;render()"><option value="">All statuses</option>' +
      options
        .map((s) => '<option ' + (s === filter ? 'selected' : '') + '>' + esc(s) + '</option>')
        .join('') +
      '</select>'+(filter?'<button onclick="filter=\'\';render()">Clear filters</button>':'')+'</div>';
  let list = rows
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => !filter || o.stage === filter)
    .filter(({ o }) => tab !== 'Programs' || !fundingFilter || terms(o)[0] === fundingFilter);
  if (tab === 'Organizations') {
    list = selectOrgs(list);
    output += pager(list.length);
    list = list.slice(page * 12, page * 12 + 12);
  } else list.sort((a, b) => (a.o.date || 'z').localeCompare(b.o.date || 'z'));
  if(tab==='Contributions' && rows.length){
    output+=workFilters(rows);
    list=list.filter(({o})=>workMatches(o));
  }
  if(tab==='Contributions' && list.length){
    output+=workViews();
    if(list.length>tablePageSize){
      const pages=Math.ceil(list.length/tablePageSize);
      page=Math.max(0,Math.min(page,pages-1));
      output+=`<div class="row pager" tabindex="-1"><strong>${list.length} entries · page ${page+1} of ${pages}</strong><div class="links"><button ${page?'':'disabled'} onclick="flipPage(-1)">Previous</button><button ${page+1<pages?'':'disabled'} onclick="flipPage(1)">Next</button></div></div>`;
      list=list.slice(page*tablePageSize,(page+1)*tablePageSize);
    }else page=0;
    if(boardMode!=='List'){
      $('view').innerHTML=output+workPanel(list);
      return;
    }
  }
  output += tab === 'Plan' ? '<div>' : '<div class="grid">';
  for (let { o, i } of list) {
    let editBtn = `<button data-edit-row="${i}">Edit</button>`;
    if (tab === 'Plan') {
      output += `<section class="task ${o.done ? 'done' : ''}"><input type="checkbox" aria-label="Complete ${esc(o.title)}" ${o.done ? 'checked' : ''} onchange="data.Plan[${i}].done=this.checked;save()"><span>${date(o.date)}${due(o) ? '<br><b class="pill warn">Due</b>' : ''}</span><div><div class="row"><strong>${esc(o.title)}</strong>${editBtn}</div>${esc(o.action)}<br><small>${esc(o.notes)} ${o.hours ? esc(o.hours) + ' h' : ''}</small></div></section>`;
      continue;
    }
    let links = Object.entries({
      guide: 'Guide',
      repo: 'Repo',
      url: 'Official details',
      issue: 'Issue',
      pr: 'PR',
      idea: 'Idea',
      draft: 'Draft',
      thread: 'Thread',
    })
      .map(([k, l]) => link(o[k], l))
      .join(' ');
    if (tab === 'Programs') {
      let id = routes[o.programId] ? o.programId : routeKeys.find((k) => routes[k][1] === o.title);
      if (id) links += `<button onclick="go('${id}')">Program tab →</button>`;
    }
    if (tab === 'Organizations') links += more(o);
    if (isRepo(o.repo) && !o.external)
      links +=
        ' ' +
        link(
          o.repo.replace(/\/$/, '') + '/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+sort%3Aupdated-desc',
          'Unassigned',
        ) +
        ' ' +
        link(
          o.repo.replace(/\/$/, '') + '/pulls?q=is%3Apr+is%3Amerged+sort%3Aupdated-desc',
          'Merged PRs',
        );
    output += `<article><div class="row"><b class="pill ${due(o) || o.stage === 'Changes requested' ? 'warn' : ''}">${esc(o.stage)}</b>${editBtn}</div>${tab==='Contributions'?stageMenu(i):''}<h3>${esc(o.title)}</h3>${tab === 'Programs' ? payInfo(o) : ''}<small>${[o.company, o.stack, o.org, o.kind, o.ci ? 'CI ' + o.ci : '', o.last ? 'Updated ' + date(o.last) : '', o.date ? (tab === 'Programs' ? 'Closes ' : 'Due ') + date(o.date) : '', o.window, o.route, o.verified].filter(Boolean).map(esc).join(' / ')}</small>${tab === 'Organizations' ? rankCard(o) + '<b>' + (score(o) ? 'Your trial ' + score(o) + ' / 20' : 'Awaiting trial scores') + '</b><small>' + esc(o.area) + (o.years ? '<br>GSoC matches / ' + esc(o.years) : '') + '</small>' : ''}<p>${esc(o.action || suggestion(o))}</p>${o.notes ? '<p class="sub">' + esc(o.notes) + '</p>' : ''}<div class="links">${links}</div>${tab === 'Organizations' ? '<div class="links"><button onclick="logWork(' + i + ',\'Contributions\')">Log work</button><button onclick="logWork(' + i + ",'Contacts')\">Log contact</button></div>" : ''}${tab === 'Contributions' && o.pr ? '<button onclick="refreshPR(' + i + ',this)">Refresh PR</button>' : ''}</article>`;
  }
  $('view').innerHTML =
    output +
    (list.length
      ? ''
      : data[tab].length ? '<article><b>No matching entries</b>Try clearing the current filters.</article>' :
      `<article class="empty">${icon(tab)}<h3>${tab==='Contributions'?'Track your first contribution':'No entries yet'}</h3><p>${esc(({Contributions:'Start with an issue or import an existing pull request.',Applications:'Save an idea to begin drafting your proposal.',Contacts:'Record a conversation and set a follow-up date.'})[tab] || 'Add an entry to get started.')}</p>
      <div class="links"><button class="primary" onclick="edit(-1)">Create entry</button>
      ${tab==='Contributions' ? '<button onclick="issueSearch(&quot;&quot;)">Find an issue</button>' : ''}</div></article>`) +
    '</div>';
}
function edit(i,context) {
  if(i>=0&&!data[tab][i])return notify('Entry no longer available.',null,true);
  const o = data[tab][i] || {},
    f = $('form');
  delete f.dataset.community;
  delete f.dataset.originalOrg;
  delete f.dataset.application;
  f.innerHTML =
    '<h2>' +
    tab +
    '</h2>' +
    Object.entries(schema[tab])
      .map(([k, v]) => {
        let a =
            ' name="' +
            k +
            '" ' +
            (k === 'title' ? 'required' : k === 'hours' ? 'min=0 max='+contract.maxGoal+' step=0.25' : '') +
            ' ',
          val = esc(k === 'date' && o.officialDate !== undefined ? (o.reminder || '') : o[k]);
        return (
          (ui.groups[tab]?.[k]?'<h3 class="form-group">'+esc(ui.groups[tab][k])+'</h3>':'') +
          '<label>' +
          (k === 'date' && o.officialDate !== undefined ? 'Personal reminder · official close ' + esc(o.officialDate || 'unconfirmed') : labels[k] ||
            (Array.isArray(v)
              ? k === 'verified'
                ? 'GSoC '+cycle.current+' status'
                : k === 'ci'
                  ? 'CI checks'
                  : 'Stage'
              : v)) +
          (Array.isArray(v)
            ? '<select ' +
              a +
              '>' +
              v
                .map((u) => '<option ' + (u === o[k] ? 'selected' : '') + '>' + u + '</option>')
                .join('') +
              '</select>'
            : ['notes', 'action'].includes(k)
              ? '<textarea rows="3" ' + a + '>' + val + '</textarea>'
              : '<input ' +
                a +
                'type="' +
                (['date', 'opened', 'last'].includes(k)
                  ? 'date'
                  : k === 'hours'
                    ? 'number'
                    : v.endsWith('URL')
                      ? 'url'
                      : 'text') +
                '" value="' +
                val +
                '">') +
          '</label>'
        );
      })
      .join('') +
    '<div id="editActions" class="row"><button type="button" onclick="requestClose()">Cancel</button>' +
    (i >= 0 ? '<button type="button" id="remove">Delete</button>' : '') +
    '<button class="primary">Save entry</button></div>';
  const original=structuredClone(o),table=tab;
  watchDraft(i,o,context);
  function current(){
    if(tab!==table)return false;
    if(i<0)return true;
    const pos=data[table].findIndex(r=>r.uid===original.uid);
    if(pos<0||!equal(data[table][pos],original)){
      alert('This entry changed or was removed. Save the draft and reopen the latest version.');
      return false;
    }
    i=pos;return true;
  }
  function finish() {
    const id=draftId,prior=drafts.get(id);
    $('editor').close();
    save().then(ok=>{if(ok&&drafts.get(id)===prior)forgetDraft(id);});
  }
  if (i >= 0)
    $('remove').onclick = () => {
      if (current()&&confirm('Delete this entry?')) {
        data[tab].splice(i, 1);
        finish();
        announce('Entry deleted',undoRow(tab,i,{...o},null));
      }
    };
  f.onsubmit = (e) => {
    e.preventDefault();
    if(!current())return;
    if(i<0&&data[tab].length>=contract.maxRows)return alert('List full. Export entries before removing older work.');
    let entry = { ...o, ...Object.fromEntries(new FormData(f)) };
    if (tab === 'Programs' && o.officialDate !== undefined) {
      entry.reminder = entry.date === o.officialDate ? '' : entry.date;
      entry.date = o.officialDate;
      delete entry.previousDeadline;
    }
    if (o.org !== entry.org) delete entry.communityId;
    if (f.dataset.community && entry.org === f.dataset.originalOrg)
      entry.communityId = f.dataset.community;
    if (f.dataset.application) entry.applicationId = f.dataset.application;
    function invalid(field,message){
      const input=f.elements[field];
      input.setCustomValidity(message);
      input.oninput=()=>input.setCustomValidity('');
      input.reportValidity();
    }
    if (!entry.title.trim()) return invalid('title','Enter a name.');
    if (tab === 'Plan') entry.done = !!entry.done;
    if (entry.stage === 'Merged' && !entry.pr) {
      f.elements.stage.onchange=()=>f.elements.pr.setCustomValidity('');
      return invalid('pr','Add a PR URL to count a merge.');
    }
    if(tab==='Applications'&&entry.stage!==o.stage){
      entry.stageDay=today();recordStage(entry,o.stage);
    }
    if(tab==='Contributions'){
      if(entry.pr!==o.pr)delete entry.mergedOn;
      if(i>=0&&(o.notes!==entry.notes||o.action!==entry.action))recordNote(entry,'Notes or next action updated');
      if(i>=0&&o.date!==entry.date)recordNote(entry,'Follow-up · '+(entry.date||'Cleared'));
      if(i>=0&&o.ci!==entry.ci)recordNote(entry,'CI · '+entry.ci);
      recordStage(entry,o.stage);
    }
    if (i < 0) data[tab].push(entry);
    else data[tab][i] = entry;
    finish();
    const milestone=entry.stage!==o.stage&&['Merged','Submitted'].includes(entry.stage);
    announce(milestone?entry.stage+' · '+entry.title:'Entry saved',undoRow(tab,i<0?data[tab].length-1:i,i<0?null:{...o},{...entry}),milestone);
  };
  $('editor').showModal();
  $('editor').scrollTop = 0;
}
function download(name, text, type) {
  let a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function downloadBackup(name, text, type) {
  download(name, text, type);
  if (!privateMode) {
    try {localStorage.setItem(key+'.backup', new Date().toISOString());} catch {}
    navigationSettings();
  }
}
function backup() {
  downloadBackup(
    'oss-' + today() + '.json',
    validateSnapshot({...data,syncBase:undefined}, data.sessions),
    'application/json',
  );
}
async function backupPassword() {
  const dlg = $('passphrase');
  dlg.returnValue = 'cancel';
  dlg.showModal();
  await new Promise((resolve) => dlg.addEventListener('close', resolve, { once: true }));
  const result = dlg.returnValue === 'ok' ? $('passkey').value : null;
  $('passkey').value = '';
  return result;
}
const bytesToText = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 16384)
    s += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(s);
};
const textToBytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function backupKey(password, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function lockedBackup() {
  const password = await backupPassword();
  if (!password) return;
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = new TextEncoder().encode(validateSnapshot({ ...data, syncBase: undefined }, data.sessions));
    const output = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      await backupKey(password, salt),
      plain,
    );
    downloadBackup(
      'oss-locked-' + today() + '.json',
      JSON.stringify({
        format: 'osb-1',
        salt: bytesToText(salt),
        iv: bytesToText(iv),
        body: bytesToText(new Uint8Array(output)),
      }),
      'application/json',
    );
  } catch {
    alert('Encrypted backup unavailable. Use a browser with Web Crypto support.');
  }
}
async function restore(el) {
  try {
    if(el.files[0].size>contract.maxBackupBytes)return alert('Backup exceeds the 12 MB import limit.');
    let d = JSON.parse(await el.files[0].text());
    if (d.format === 'osb-1') {
      const password = await backupPassword();
      if (!password) return;
      const key = await backupKey(password, textToBytes(d.salt));
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: textToBytes(d.iv) },
        key,
        textToBytes(d.body),
      );
      d = JSON.parse(new TextDecoder().decode(decrypted));
    }
    if (valid(d,true) && overLimit(d.sessions)) return alert('Backup exceeds '+contract.maxHours+' hours on one day. Correct the sessions before restoring.');
    if (!valid(d)) throw Error();
    if (d.version !== 2) enrich(d);
    if (!confirmRestore('Replace all current entries with this backup?')) return;
    delete d.syncBase;
    validateSnapshot(d);
    await replacePlanner(d);
    go('Dashboard');
  } catch {
    alert('Choose a valid planner JSON backup. Check the password and any unsaved browser edits.');
  } finally {
    el.value = '';
  }
}
function exportCSV(name, rows) {
  const cell = value => '"' + String(value ?? '')
    .replace(/^\s*[=+@-]/, "'$&")
    .replaceAll('"', '""') + '"';
  const body = rows.map(row => row.map(cell).join(',')).join('\r\n');
  download(name, '\ufeff' + body, 'text/csv;charset=utf-8');
}
function csv() {
  if (workspaceTabs.includes(tab)) return workspaceCsv();
  if (['Explore', 'GitHub', 'Calendar'].includes(tab)) return exportTool();
  if (tab === 'Dashboard' || Object.hasOwn(routes, tab)) return exportHistory();
  if (tab === 'Organizations') return exportRanking();
  let keys = Object.keys(schema[tab]);
  if (tab === 'Plan') keys.push('done');
  if (tab === 'Programs') keys.push('funding', 'paymentTerms', 'paymentSource');
  let rows = [
    keys,
    ...data[tab].map((o) =>
      keys.map((k) =>
        k === 'funding'
          ? terms(o)[0]
          : k === 'paymentTerms'
            ? terms(o)[1]
            : k === 'paymentSource'
              ? terms(o)[2] || o.url
              : k === 'score'
                ? score(o)
                : k === 'action'
                  ? o.action || suggestion(o)
                  : o[k],
      ),
    ),
  ];
  exportCSV(tab + '.csv', rows);
}
if (location.hash === '#Sync') tab = 'Sync';
initialize().then(openProjectLink);
