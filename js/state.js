const $ = (id) => document.getElementById(id),
  gh = 'https://github.com/',
  gs = 'https://developers.google.com/open-source/gsoc/timeline',
  rating = ['', '1', '2', '3', '4', '5'];
const {
  ui, cycle, contract, legacy, coverage,
  choices,
  programEvents,
  catalog,
  plan,
  programs,
  schema,
  routes,
  funding,
  fundingEvidence,
  rankings,
  snapshot,
  historyData,
  weights,
  factorNames,
} = JSON.parse($('planner-data').textContent);

// Accept the old single-file planner format without replacing personal entries.
function enrich(d) {
  for (const [tab, entries] of Object.entries({
    Plan: plan,
    Programs: programs,
    Organizations: catalog,
  })) {
    const existing = new Set(d[tab].map((row) => row.title));
    for (const row of entries) {
      if (!existing.has(row.title)) d[tab].push({ ...row });
    }
  }
  d.version = 2;
}
const key = 'os_buddy.local.v1',
  tabs = Object.keys(schema),
  labels = {
    kind: 'Contribution type',
    fit: 'Interest and skills',
    setup: 'Local setup',
    scope: 'Clear issue scope',
    review: 'Helpful review activity',
  },
  scores = Object.keys(labels);
let data = {
    Plan: structuredClone(plan),
    Organizations: structuredClone(catalog),
    version: 2,
    Contributions: [],
    Programs: structuredClone(programs),
    Applications: [],
    Contacts: [],
  },
  tab = 'Dashboard',
  filter = '';
