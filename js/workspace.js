const workspaceTabs = ['Progress', 'Activity', 'Proposals', 'Community', 'Sync'];
const localApp = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname);
const offline = 'Run python app.py and open the local server for this feature.';
const sections = {
  problem: 'Problem and users',
  solution: 'Approach and design',
  deliverables: 'Deliverables and milestones',
  tests: 'Testing and risks',
  availability: 'Availability and communication',
  experience: 'Contributions and links',
};
const checks = {
  eligible: 'Eligibility verified',
  policy: 'Read project rules and AI policy',
  setupDone: 'Ran the project locally',
  feedback: 'Requested feedback',
  proof: 'Checked timeline and proofread',
};
function renderWorkspace() {
  $('view').replaceChildren($(tab + '-panel').content.cloneNode(true));
  const setup = {
    Progress: progress,
    Activity: activityPanel,
    Proposals: proposals,
    Community: community,
    Sync: syncPanel,
  };
  setup[tab]();
}
function showReminders() {
  const lead = Number(data.lead ?? 7);
  if (!lead) return;
  const dueSoon = programEvents.filter((e) => {
    const target = new Date(e.when.length === 10 ? e.when + 'T23:59:59' : e.when);
    return (
      target >= new Date() &&
      target - Date.now() <= (lead + 1) * 86400000 &&
      Date.UTC(target.getFullYear(), target.getMonth(), target.getDate()) - Date.parse(today()) <=
        lead * 86400000
    );
  });
  if (dueSoon.length)
    $('view').insertAdjacentHTML(
      'afterbegin',
      `<aside class="strip"><b>Coming up</b>
    ${dueSoon.map((e) => `<p>${esc(routes[e.program][0])} · ${esc(e.title)} · ${esc(e.when)}</p>`).join('')}
    <button onclick="go('Calendar')">Check local times</button></aside>`,
    );
}
function shifted(iso, n) {
  return new Date(Date.parse(iso) + 86400000 * n).toISOString().slice(0, 10);
}
function stats(pairs) {
  return pairs.map(([value, label]) => `<div><b>${esc(value)}</b>${esc(label)}</div>`).join('');
}
const sessionPageSize = 25;
function progress() {
  const {sessions:entries,goal,now,monday,hours:weekly}=weekSummary();
  const logged = dailyHours(entries);
  const hours = (d) => logged.get(d) || 0;
  const prs = data.Contributions.filter((p) => p.pr);
  const days = new Map();
  function count(d) {
    if (d && d <= now) days.set(d, (days.get(d) || 0) + 1);
  }
  entries.forEach((e) => count(e.day));
  prs.forEach((e) => count(e.opened));
  let streak = 0,
    start = days.has(now) ? now : shifted(now, -1);
  while (days.has(shifted(start, -streak))) streak++;
  analytics();
  $('goal').value = goal;
  $('goalForm').onsubmit = (e) => {
    e.preventDefault();
    data.goal = Number($('goal').value);
    save();
  };
  $('totals').innerHTML = stats([
    [weekly + ' / ' + goal + ' h', 'This week'],
    [streak, 'Consecutive days'],
    [prs.filter((p) => p.stage === 'Merged').length + ' / ' + prs.length, 'PRs merged'],
  ]);
  $('heatLabel').textContent =
    date(shifted(monday, -77)) + ' – ' + date(now) + ' · Select a day to see hours and activities.';
  for (let i = -77; i <= 6; i++) {
    const d = shifted(monday, i),
      n = days.get(d) || 0,
      b = document.createElement('button');
    b.textContent = d > now ? '·' : Number(d.slice(-2));
    b.disabled = d > now;
    b.tabIndex = d === now ? 0 : -1;
    b.onkeydown = (e) => {
      const offset = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!offset) return;
      e.preventDefault();
      const next = $('heat').children[77 + i + offset];
      if (next && !next.disabled) {
        b.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      }
    };
    b.className = n > 1 ? 'many' : n ? 'some' : '';
    b.title = d + ' · ' + n + ' activities · ' + hours(d) + ' hours';
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      for (const day of $('heat').children) day.tabIndex = day === b ? 0 : -1;
      $('heatLabel').textContent = b.title;
      $('day').value = d;
    };
    $('heat').append(b);
  }
  $('day').max = $('day').value = now;
  $('logForm').onsubmit = (e) => {
    e.preventDefault();
    const day = $('day').value,
      duration = Number($('duration').value);
    if (hours(day) + duration > contract.maxHours) return alert('Daily hours cannot exceed '+contract.maxHours+'.');
    if(entries.length>=contract.maxRows)return notify('Session limit reached. Export your work before trimming the history.',null,true);
    sessionPage=0;
    data.sessions = [...entries, { day, hours: duration, work: $('work').value }];
    const reached=weekly<goal&&weekSummary().hours>=goal;
    save();
    announce(reached?'Weekly goal reached!':'Session logged',null,reached);
  };
  const size=sessionPageSize;
  sessionPage=Math.min(sessionPage,Math.max(0,Math.ceil(entries.length/size)-1));
  const end=entries.length-sessionPage*size,sessionStart=Math.max(0,end-size);
  $('sessions').innerHTML = entries.slice(sessionStart,end)
    .map(
      (e, i) =>
        `<div class="row"><span>${esc(e.day)} · ${e.hours} h · ${esc(e.work)}</span><button onclick="removeItem('sessions',${sessionStart+i})">Remove session</button></div>`,
    )
    .reverse()
    .join('');
  if(entries.length>size)$('sessions').insertAdjacentHTML('afterbegin',`<div class="links"><button ${sessionPage?'':'disabled'} onclick="sessionPage--;render()">Newer sessions</button><span>${sessionStart+1}–${end} of ${entries.length}</span><button ${sessionStart?'':'disabled'} onclick="sessionPage++;render()">Older sessions</button></div>`);
  const prefs = data.preferences || {},
    prior = new Set(data.Contributions.map((o) => (o.org || '').toLowerCase()).filter(Boolean));
  const matches = choices
    .flatMap((c, i) => {
      const hits = (prefs.skills || []).filter((s) => c.skills.includes(s));
      if (
        (prefs.program && prefs.program !== c.id) ||
        (prefs.paid && String(c.funded) !== prefs.paid) ||
        (prefs.sample && !(rankings[c.id][c.index].metrics.count >= 20)) ||
        (prefs.topic && !(c.name + ' ' + c.topic).toLowerCase().includes(prefs.topic.toLowerCase()))
      )
        return [];
      const worked =
        data.Contributions.some((o) => o.communityId === c.uid) ||
        prior.has(c.repo?.toLowerCase()) ||
        prior.has(c.name.toLowerCase());
      const reasons = [
        ...hits,
        worked ? 'Prior work' : '',
        pinned(c.id, c.index) ? 'Shortlisted' : '',
      ].filter(Boolean);
      return reasons.length ? [{ c, i, reasons }] : [];
    })
    .filter(
      ({ c, reasons }) =>
        c.confidence !== 'Limited' || reasons.includes('Prior work') || reasons.includes('Shortlisted'),
    )
    .sort(
      (a, b) =>
        Number(a.c.confidence === 'Limited') - Number(b.c.confidence === 'Limited') ||
        b.reasons.length - a.reasons.length,
    );
  $('recommended').innerHTML =
    matches
      .slice(0, 5)
      .map(
        ({ c, i, reasons }) =>
          `<article><small>${esc(routes[c.id][0])}</small><h3>${esc(c.name)}</h3><small>${esc(c.confidence)} evidence</small><p>${reasons.map(esc).join(' · ')}</p><button onclick="openMatch('${c.id}',${c.index})">View evidence</button></article>`,
      )
      .join('') || '<p>Save preferences or shortlist projects in Explore to see matches.</p>';
}
function removeItem(key, i) {
  if (confirm('Remove this record?')) {
    data[key].splice(i, 1);
    save();
  }
}
async function api(path, body) {
  const r = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-OS-Buddy': '1' },
          body: JSON.stringify(body),
        },
  );
  const result = await r.json();
  if (!r.ok)
    throw Error(typeof result.detail === 'string' ? result.detail : 'Check your input and try again.');
  return result;
}
function inspectRepo(i) {
  if(!localApp){
    const repo=choices[i].repo;
    if(/^[\w.-]+\/[\w.-]+$/.test(repo))window.open(gh+repo+'/pulls','_blank','noopener,noreferrer');
    return;
  }
  go('Activity');
  if (localApp) $('repository').value = choices[i].repo;
}
let lastSample;
function activityPanel() {
  lastSample = null;
  const form = $('sampleForm'),
    out = $('activityResult');
  if (!localApp) {
    form.hidden = true;
    out.textContent = offline;
    return;
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const target = $('repository').value.trim(),
      btn = form.querySelector('button');
    lastSample = null;
    btn.disabled = true;
    out.setAttribute('aria-busy','true');
    out.textContent = 'Checking public pull requests…';
    try {
      const a = await api('activity', { kind: 'issues', target, days: Number($('windowDays').value) });
      if (!out.isConnected) return;
      lastSample = { target, ...a };
      out.innerHTML = `<h3>${esc(target)} · ${a.total} PRs sampled</h3><div class="stats">${stats([
        [a.rate === null ? 'Unknown' : a.rate + '%', a.merged + ' merged of ' + a.closed + ' closed'],
        [
          a.hours === null ? 'Unknown' : a.hours + ' h',
          'Median first review · ' + a.reviewed + ' reviewed',
        ],
        [a.authors, 'Distinct authors'],
      ])}</div>
      <p>${a.closed < 10 ? 'Limited evidence · fewer than ten closed PRs. ' : ''}${a.truncated ? 'Sample capped. ' : ''}${a.days || 90}-day window.</p>
      <p>${a.partial ? 'Partial review data · ' : ''}Review histories for ${a.review_sample ?? a.total}/${a.total} PRs · GitHub requests remaining at check ${a.remaining ?? 'unknown'}</p>
      <p>Team-associated reviews on ${a.team ?? 0} PRs · ${a.unanswered ?? a.total - a.reviewed} without a formal review · ${a.changes ?? 0} with requested changes.</p>
      <p>GitHub first-time contributor labels on ${a.first ?? 0} PRs · ${a.first_merged ?? 0} merged of ${a.first_closed ?? 0} closed. Team association does not establish mentor status.</p>
      <small>Checked ${esc(new Date(a.checked).toLocaleString())}</small>`;
    } catch (err) {
      out.textContent = err.message;
    } finally {
      out.removeAttribute('aria-busy');
      btn.disabled = false;
    }
  };
}
let selectedApplicationId = null;
function proposals() {
  const select = $('draftSelect');
  select.innerHTML = data.Applications.map(
    (a, i) => `<option value="${i}">${esc(a.title)} · ${esc(a.org)}</option>`,
  ).join('');
  if (!data.Applications.length) {
    $('draftBody').textContent = 'Create an application to begin.';
    return;
  }
  select.onchange = () => {
    const a = data.Applications[select.value];
    selectedApplicationId = a.uid;
    const contacts = data.Contacts.map((o, i) => ({ o, i })).filter(({ o }) =>
      o.applicationId
        ? o.applicationId === a.uid
        : o.org && a.org && a.org.toLowerCase() === o.org.toLowerCase(),
    );
    $('draftBody').innerHTML = `<div class="strip"><div class="row"><h3 id="readiness"></h3>
      <button id="markdown">Download proposal</button></div>
      ${Object.entries(checks)
        .map(
          ([k, label]) =>
            `<label><input type="checkbox" id="${k}" ${a[k] === 'yes' ? 'checked' : ''}>${label}</label>`,
        )
        .join('')}
      </div><div class="grid">${Object.entries(sections)
        .map(
          ([k, label]) =>
            `<label>${label}<textarea maxlength="20000" id="${k}">${esc(a[k])}</textarea></label>`,
        )
        .join('')}</div>
      <div class="strip"><div class="row"><h3>Mentor interactions</h3><button id="contactAdd">Log interaction</button></div>
      ${contacts.map(({ o, i }) => `<p><button onclick="go('Contacts',${i})">${esc(o.title)}</button> ${esc(o.stage)} · ${esc(o.action)} · ${esc(o.date)}</p>`).join('') || 'Use the same organization name to link a contact.'}</div>`;
    function ready() {
      const keys = Object.keys({ ...sections, ...checks });
      $('readiness').textContent =
        keys.filter((k) => a[k]?.trim()).length + ' / ' + keys.length + ' preparation steps';
    }
    ready();
    for (const k of Object.keys({ ...sections, ...checks })) {
      $(k).oninput = () => {
        a[k] = Object.hasOwn(checks, k) ? ($(k).checked ? 'yes' : '') : $(k).value;
        persist();
        ready();
      };
    }
    $('markdown').onclick = () =>
      download(
        'proposal.md',
        [
          '# ' + a.title,
          a.org,
          ...Object.entries(sections).map(([k, label]) => '## ' + label + '\n\n' + (a[k] || '')),
        ].join('\n\n'),
        'text/markdown',
      );
    $('contactAdd').onclick = () => {
      go('Contacts');
      edit(-1,{source:'application/'+a.uid,defaults:{org:a.org||''},meta:{application:a.uid}});
    };
  };
  if (selectedApplicationId !== null) {
    select.selectedIndex = data.Applications.findIndex(a => a.uid === selectedApplicationId);
    if (select.selectedIndex < 0) {
      $('draftBody').textContent = 'The selected application was removed. Choose another application.';
      return;
    }
  }
  select.onchange();
}
function monitorLabel(check, rosterTime) {
  const time = Date.parse(check.checked);
  const label = check.kind === 'event' ? 'Calendar' : 'Funding';
  const date = Number.isFinite(time) ? new Date(time).toLocaleString() : 'date unknown';
  const stale = !Number.isFinite(time) || time < Date.parse(rosterTime);
  return label + ' (' + date + ') ' + check.status + (stale ? ' (stale)' : '');
}
function community() {
  const summary = $('updateSummary');
  if (localApp)
    api('updates')
      .then((report) => {
        if (!report.checked) return;
        summary.innerHTML =
          '<p>Roster checked ' +
          esc(new Date(report.checked).toLocaleString()) +
          '</p>' +
          Object.entries(report.programs)
            .map(([k, v]) => {
              const status = v.complete ? v.count + ' records' : 'Incomplete check';
              const cycle = v.current ? 'Current' : esc(report.year);
              const comparison =
                v.complete && v.review.length
                  ? '<p>Recurring names to verify · ' + v.review.map(esc).join(', ') + '</p>'
                  : '';
              const failure = v.complete
                ? ''
                : '<p>' +
                  (v.errors.map(esc).join(' · ') || 'Check .agent/updates.json') +
                  '</p>' +
                  (v.last
                    ? '<p>Previous successful check · ' + esc(new Date(v.last).toLocaleString()) + '</p>'
                    : '');
              const additional = v.complete && historyData[k] && k !== 'mainframe';
              const list = additional ? v.candidates : v.records;
              const records = list.length
                ? '<p>' +
                  (additional ? 'Additional names' : 'Records') +
                  ' · ' +
                  list
                    .map(
                      (title) =>
                        esc(title) + (v.funding?.[title] ? ' (' + esc(v.funding[title]) + ')' : ''),
                    )
                    .join(', ') +
                  '</p>'
                : '';
              return `<details class="strip"><summary>${esc(routes[k][0])} · ${cycle} · ${status}</summary>
                  <p>${esc(v.scope)}</p><small>${(v.checks||[]).map(c=>esc(monitorLabel(c,report.checked))).join(' · ')}</small>${failure}${comparison}${records}</details>`;
            })
            .join('');
      })
      .catch(() => (summary.textContent = 'Roster check unavailable.'));
  const list = data.corrections || [];
  $('alias').value = data.profile?.alias || '';
  $('handle').value = data.profile?.handle || '';
  $('profileForm').onsubmit = (e) => {
    e.preventDefault();
    data.profile = { alias: $('alias').value, handle: $('handle').value };
    save();
  };
  const n = data.Contributions.filter((o) => o.pr && o.stage === 'Merged').length;
  const badges = [
    n ? 'First merge' : '',
    n >= 5 ? 'Five merges' : '',
    data.Contributions.some((o) => o.kind === 'Review' && !active(o)) ? 'Reviewer' : '',
    list.length ? 'Data contributor' : '',
  ].filter(Boolean);
  $('badges').innerHTML =
    `<h3>${esc(data.profile?.alias || 'Local contributor')}</h3><p>Personal milestones from your tracker · ${n} merged · ${list.length} suggested corrections</p>${badges.map((b) => `<span class="pill">${b}</span>`).join(' ')}`;
  $('communityYear').value = today().slice(0, 4);
  $('correctionForm').onsubmit = (e) => {
    e.preventDefault();
    const u = new URL($('sourceLink').value);
    if (u.protocol !== 'https:' || u.username || u.password || u.search)
      return alert('Use a public HTTPS link without credentials or query parameters.');
    data.corrections = [
      ...list,
      {
        program: $('communityProgram').value,
        org: $('communityOrg').value,
        year: $('communityYear').value,
        source: u.href,
        change: $('correction').value,
      },
    ];
    save();
  };
  $('queue').innerHTML = list
    .map(
      (
        o,
        i,
      ) => `<div class="row"><div><b>${esc(o.org)} · ${esc(o.year)}</b><p>${esc(o.change)}</p>${link(o.source, 'Source')}</div>
    <div><button onclick="exportCorrection(${i})">Export correction</button> <button onclick="removeItem('corrections',${i})">Remove correction</button></div></div>`,
    )
    .join('');
}
function exportCorrection(i) {
  const { program, org, year, source, change } = data.corrections[i];
  const profile = data.profile || {};
  download(
    'os-buddy-correction.json',
    JSON.stringify(
      { program, org, year, source, change, alias: profile.alias || '', handle: profile.handle || '' },
      null,
      2,
    ),
    'application/json',
  );
}
async function syncPanel() {
  const box = $('connection');
  if (!localApp) {
    box.textContent = offline;
    return;
  }
  box.textContent = 'Checking local connection…';
  try {
    const info = await api('snapshot');
    if (!box.isConnected) return;
    box.textContent = info.connected
      ? (info.login ? 'GitHub · ' + info.login : 'Temporary profile') +
        ' · Saved revision ' +
        info.revision
      : 'No connected profile.';
    if (info.connected) box.append(info.encrypted ? ' · Encrypted records' : ' · Unencrypted records');
    function action(label, fn) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.onclick = async () => {
        const actions = box.querySelectorAll('button');
        actions.forEach((button) => (button.disabled = true));
        try {
          await fn();
        } catch (err) {
          alert(err.message);
        } finally {
          actions.forEach((button) => (button.disabled = false));
        }
      };
      box.append(' ', btn);
    }
    if (!info.connected) {
      action('Create temporary profile', async () => {
        await api('local', {});
        render();
      });
      if (info.enabled)
        action('Sign in with GitHub', async () => {
          location.assign((await api('login', {})).url);
        });
      else box.append(' GitHub sign-in is disabled until configured on the server.');
      return;
    }
    const bound = data.syncBase;
    const other = bound && bound.profile !== info.profile;
    const revision = other ? null : (bound?.revision ?? 0);
    if (other || revision !== info.revision)
      box.append(
        ' Different account or newer server data. Back up your work before loading the saved copy.',
      );
    if (!privateMode && (other || revision !== info.revision)) {
      if (info.planner) action('Download server copy', () => download('oss-server.json', JSON.stringify(info.planner), 'application/json'));
      action('Keep local edits for next save', async () => {
        if (!confirm('Link these local records to ' + (info.login || 'the temporary profile') + '? Save both backups first. The next save will replace revision ' + info.revision + '.')) return;
        data.syncBase = {profile:info.profile, revision:info.revision};
        if (!await persist(true)) throw Error('Could not save this profile link in the browser. Export your work before retrying.');
        if (box.isConnected) render();
      });
    }
    if (!other && revision === info.revision && !privateMode)
      action('Save to SQLite', async () => {
        if (
          !info.revision &&
          info.login &&
          !confirm(
            'Copy this browser’s planner to ' +
              info.login +
              '? Check the account before sharing this device.',
          )
        )
          return;
        if (info.revision && !confirm('Replace the server snapshot with your browser records?')) return;
        await writePending;
        if (storageBlocked || (await transact((store, current) => current)) !== stored)
          throw Error('Resolve browser changes before syncing.');
        if (overLimit(data.sessions)) throw Error('Correct daily session totals before syncing.');
        if (!valid(data) || new TextEncoder().encode(JSON.stringify({revision,profile:info.profile,planner:{...data,syncBase:undefined}})).length > contract.maxBytes)
          throw Error('Check record limits. Sync supports up to 3 MB. Save a backup before trimming.');
        const epoch = plannerEpoch;
        const response = await api('snapshot',syncPayload(info,{...data,syncBase:undefined}));
        if (epoch !== plannerEpoch) throw Error('Server saved. Local planner was replaced. Reopen Sync to compare.');
        data.syncBase = { profile: info.profile, revision: response.revision };
        if (!await persist()) throw Error('Server saved, but the browser could not save the revision. Reopen Sync to compare.');
        if (box.isConnected) render();
      });
    if (info.planner)
      action('Load saved snapshot', async () => {
        const latest = await api('snapshot');
        if (!box.isConnected) return;
        if (latest.profile !== info.profile || latest.revision !== info.revision)
          throw Error('The saved profile changed. Reopen Sync to load the latest copy.');
        if (!valid(latest.planner)) throw Error('Invalid planner snapshot.');
        if (!confirmRestore('Replace this browser’s records with the displayed revision?')) return;
        await replacePlanner({
          ...latest.planner,
          syncBase: { profile: info.profile, revision: info.revision },
        });
      });
    if (info.previous)
      action('Recover earlier revision', async () => {
        if (!confirmRestore('Replace local records with the previous server revision?')) return;
        const old = await api('previous', { profile: info.profile, revision: info.revision });
        if (!box.isConnected) return;
        await replacePlanner({
          ...old.planner,
          syncBase: { profile: info.profile, revision: info.revision },
        });
      });
    for(const restore of info.revisions||[]){
      if(restore===info.revision-1)continue;
      action('Preview revision '+restore,async()=>{
        const prior=await api('previous',{profile:info.profile,revision:info.revision,restore});
        if(!box.isConnected||!valid(prior.planner))return;
        if(confirmRestore(summaryOf(prior.planner)+'\nReplace local records with this version?')){
          await replacePlanner({...prior.planner,syncBase:{profile:info.profile,revision:info.revision}});
        }
      });
    }
    action('Delete server data', async () => {
      if (
        !confirm(
          'Delete this account’s OS Buddy snapshots, history and sessions? This cannot be undone.',
        )
      )
        return;
      await api('erase', { profile: info.profile, revision: info.revision });
      delete data.syncBase;
      save();
    });
    action('Disconnect', async () => {
      if (!info.login && !confirm('Temporary snapshots cannot be reopened after disconnect. Continue?'))
        return;
      await api('logout', {});
      if (!info.login) {
        delete data.syncBase;
        await persist();
      }
      if (box.isConnected) render();
    });
  } catch (err) {
    box.textContent = err.message;
  }
}
function workspaceCsv() {
  let rows;
  if (tab === 'Progress')
    rows = [['Day', 'Hours', 'Work'], ...(data.sessions || []).map((o) => [o.day, o.hours, o.work])];
  if (tab === 'Activity' && lastSample) rows = [Object.keys(lastSample), Object.values(lastSample)];
  if (tab === 'Proposals')
    rows = [
      ['Application', ...Object.values(sections), ...Object.values(checks)],
      ...data.Applications.map((a) => [
        a.title,
        ...Object.keys({ ...sections, ...checks }).map((k) => a[k]),
      ]),
    ];
  if (tab === 'Community')
    rows = [
      ['Program', 'Organization', 'Year', 'Source', 'Change'],
      ...(data.corrections || []).map((o) => [o.program, o.org, o.year, o.source, o.change]),
    ];
  if (!rows) return alert('No table here. Use Save backup for a complete copy.');
  exportCSV(tab + '.csv', rows);
}
