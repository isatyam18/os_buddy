// Local persistence boundary. One IndexedDB transaction rotates prior valid versions.
const historyKey=key+'.history';
let accepted='',startupFailure=false,sessionPage=0;
const byteSize=value=>new TextEncoder().encode(value).length;
function validateSnapshot(snapshot, previousSessions = []){
  if(!valid(snapshot, true))throw Error('Change rejected. Check required fields and the '+contract.maxRows+' row limit per list.');
  if(overLimit(snapshot.sessions, previousSessions))throw Error('Daily hours cannot exceed '+contract.maxHours+'. Check your sessions.');
  const encoded=JSON.stringify(snapshot);
  if(byteSize(encoded)>contract.maxLocalBytes)throw Error('Local size limit reached. Export your records and trim the planner.');
  return encoded;
}
function localDay(when){
  if(!when.includes('T'))return when;
  const instant=new Date(when);
  return new Date(+instant-instant.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function timed(o){return o.programId&&o.closing?.includes('T')&&Number.isFinite(Date.parse(o.closing));}
function writeVersion(store,latest,encoded,before,next){
  if(latest===encoded)return;
  if(before.syncBase?.profile!==next.syncBase?.profile){
    store.delete(previousKey);store.delete(historyKey);
  }else if(latest&&!startupFailure){
    const previous=store.get(historyKey);
    previous.onsuccess=()=>{
      const versions=Array.isArray(previous.result)?previous.result:[];
      store.put([{at:Date.now(),body:latest},...versions].slice(0,contract.historyLimit),historyKey);
    };
    store.put(latest,previousKey);
  }
  store.put(encoded,key);
}
const storageWarningPercent = 80;
function acknowledge(encoded){
  stored=encoded;base=JSON.parse(encoded);
  channel?.postMessage('saved');
  delete $('status').dataset.warning;
  const percent=Math.ceil(byteSize(encoded)*100/contract.maxLocalBytes);
  $('status').textContent=percent>=storageWarningPercent?'Local planner '+percent+'% full':'Saved in this browser';
}
function blockStorage(err){
  storageBlocked=true;
  const reason=err?.message?.startsWith('Daily hours')?err.message:err?.name==='QuotaExceededError'?'Storage quota reached':
    /conflict|changed/i.test(err?.message)?'Concurrent edits detected':'Browser save failed';
  $('status').dataset.warning='true';
  $('status').textContent=reason+' · export this tab';
  notify(reason+'. Export this tab before reloading. Open Storage & recovery for options.',null,true);
}
function refreshRecords(){
  // Modal editors bind to IDs and verify their original value on submission.
  if($('sheet').open)$('sheet').close();
  render();
  notify('Updated with changes from another tab.');
}
function summaryOf(d){
  return collections.map(k=>k+' '+(d[k]?.length||0)).join(' · ');
}
async function recoveryCenter(){
  $('storage').open=false;
  const percent=Math.ceil(byteSize(JSON.stringify(data))*100/contract.maxLocalBytes);
  panel('Storage & recovery',`<p role="status">${esc($('status').textContent)}</p>
    ${startupFailure?'<p>The stored planner could not be opened. The default records are temporary. Export the stored copy before replacing anything.</p>':''}
    <p>Current workspace · ${percent}% of the planner size limit. Each list allows ${contract.maxRows} records.</p>
    <small>${esc(summaryOf(data))}</small>
    <div class="links"><button onclick="backup()">Export current workspace</button>
    <button onclick="manageDrafts()">Entry drafts (${drafts.size})</button></div>
    <small>Exports contain personal data. Keep them private. Restoring replaces this workspace and clears unfinished forms.</small>
    <div id="versions"></div>`);
  const box=$('versions');
  if(privateMode||!db){box.textContent='Browser history unavailable in this session.';return;}
  try{
    const reads=await transact((store,current)=>({current,previous:store.get(previousKey),versions:store.get(historyKey)}));
    if(!box.isConnected)return;
    if(reads.current){
      const raw=document.createElement('button');raw.textContent='Export stored copy as-is';
      raw.onclick=()=>download('oss-recovery.json',reads.current,'application/json');box.append(raw);
    }
    if(storageBlocked&&!startupFailure){
      const retry=document.createElement('button');retry.textContent='Retry browser save';
      retry.onclick=async()=>{storageBlocked=false;if(await persist())$('sheet').close();else recoveryCenter();};box.append(retry);
    }
    const versions=reads.versions.result||[];
    if(!versions.length&&reads.previous.result)versions.push({body:reads.previous.result});
    for(const version of versions){
      try{
        const snap=prepare(JSON.parse(version.body));validateSnapshot(snap);
        const details=document.createElement('details'),restore=document.createElement('button');
        details.innerHTML=`<summary>${version.at?new Date(version.at).toLocaleString():'Previous browser save'}</summary><p>${esc(summaryOf(snap))}</p>`;
        restore.textContent='Restore this version';
        restore.onclick=async()=>{
          if(!confirmRestore('Replace current records? Export first.'))return;
          try{await replacePlanner(snap);}catch{notify('Recovery failed. Original data retained.',null,true);}
        };
        details.append(restore);box.append(details);
      }catch{box.append('Unreadable history entry.');}
    }
  }catch{box.textContent='History unavailable. Keep this tab open and export current data.';}
}
function manageDrafts(){
  const rows=[...drafts].filter(([id])=>JSON.parse(id)[0]===(data.syncBase?.profile||''));
  panel('Entry drafts',rows.map(([id,d],i)=>`<div class="row"><span>${esc(JSON.parse(id)[1])} · ${esc(d.fields?.title||'Untitled')}</span><button data-resume="${i}">Resume</button><button data-discard="${i}">Discard</button></div>`).join('')||'No unfinished entries in this profile.');
  $('sheetBody').onclick=handle;
  function handle(e){
    const {resume,discard}=e.target.dataset;
    if(discard!==undefined){
      if(confirm('Discard this draft?')){drafts.delete(rows[discard][0]);syncDrafts();manageDrafts();}
    }else if(resume!==undefined){
      const [id]=rows[resume], [,t,uid]=JSON.parse(id);
      const i=uid===-1?-1:data[t].findIndex(o=>o.uid===uid);
      if(uid!==-1&&i<0){e.target.textContent='Original removed';return;}
      $('sheet').close();go(t);edit(i,{resume:id});
    }
  }
}

function syncPayload(info,planner){
  const full={profile:info.profile,revision:info.revision,planner};
  if(!info.planner)return full;
  const meta={...planner},changes={};
  for(const key of collections){
    delete meta[key];
    const rows=planner[key]||[],original=info.planner[key]||[];
    if(equal(rows,original))continue;
    const old=new Map(original.map(o=>[o.uid,o]));
    const order=rows.map(o=>o.uid),ids=new Set(order);
    changes[key]={order,put:rows.filter(o=>!equal(o,old.get(o.uid))),remove:[...old.keys()].filter(id=>!ids.has(id))};
  }
  const delta={profile:info.profile,revision:info.revision,delta:{meta,changes}};
  return byteSize(JSON.stringify(delta))<byteSize(JSON.stringify(full))?delta:full;
}

function bindRows(){
  if(!tabs.includes(tab))return;
  const collection=tab;
  for(const button of $('view').querySelectorAll('[data-edit-row]')){
    const id=data[collection][Number(button.dataset.editRow)]?.uid;
    button.onclick=()=>{
      const pos=data[collection].findIndex(r=>r.uid===id);
      if(!id||pos<0||tab!==collection)return notify('That record has changed. Reopen the list.',null,true);
      edit(pos);
    };
  }
  for(const node of $('view').querySelectorAll('[data-stage]')){
    const id=data.Contributions[+node.dataset.stage]?.uid;
    node.onchange=()=>{
      const pos=data.Contributions.findIndex(o=>o.uid===id);
      if(!id||pos<0)return refreshRecords();
      stageChange(pos,node.value);
    };
  }
}