function dailyHours(sessions = []) {
  const totals = new Map();
  for (const row of sessions) totals.set(row.day, (totals.get(row.day) || 0) + row.hours);
  return totals;
}
function overLimit(sessions, previous = []) {
  const old = dailyHours(previous);
  for (const [day, hours] of dailyHours(sessions)) {
    if (hours > Math.max(contract.maxHours, old.get(day) || 0)) return true;
  }
  return false;
}
function valid(d, allowExisting = false) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const strings = (o, keys) => o && keys.every((k) => typeof o[k] === 'string');
  if (d.syncBase && (!strings(d.syncBase, ['profile']) || !Number.isSafeInteger(d.syncBase.revision)))
    return false;
  if (d.lead !== undefined && !contract.lead.includes(d.lead)) return false;
  if (d.goal !== undefined && !(Number.isInteger(d.goal) && d.goal > 0 && d.goal <= contract.maxGoal)) return false;
  if (
    d.sessions !== undefined &&
    (!Array.isArray(d.sessions) ||
      !d.sessions.every(
        (o) =>
          strings(o, ['work', 'day']) &&
          /^\d{4}-\d\d-\d\d$/.test(o.day) &&
          Number.isFinite(o.hours) &&
          o.hours > 0 &&
          o.hours <= contract.maxHours,
      ))
  )
    return false;
  if (!allowExisting && overLimit(d.sessions)) return false;
  if (d.profile !== undefined && !strings(d.profile, ['alias', 'handle'])) return false;
  if (
    d.corrections !== undefined &&
    (!Array.isArray(d.corrections) ||
      !d.corrections.every(
        (o) =>
          strings(o, ['program', 'org', 'year', 'source', 'change']) && /^https:\/\//.test(o.source),
      ))
  )
    return false;
  if (
    d.preferences !== undefined &&
    (!d.preferences ||
      typeof d.preferences !== 'object' ||
      !Array.isArray(d.preferences.skills) ||
      !d.preferences.skills.every((v) => typeof v === 'string') ||
      !['program', 'paid', 'topic'].every((k) => typeof d.preferences[k] === 'string'))
  )
    return false;
  if(d.setup!==undefined&&(!d.setup||!strings(d.setup,['level','objective'])||!Number.isInteger(d.setup.wait)||d.setup.wait<1||d.setup.wait>contract.maxWait||typeof d.setup.celebrate!=='boolean'||!Array.isArray(d.setup.hidden)||!d.setup.hidden.every(x=>typeof x==='string')))return false;
  if(d.keepComparison!==undefined&&typeof d.keepComparison!=='boolean')return false;
  if(d.compareIds!==undefined&&(!Array.isArray(d.compareIds)||d.compareIds.length>contract.maxComparisons||!d.compareIds.every(x=>typeof x==='string')))return false;
  if(d.workView!==undefined&&(!d.workView||typeof d.workView!=='object'||Array.isArray(d.workView)||!Object.entries(d.workView).every(([k,v])=>k==='attention'?typeof v==='boolean':['Community','Repository','Program','filter','boardMode'].includes(k)&&typeof v==='string')))return false;
  if (d.picks !== undefined && (!Array.isArray(d.picks) || !d.picks.every((p) => typeof p === 'string')))
    return false;
  if (['simple','dark','guided','still','collapsed'].some(k=>d[k] !== undefined && typeof d[k] !== 'boolean')) return false;
  if (d.version !== undefined && ![1,contract.version].includes(d.version)) return false;
  if (d.preferences?.sample !== undefined && typeof d.preferences.sample !== 'boolean') return false;
  for (const name of collections) {
    const rows = d[name] ?? [];
    if (!Array.isArray(rows) || rows.length > contract.maxRows) return false;
    const ids = new Set();
    for (const row of rows) {
      if (!row || typeof row !== 'object') return false;
      if (row.uid !== undefined) {
        if (typeof row.uid !== 'string' || !row.uid || row.uid.length > contract.maxId || ids.has(row.uid)) return false;
        ids.add(row.uid);
      }
      if (name === 'sessions' && (!Number.isFinite(Date.parse(row.day)) ||
          new Date(row.day).toISOString().slice(0,10) !== row.day || row.day.startsWith('0000'))) return false;
    }
  }
  return contract.tables.every(
    (t) =>
      Array.isArray(d[t]) &&
      d[t].every(
        (o) =>
          o &&
          typeof o.title === 'string' &&
          Object.entries(o).every(
            ([field, v]) =>
              !['__proto__', 'prototype', 'constructor'].includes(field) &&
              (typeof v === 'string' || (field === 'done' && typeof v === 'boolean')),
          ),
      ),
  );
}
// Stable IDs survive renames, sorting and exports. Migrate older browser records lazily.
const newId = () => crypto.randomUUID();
const collections = [...tabs, 'sessions', 'corrections'];
function identify(d, legacy = false) {
  for (const name of collections) {
    let suffix = 0;
    const reserved = new Set((d[name] || []).map(row => row.uid));
    const seen = new Set();
    for (const [i, row] of (d[name] || []).entries()) {
      if (typeof row.uid !== 'string' || !row.uid || row.uid.length > contract.maxId || seen.has(row.uid)) {
        suffix = Math.max(i, suffix);
        do {
          row.uid = legacy ? name + '-' + suffix++ : newId();
        } while (reserved.has(row.uid));
        reserved.add(row.uid);
      }
      seen.add(row.uid);
      if (name === 'Programs' && !row.programId)
        row.programId = Object.keys(routes).find((k) => routes[k][1] === row.title) || 'custom';
      if (row.org && !row.communityId) {
        const c = choices.find((c) => row.org === c.name + ' / ' + routes[c.id][0]);
        if (c) row.communityId = c.uid;
      }
    }
  }
  return d;
}
const privateMode = new URLSearchParams(location.search).get('private') === '1';
const previousKey = key + '.previous';
let plannerEpoch = 0;
let stored = null,
  base,
  storageBlocked = false,
  writePending = Promise.resolve(),
  generation = 0,
  db;
const channel =
  typeof BroadcastChannel === 'function' && !privateMode ? new BroadcastChannel(key) : null;
