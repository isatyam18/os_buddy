// Local tracker controls. No background requests.
let workView={};
function activityLog(){
  return data.Contributions.flatMap((o,i)=>stageHistory(o).map(e=>({...e,title:o.title,i}))).reverse().sort((a,b)=>b.day.localeCompare(a.day));
}
const facets={
  Community:o=>o.org,
  Repository:o=>(o.pr||o.issue||'').match(/^https:\/\/github\.com\/([^/]+\/[^/]+)/i)?.[1],
  Program:o=>routes[choices.find(c=>c.uid===o.communityId)?.id]?.[0]
};
function workMatches(o){
  return Object.entries(facets).every(([k,get])=>!workView[k]||get(o)===workView[k])&&
    (!workView.attention||waiting(o)||due(o)||o.ci==='Failing'||o.stage==='Changes requested');
}
function workFilters(rows){
  const fields=Object.entries(facets).map(([k,get])=>{
    const options=[...new Set(rows.map(get).filter(Boolean))].sort();
    if(!options.includes(workView[k]))delete workView[k];
    return `<label>${k}<select id="work-${k}" onchange="workView['${k}']=this.value;render()"><option value="">All</option>${opts(options,workView[k])}</select></label>`;
  });
  return `<details class="panel work-filters" ${Object.values(workView).some(Boolean)?'open':''}><summary>Filter work · ${rows.filter(o=>workMatches(o)&&(!filter||filter===o.stage)).length} of ${rows.length}</summary>
    <div class="filters">${fields.join('')}</div>
    <div class="links"><label><input id="needsOnly" type="checkbox" ${workView.attention?'checked':''} onchange="workView.attention=this.checked;render()"> Needs attention</label>
    <button onclick="workView={};filter='';render()">Clear filters</button>
    <button onclick="rememberView()">Remember view</button>
    <button onclick="batchWork()">Schedule follow-ups</button></div></details>`;
}
function rememberView(){
  data.workView={...workView,filter,boardMode};persist();announce('View saved for your next visit');
}
function batchWork(){
  const rows=data.Contributions.filter(o=>workMatches(o)&&(!filter||o.stage===filter)).sort((a,b)=>(a.date||'z').localeCompare(b.date||'z')).slice(page*24,(page+1)*24);
  if(!rows.length)return notify('No matching entries.');
  panel('Schedule follow-ups',`<form id="batch"><label>Follow-up date<input type="date" name="day" required></label>
    ${rows.map((o,i)=>`<label><input name="row" type="checkbox" value="${i}"> ${esc(o.title)}</label>`).join('')}
    <button>Schedule selected</button><p role="status"></p></form>`);
  $('batch').onsubmit=e=>{
    e.preventDefault();const fields=new FormData(e.target);
    const selected=fields.getAll('row').map(i=>rows[i]).filter(o=>data.Contributions.includes(o));
    if(!selected.length){$('batch').querySelector('p').textContent='Select at least one contribution.';return;}
    const before=selected.map(o=>({...o}));
    selected.forEach(o=>{o.date=fields.get('day');recordNote(o,'Follow-up · '+o.date);});
    const after=selected.map(o=>({...o}));
    $('sheet').close();save();
    announce('Scheduled '+selected.length+' follow-ups',()=>{
      const pos=after.map(r=>data.Contributions.findIndex(o=>o.uid===r.uid&&equal(o,r)));
      if(pos.includes(-1))return notify('Entries changed. Review before editing.',null,true);
      pos.forEach((p,i)=>data.Contributions[p]=before[i]);save();
    });
  };
}
function recordNote(o,label){
  const log=stageHistory(o);
  log.push({day:today(),stage:label});
  o.stageLog=JSON.stringify(log.slice(-80));
}
function quickFields(i){
  const o=data.Contributions[i];
  return `<details class="check"><summary>${waiting(o)?'Review waiting · ':''}CI &amp; follow-up</summary>
    <label>Checks<select data-check="${i}" onchange="quickField(${i},'ci',this.value)">${opts(schema.Contributions.ci,o.ci)}</select></label>
    <label>Next follow-up<input type="date" value="${esc(o.date)}" onchange="quickField(${i},'date',this.value)"></label>
    <small>Review reminders use the last update or opening date. Follow the repository’s cadence.</small></details>`;
}
function quickField(i,k,v){
  const o=data.Contributions[i],before={...o};
  if(o[k]===v)return;
  o[k]=v;recordNote(o,(k==='ci'?'CI · ':'Follow-up · ')+(v||'Cleared'));
  save();const check=document.querySelector('[data-check="'+i+'"]');
  if(check){check.closest('details').open=true;(k==='ci'?check:check.closest('details').querySelector('input')).focus({preventScroll:true});}
  announce('Contribution updated',undoRow('Contributions',i,before,{...o}));
}