function prepare(d, allowExisting = false) {
  if (!valid(d, allowExisting)) throw Error('Invalid planner');
  if (d.version !== 2) enrich(d);
  identify(d, true);
  if (d.picks) d.picks = [...new Set(d.picks.map(key => {
    const m = /^([a-z]+)-(\d+)$/.exec(key);
    const name = m && legacy.picks[m[1]]?.[Number(m[2])];
    return name ? m[1] + '/' + name : key;
  }))];
  for (const row of d.Programs) {
    const official = programs.find(p => p.programId === row.programId);
    if (!official) continue;
    const previous = row.officialDate ?? legacy.dates[row.programId];
    const current = official.date || '';
    if (previous && previous !== current) row.previousDeadline = previous;
    if (row.date && row.date !== previous && row.date !== current) row.reminder = row.date;
    row.closing = official.closing || '';
    row.date = current;
    row.officialDate = current;
    row.window = official.window || '';
    row.url = official.url;
  }
  return d;
}
function transact(fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('planner', 'readwrite');
    const store = tx.objectStore('planner');
    const request = store.get(key);
    let result, reason;
    request.onsuccess = () => {
      try {
        result = fn(store, request.result ?? null);
      } catch (e) {
        reason = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(reason || tx.error || Error('Transaction aborted'));
  });
}
async function initialize() {
  for(const p of programs)if(p.closing)p.date=localDay(p.closing);
  data = prepare(data);
  try {
    if (!privateMode) {
      db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(key, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('planner');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      stored = await transact((store, current) => {
        if (current) return current;
        const legacy = localStorage.getItem(key);
        if (legacy) {
          const migrated = JSON.stringify(prepare(JSON.parse(legacy), true));
          store.put(migrated, key);
          return migrated;
        }
        return null;
      });
      if (stored) {
        const candidate=prepare(JSON.parse(stored), true);
        validateSnapshot(candidate, candidate.sessions);
        if (overLimit(candidate.sessions)) notify('Some days exceed the daily limit. Export a copy and correct the sessions before syncing.', null, true);
        data=candidate;
      }
      $('status').textContent = 'Local planner';
    } else $('status').textContent = 'Private mode • export before leaving';
  } catch {
    storageBlocked = true;
    $('status').dataset.warning='true';
    $('status').textContent = stored?'Invalid snapshot · open recovery':'Storage unavailable • use a backup';
    startupFailure=true;
  }
  base = structuredClone(data);
  accepted=JSON.stringify(data);
  render();
  if(startupFailure)recoveryCenter();
}
function equal(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function reconcile(before, local, remote) {
  function resolve(old, a, b) {
    if (equal(a, b)) return a;
    if (equal(old, a)) return b;
    if (equal(old, b)) return a;
    throw Error('Conflicting edits');
  }
  if (!equal(before.syncBase, remote.syncBase)) throw Error('Changed profile');
  const result = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(local), ...Object.keys(remote)])) {
    if (['__proto__', 'prototype', 'constructor'].includes(k)) continue;
    if (!collections.includes(k)) {
      const v = resolve(before[k], local[k], remote[k]);
      if (v !== undefined) result[k] = v;
      continue;
    }
    const index = (x) => new Map((x[k] || []).map((r) => [r.uid, r]));
    const old = index(before),
      a = index(local),
      b = index(remote);
    const rows = [...new Set([...a.keys(), ...b.keys()])]
      .map((id) => resolve(old.get(id), a.get(id), b.get(id)))
      .filter(Boolean);
    if (rows.length || local[k] || remote[k]) result[k] = rows;
  }
  return result;
}
// A later snapshot includes changes from skipped writes. Resolve those callers together.
const pendingSaves=[];
let lastSave = Promise.resolve(false);
function persist(replace = false) {
  lastSave = enqueueSave(replace);
  return lastSave;
}
function enqueueSave(replace) {
  identify(data);
  try{ accepted=validateSnapshot(data, base.sessions); }
  catch(err){
    data=JSON.parse(accepted);
    notify(err.message,null,true);
    return Promise.resolve(false);
  }
  if (privateMode) {
    $('status').textContent = 'Private mode • export before leaving';
    return Promise.resolve(true);
  }
  if(storageBlocked)return Promise.resolve(false);
  $('status').textContent = 'Saving in this browser…';
  const ticket=++generation;
  const completion=new Promise(resolve=>pendingSaves.push({ticket,resolve}));
  writePending=writePending.then(async()=>{
    if(storageBlocked)return false;
    if(ticket!==generation)return false;
    let merged=false;
    const result=await transact((store,latest)=>{
      if(ticket!==generation)return;
      let candidate=data;
      if(latest!==stored){
        if(!latest||replace)throw Error('Other tab changed this planner');
        candidate=reconcile(base,data,prepare(JSON.parse(latest), true));
        merged=true;
      }
      const encoded=validateSnapshot(candidate,base.sessions);
      writeVersion(store,latest,encoded,base,candidate);
      if(merged){
        data=candidate;accepted=encoded;
        refreshRecords();
      }
      return encoded;
    });
    if(result){acknowledge(result);return true;}
    return false;
  }).catch(err=>{blockStorage(err);return false;});
  writePending=writePending.then(ok=>{
    if(ok||storageBlocked||ticket===generation){
      while(pendingSaves.length && pendingSaves[0].ticket<=ticket)
        pendingSaves.shift().resolve(ok);
    }
    return ok;
  });
  return completion;
}
if (channel)
  channel.onmessage = () => {
    if (!storageBlocked) $('status').textContent = 'Another tab changed the planner • reload to view';
  };
window.addEventListener('beforeunload', (e) => {
  if (!equal(data, base)) {
    e.preventDefault();
    e.returnValue = true;
  }
});
function save() {
  const request=persist();
  render();
  return request;
}
async function replacePlanner(d) {
  const candidate=prepare(structuredClone(d));
  const encoded=validateSnapshot(candidate);
  await writePending;
  if(!privateMode){
    if(!db)throw Error('Browser storage unavailable. Keep your backup.');
    const expected=JSON.stringify(data);
    await transact((store,latest)=>{
      if(latest!==stored||JSON.stringify(data)!==expected)throw Error('Planner changed. Export and retry.');
      writeVersion(store,latest,encoded,base,candidate);
    });
    acknowledge(encoded);
  }
  plannerEpoch++;
  resetContext();
  data=candidate;
  accepted=encoded;
  base=structuredClone(candidate);
  startupFailure=storageBlocked=false;
  if($('sheet').open)$('sheet').close();
  render();
}
function confirmRestore(message) {
  const warning = drafts.size ? '\nThis will also discard unfinished drafts. Backups do not include them.' : '';
  return confirm(message + warning);
}
async function clearPlanner() {
  if (privateMode) return location.reload();
  if (!confirmRestore('Erase the planner and previous save from this browser? Save a backup first.')) return;
  await writePending;
  try {
    await transact((store, latest) => {
      if (latest !== stored) throw Error('Another tab changed the planner. Reload first.');
      localStorage.removeItem(key);
      localStorage.removeItem(previousKey);
      localStorage.removeItem(key+'.backup');
      store.clear();
    });
    drafts.clear();syncDrafts();
    channel?.postMessage('cleared');
    storageBlocked = false;
    base = structuredClone(data);
    location.reload();
  } catch (err) {
    alert(err.message);
  }
}
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const link = (u, l) =>
  /^https?:\/\//i.test(u)
    ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(u) + '">' + l + ' ↗</a>'
    : '';
const date = (x) =>
  x && /^\d{4}-\d\d-\d\d$/.test(x)
    ? new Date(x + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: '2-digit',
      })
    : '';
const today = () => {
  let d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const active = (o) =>
  ![
    'Merged',
    'Closed',
    'Completed',
    'Resolved',
    'Submitted',
    'Selected',
    'Skipped',
    'Declined',
  ].includes(o.stage) && !o.done;
const due = (o) => active(o) && o.date && (timed(o)?Date.parse(o.closing)<=Date.now():o.date<=today());
const score = (o) =>
  scores.every((k) => rating.includes(o[k]) && o[k])
    ? scores.reduce((s, k) => s + Number(o[k]), 0)
    : null;