function insights(){
  const now=today();
  $('analytics').insertAdjacentHTML('afterbegin',`<section class="panel insights"><div class="row"><h3>Period insights</h3>
    <select id="range" aria-label="Insight period">${ui.periods.map(n=>`<option value="${n}" ${n===30?'selected':''}>${n} days</option>`).join('')}<option value="custom">Custom</option></select></div>
    <div class="filters" id="rangeDates" hidden><label>From<input type="date" max="${now}" value="${shifted(now,-29)}" id="fromDay"></label><label>Through<input type="date" id="toDay" value="${now}" max="${now}"></label></div>
    <div id="rangeResult" role="status"></div></section>`);
  function report(){
    const custom=$('range').value==='custom';$('rangeDates').hidden=!custom;
    const end=custom?$('toDay').value:now,start=custom?$('fromDay').value:shifted(end,1-Number($('range').value));
    if(!start||!end||end<start||end>now){$('rangeResult').textContent='Select a valid period ending today or earlier.';return;}
    const within=d=>d>=start&&d<=end;
    const sessions=(data.sessions||[]).filter(s=>within(s.day)),days=1+(Date.parse(end)-Date.parse(start))/86400000;
    const h=sessions.reduce((n,s)=>n+s.hours,0),target=days*(data.goal||7)/7;
    const prs=data.Contributions.filter(o=>o.pr&&within(o.opened));
    const delays=prs.filter(o=>o.mergedOn&&o.mergedOn>=o.opened&&o.mergedOn<=end).map(o=>(Date.parse(o.mergedOn)-Date.parse(o.opened))/86400000).filter(Number.isFinite).sort((a,b)=>a-b);
    const n=delays.length;
    const median=n?(delays[Math.floor(n/2)]+delays[Math.floor((n-1)/2)])/2:null;
    const waitingCount=data.Contributions.filter(waiting).length;
    const applications=data.Applications.flatMap(o=>stageHistory(o).filter(e=>within(e.day)).map(e=>({...e,title:o.title}))).sort((a,b)=>b.day.localeCompare(a.day));
    const changes=applications.map(e=>`<p>${date(e.day)} · ${esc(e.title)} → ${esc(e.stage)}</p>`).join('');
    const stale=[...new Set(data.Contributions.filter(waiting).map(o=>o.org||repoOf(o)||o.title))];
    const tags=new Map();
    for(const o of prs){
      for(const skill of choices.find(c=>c.uid===o.communityId)?.skills||[])tags.set(skill,(tags.get(skill)||0)+1);
    }
    const common=[...tags].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>esc(k)+' ('+n+')').join(' · ');
    $('rangeResult').innerHTML=`<p>${date(start)} – ${date(end)} · ${new Set(sessions.map(o=>o.day)).size} active days</p>
    ${bar('Hours · current goal',h,Math.max(h,target),' / '+Number(target.toFixed(1)))}
    <p>${prs.length} PRs opened · ${prs.filter(o=>o.stage==='Merged').length} now merged · Median time to merge ${n?median+' days ('+n+' recorded dates)':'unknown until a refreshed PR has a merge date'}.</p>
    <details><summary>${applications.length} application stage changes · period</summary>${changes||'No stage changes recorded in this period.'}</details>
    <p>Most frequent linked PR skills · ${common||'No linked skill data'}</p>
    <small>Stage totals below cover all records.</small>
    ${stale.length?'<p>Check review status · '+stale.map(esc).join(', ')+'</p>':''}
    ${waitingCount?`<button onclick="attentionPanel()">${waitingCount} awaiting review now · check project follow-up guidance</button>`:''}`;
  }
  for(const id of ['range','fromDay','toDay'])$(id).onchange=report;
  report();
}
function enhanceView(){
  const view=$('view');
  if(emptyEdition&&['Dashboard','Explore','Programs','Organizations'].includes(tab)){
    view.insertAdjacentHTML('afterbegin','<p class="panel">Blank workspace · no research data included. Use the directory and program tracker to add your own entries.</p>');
    if(tab==='Dashboard'){
      view.querySelector('#introGuide').hidden=true;
      view.querySelector('.shared').hidden=true;
      view.querySelector('#programList').hidden=true;
      view.querySelector('.home-tools button').hidden=true;
    }
  }
  if(!view.querySelector('h1')){
    const h=document.createElement('h1');h.className='sr-only';h.textContent=tab;view.prepend(h);
  }
  if(!localApp&&['Activity','Sync','GitHub'].includes(tab)){
    const title=tab==='GitHub'?'Public GitHub search available · import requires Python':tab==='Activity'?'Repository samples require the local Python app':'Browser backups available · server sync requires Python';
    view.insertAdjacentHTML('afterbegin',`<div class="panel feature"><strong>${title}</strong> <button onclick="capabilities()">View capabilities</button> ${tab==='Activity'?link(gh+'pulls','Open GitHub PRs'):''}</div>`);
  }
  if(tab==='Contributions'&&boardMode==='List'){
    view.querySelectorAll('[data-stage]').forEach(el=>el.insertAdjacentHTML('afterend',quickFields(Number(el.dataset.stage))));
  }
  if(tab==='Dashboard'){
    if(matchMedia('(max-width:650px)').matches)for(const card of view.querySelectorAll('.route')){
      const info=[...card.children].filter(el=>el.matches('small,.total'));
      if(!info.length)continue;
      const details=document.createElement('details');
      details.className='route-details';details.innerHTML='<summary>History &amp; sources</summary>';
      info[0].before(details);details.append(...info);
      details.open=false;
    }
  }
  for(const row of view.querySelectorAll('.match,.grid>article:not(.empty):not(.route)')){
    const title=row.querySelector('h3');
    if(!title||row.closest('#suggestions,.kanban')||!['Organizations','Programs',...routeKeys].includes(tab))continue;
    const b=document.createElement('button');
    b.className='expand-card';b.textContent='Show details';b.setAttribute('aria-expanded','false');
    b.onclick=()=>{const open=row.classList.toggle('expanded');b.textContent=open?'Less':'Show details';b.setAttribute('aria-expanded',String(open));};
    row.classList.add('foldable');title.after(b);
  }
}
function capabilities(){
  panel('Available features',`<p>${localApp?'Local Python app':'Static planner'} · ${privateMode?'Memory only':'Browser storage unless blocked'}</p>
    <p>Both versions support rankings, comparisons, tracking and encrypted backups. Explicit public PR refresh uses GitHub and requires internet access.</p>
    <p>Live issue import, repository samples and optional SQLite sync require the Python app. Run <code>python app.py</code> and use the loopback address shown in the terminal.</p>
    <p>Back up your planner before switching addresses. Browser storage is separate for each origin.</p>`);
}

matchMedia('(max-width:650px)').addEventListener('change',()=>{
  if(tab!=='Dashboard'||!$('programFilters')||document.querySelector('dialog[open]'))return;
  const selected=$('programFilters').querySelector('[aria-pressed=true]')?.dataset.filter;
  render();
  if(selected)filterPrograms(selected);
});
