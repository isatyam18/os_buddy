// Unfinished forms are separate from saved records, sync and exports.
const draftStore=key+'.drafts';
let drafts=new Map(),draftId='',pendingExit=null,draftStored=false;
if(!privateMode)try{
  const entries=JSON.parse(sessionStorage.getItem(draftStore)||'[]');
  if(Array.isArray(entries))for(const entry of entries){
    if(!Array.isArray(entry))continue;
    const [id,draft]=entry;
    try{
      const parts=JSON.parse(id);
      if(typeof id==='string' && Array.isArray(parts) && typeof parts[0]==='string' &&
         tabs.includes(parts[1]) && (parts[2]===-1 || typeof parts[2]==='string') &&
         draft?.fields && typeof draft.fields==='object' && !Array.isArray(draft.fields))
        drafts.set(id,draft);
    }catch{ /* Recover other drafts even when one key is malformed. */ }
  }
  draftStored=true;
}catch{}
function syncDrafts(){
  draftStored=false;
  if(privateMode)return;
  try{
    if(drafts.size)sessionStorage.setItem(draftStore,JSON.stringify([...drafts]));
    else sessionStorage.removeItem(draftStore);
    draftStored=true;
  }catch{}
}
function forgetDraft(id=draftId){
  drafts.delete(id);syncDrafts();if(id===draftId)draftId='';
}
function watchDraft(i,row,context){
  const f=$('form'),id=context?.resume||JSON.stringify([data.syncBase?.profile||'',tab,row.uid||i,...(context?.source?[context.source]:[])]);
  if(context?.defaults)for(const [field,value] of Object.entries(context.defaults)){
    if(f.elements.namedItem(field))f.elements.namedItem(field).value=value;
  }
  if(context?.meta)Object.assign(f.dataset,context.meta);
  draftId=id;
  const prior=drafts.get(id);
  const values=()=>Object.fromEntries(new FormData(f));
  const start=values();
  const hint=document.createElement('small');
  hint.setAttribute('role','status');$('editActions').before(hint);
  function cache(){
    if(id!==draftId)return;
    const fields=values();
    if(equal(fields,start))drafts.delete(id);
    else drafts.set(id,{fields,base:start,context:{...f.dataset}});
    syncDrafts();
    hint.textContent=drafts.has(id)?draftStored?'Draft kept in this tab until closed':'Draft in memory only. Reloading loses it.':'';
  }
  f.oninput=cache;
  f.onchange=cache;
  if(prior?.fields){
    const recover=document.createElement('button');
    recover.type='button';recover.textContent='Restore draft';
    recover.onclick=()=>{
      for(const field of Object.keys(start)){
        if(typeof prior.fields[field]==='string')f.elements.namedItem(field).value=prior.fields[field];
      }
      for(const k of ['application','community','originalOrg'])if(typeof prior.context?.[k]==='string')f.dataset[k]=prior.context[k];
      cache();recover.remove();
    };
    f.querySelector('h2').after(recover);
    if(i<0||equal(prior.base,start))recover.click();
    else recover.textContent='Record changed · restore previous draft';
  }
}
function requestClose(next){
  if(!drafts.has(draftId)){$('editor').close();next?.();return;}
  pendingExit=next;
  $('draftHelp').textContent=draftStored?'Drafts stay in this tab until you close it. They are excluded from sync and backups.':'Drafts stay in memory only. Reloading or closing this page removes them.';
  if(!$('draftPrompt').open)$('draftPrompt').showModal();
}
function endDraft(keep){
  if(!keep)forgetDraft();
  $('draftPrompt').close();$('editor').close();
  const exit=pendingExit;pendingExit=null;
  exit?.();
  if(keep)notify('Reopen the same entry or add form to resume your draft.');
}
$('editor').oncancel=e=>{e.preventDefault();requestClose();};
window.addEventListener('beforeunload',e=>{
  if(drafts.size&&!draftStored){e.preventDefault();e.returnValue=true;}
});
window.addEventListener('scroll',()=>{$('toTop').hidden=scrollY<innerHeight;},{passive:true});

function compareSaved(){
  comparisonLoaded=true;
  const saved=choices.flatMap((c,i)=>pinned(c.id,c.index)?[i]:[]);
  if(!saved.length){compared=[];go('Explore');notify('Choose two to five projects to compare.');return;}
  compared=saved.length<=5?saved:[];
  openSaved();
  if(compared.length>=2)$('comparison').showModal();
  else notify(saved.length>5?'Choose up to five saved projects.':'Add another project to compare. Clear Shortlist only to browse.');
}
function pendingItems(){
  return ['Contributions','Applications','Programs','Contacts','Plan'].flatMap(t=>
    data[t].map((o,i)=>({o,t,i})).filter(({o})=>active(o)&&
      (due(o)||o.stage==='Changes requested'||o.ci==='Failing'||waiting(o))))
    .sort((a,b)=>(a.o.date||'z').localeCompare(b.o.date||'z'));
}
function waiting(o){
  return o.stage==='In review'&&!!(o.last||o.opened)&&(o.last||o.opened)<=shifted(today(),-(data.setup?.wait||7));
}
function attentionPanel(){
  panel('Needs attention',pendingItems().map(({t,o,i})=>`<button onclick="go('${t}',${i})">${esc(o.title)} · ${t} · ${esc([date(o.date),o.stage,o.ci==='Failing'?'CI failing':'',waiting(o)?'Check review cadence':''].filter(Boolean).join(' · '))}</button>`).join('')||'No follow-ups due.');
}
function dashboardPlus(root){
  const config=data.setup||{}, hidden=config.hidden||[];
  const total=pendingItems().length;
  const updates=activityLog().slice(0,5);
  const pulse=root.querySelector('#pulse');
  root.querySelector('#personalize').textContent=data.setup?'Edit preferences':'Personalize';
  const goal=config.objective;
  if(config.level&&data.guided!==true)root.querySelector('#introGuide').hidden=true;
  if(config.level&&!root.querySelector('#journey').children.length){
    root.querySelector('#journey').innerHTML=`<section class="mission"><div><small>YOUR NEXT STEP</small><h2>${esc(goal)}</h2><p>${config.level===ui.experience[0]?'Start with the contribution guide and one small reproducible issue.':'Review active projects and choose a manageable next step.'}</p><button class="primary" onclick="goalAction()">Get started →</button></div><div><h3>${data.goal||7} hours this week</h3><button onclick="go('Explore')">See matching projects</button></div></section>`;
  }
  pulse.innerHTML=`<section class="panel inbox"><div class="row"><button onclick="attentionPanel()">Needs attention · ${total}</button>
    <button onclick="go('Progress')">Last 30 days · ${data.Contributions.filter(o=>o.pr&&o.opened>=shifted(today(),-29)&&o.opened<=today()).length} PRs opened →</button></div>
    ${goal?`<button class="text-action" onclick="goalAction()">${esc(goal)} · ${esc(config.level)} →</button>`:''}
    ${updates.length?'<details><summary>Recent activity</summary>'+updates.map(x=>`<button onclick="go('Contributions',${x.i})">${date(x.day)} · ${esc(x.title)} · ${esc(x.stage)}</button>`).join('')+'</details>':''}</section>`;
  const selectors={actions:'#pulse',resume:'#continue',shared:'.shared',dates:'.dates',saved:'#saved'};
  for(const [id,sel] of Object.entries(selectors))root.querySelector(sel).hidden=hidden.includes(id);
  root.querySelector('.highlights').classList.toggle('single',hidden.includes('shared')||hidden.includes('dates'));
  if(hidden.includes('saved'))root.querySelector('[data-stat="pins"]').closest('button').onclick=openSaved;
}
function goalAction(){
  const n=ui.objectives.indexOf(data.setup?.objective);
  if(n===1)return go(emptyEdition?'Plan':'gs');
  if(n===2){go('Explore');$('paidPick').value='100';showChoices();window.scrollTo(0,0);return;}
  if(n===3||n===4)return go(n===3?'Progress':'Contributions');
  issueSearch('');
}
function opts(items,value){
  return items.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v)}</option>`).join('');
}
function personalize(){
  const config=data.setup||{},tags=data.preferences?.skills||[];
  const skills=[...new Set(choices.flatMap(c=>c.skills))].sort();
  panel('Your workspace',`<form id="setupForm">
    <label>Experience<select name="level">${opts(ui.experience,config.level)}</select></label>
    <label>Primary objective<select name="objective">${opts(ui.objectives,config.objective)}</select></label>
    <div class="filters"><label>Weekly hours<input name="hours" required type="number" min="1" max="168" value="${data.goal||7}"></label>
    <label>Review reminder after (days)<input name="wait" type="number" required min="1" max="90" value="${config.wait||7}"></label></div>
    <details open><summary>Interests · leave blank for mixed stacks</summary>
    <div class="links">${skills.map(s=>`<label><input name="skill" type="checkbox" value="${esc(s)}" ${tags.includes(s)?'checked':''}> ${esc(s)}</label>`).join('')}</div></details>
    <fieldset><legend>Show on dashboard</legend>${Object.entries(ui.sections).map(([k,v])=>`<label><input name="visible" type="checkbox" value="${k}" ${config.hidden?.includes(k)?'':'checked'}> ${esc(v)}</label>`).join('')}</fieldset>
    <label><input name="celebrate" type="checkbox" ${config.celebrate===false?'':'checked'}> Celebrate milestones</label>
    <div class="links"><button type="button" onclick="$('sheet').close()">Skip</button><button class="primary">Apply preferences</button></div></form>`);
  $('setupForm').onsubmit=e=>{
    e.preventDefault();const fields=new FormData(e.target);
    data.setup={level:fields.get('level'),objective:fields.get('objective'),wait:+fields.get('wait'),celebrate:fields.has('celebrate'),hidden:Object.keys(ui.sections).filter(k=>!fields.getAll('visible').includes(k))};
    data.goal=+fields.get('hours');
    data.preferences={program:'',paid:'',topic:'',sample:false,...data.preferences,skills:fields.getAll('skill')};
    exploreState=null;lastView.delete('Explore');
    $('sheet').close();save();announce('Workspace updated');
  };
}

let comparisonLoaded=false,compareMode='Overview',pair=0,exportRows=[];
function storeComparison(){
  const ids=compared.map(i=>choices[i].uid);
  if(!equal(data.compareIds,ids)){data.compareIds=ids;persist();}
}
function setComparisonPreference(keep){
  data.keepComparison=keep;
  data.compareIds=keep?compared.map(i=>choices[i].uid):[];
  persist();
}
function restoreComparison(){
  if(comparisonLoaded)return;
  comparisonLoaded=true;
  if(data.keepComparison)compared=[...new Set((data.compareIds||[]).map(id=>choices.findIndex(c=>c.uid===id)).filter(i=>i>=0))].slice(0,5);
}
function redrawComparison(mode,step=0){
  compareMode=mode;pair+=step;
  $('comparison').innerHTML=comparePanel();
  restoreFocus('#compareMode');
}
function comparisonView(rows,fields){
  const small=matchMedia('(max-width:650px)').matches;
  pair=Math.max(0,Math.min(pair,rows.length-2));
  const offset=small?pair:0;
  const projects=small?rows.slice(offset,offset+2):rows;
  fields.push(['Observation period',(c,m)=>m.count?m.period:'Unknown'],['Sample coverage',(c,m)=>!m.count?'Unknown':m.subproject?'One subproject':'Repository sample']);
  const values=(c,fn)=>String(fn(c,rankings[c.id][c.index].metrics)??'Unknown');
  exportRows=[['Measure',...rows.map(c=>c.name)],...fields.map(([label,fn])=>[label,...rows.map(c=>values(c,fn))])];
  const visible=fields.filter(([label,fn],i)=>{
    if(compareMode==='Differences')return new Set(projects.map(c=>values(c,fn))).size>1;
    if(compareMode==='Personal fit')return i<=3;
    return compareMode==='Evidence'||[0,1,2,4,6,7,10].includes(i);
  });
  const skills=controlsToPreferences().skills;
  return `<section class="strip">
    <div class="row"><h3>Compare ${rows.length} / 5</h3><button onclick="$('comparison').close()">Close comparison</button></div>
    <div class="links"><select id="compareMode" aria-label="Comparison view" onchange="redrawComparison(this.value)">${opts(['Overview','Evidence','Differences','Personal fit'],compareMode)}</select>
    <button onclick="exportComparison()">Export CSV</button><button onclick="clearCompare()">Clear comparison</button></div>
    ${small&&rows.length>2?`<div class="row"><button ${pair?'':'disabled'} onclick="redrawComparison(compareMode,-1)">← Previous pair</button><span>${pair+1}–${pair+2} of ${rows.length}</span><button ${pair+2===rows.length?'disabled':''} onclick="redrawComparison(compareMode,1)">Next pair →</button></div>`:''}
    <p class="sub">${compareMode==='Personal fit'?`Your budget is ${data.goal||7} h/week. Verify project hours with the program. Highlighted counts show the most matching skills.`:'Ranks apply within a program. PR samples describe past activity, not acceptance odds.'}</p>
    <div class="compare-scroll" tabindex="0" role="region" aria-label="Project comparison"><table><thead><tr><th>Measure</th>${projects.map((c,i)=>`<th scope="col">${esc(c.name)} <button aria-label="Remove ${esc(c.name)}" onclick="choose(${compared[offset+i]})">×</button></th>`).join('')}</tr></thead>
    <tbody>${visible.map(([label,fn])=>`<tr><th scope="row">${esc(label)}</th>${projects.map(c=>'<td>'+esc(values(c,fn))+'</td>').join('')}</tr>`).join('')||'<tr><td colspan="6">No differences in these measures.</td></tr>'}
    ${compareMode==='Personal fit'&&skills.length?fitCells(projects,skills):''}</tbody></table></div>
    <details><summary>PR charts and definitions</summary><p>Each bar counts sampled PRs reviewed in seven days or merged in thirty. Unknown means insufficient data. Listings are historical projects. Accounts are discussion participants.</p>
    ${projects.map(c=>'<h3>'+esc(c.name)+'</h3>'+sampleBars(c)).join('')}</details>
    <label><input type="checkbox" onchange="setComparisonPreference(this.checked)" ${data.keepComparison?'checked':''}> Remember comparison in planner</label></section>`;
}
function fitCells(projects,skills){
  const totals=projects.map(c=>skills.filter(s=>c.skills.includes(s)).length);
  return '<tr><th>Matches</th>'+totals.map(n=>'<td>'+(n&&n===Math.max(...totals)?'<strong class="pill">'+n+' best fit</strong>':n)+'</td>').join('')+'</tr>';
}
function exportComparison(){
  const cell=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';
  download('comparison.csv',exportRows.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
matchMedia('(max-width:650px)').addEventListener('change',()=>{
  if($('comparison')&&$('topicPick'))$('comparison').innerHTML=comparePanel();
});
function profilePanel(n){
  const c=choices[n],o=historyData[c.id][c.index],proof=o.funding||fundingEvidence[c.id];
  rememberProject(c.id,c.index);
  const relatedWork=data.Contributions.flatMap((r,i)=>r.communityId===c.uid?[`<button onclick="go('Contributions',${i})">${esc(r.title)} · ${esc(r.stage)}</button>`]:[]);
  const siblings=choices.flatMap((v,i)=>historyData[v.id][v.index].canonical===o.canonical?[`<button onclick="openMatch('${v.id}',${v.index})">${esc(routes[v.id][0])}</button>`]:[]);
  const metrics=rankings[c.id][c.index].metrics;
  panel(c.name,`<div class="links"><button id="profileSave" onclick="saveProfileProject(${n})">${pinned(c.id,c.index)?'Unsave':'Save project'}</button>
    <button onclick="compareProfile(${n})">Compare</button>
    <button onclick="related('${c.id}',${c.index},'Contributions')">Log contribution</button>
    <button onclick="related('${c.id}',${c.index},'Applications')">Add application</button></div>
    <section><b>${esc(routes[c.id][0])} · ${esc(c.confidence)} evidence</b><p>${esc(c.topic)}</p>
    <p>${esc(c.skills.join(' · ')||'No skill tags yet')}</p><div class="links">${link(o.url,'Project')} ${c.repo?link(gh+c.repo,'GitHub')+'<button onclick="issueSearch(choices['+n+'].repo)">Find issues</button>':''}</div></section>
    <section><h3>Program history</h3><div class="links">${siblings.join('')}</div>
    ${Object.entries(o.refs).map(([year,urls])=>link(urls[0],esc(year))).join(' · ')}
    <p>${esc(proof.status||terms({title:routes[c.id][1]})[0])} · ${link(proof.source,'Check eligibility and funding')} · reviewed ${esc(proof.checked||'date unknown')}</p></section>
    <section><h3>Repository activity</h3><small>${esc(metrics.period)} · ${metrics.count} sampled PRs · ${metrics.subproject?'One subproject':'Repository sample'} ${link(metrics.repo,'Sample source')}</small>${sampleBars(c)}<p>${esc(rankings[c.id][c.index].metrics.accounts??'Unknown')} discussion accounts. This is a competition proxy only.</p>
    <button onclick="openMatch('${c.id}',${c.index})">All ranking evidence</button></section>
    <section><h3>Getting started</h3>Read the project's contribution guide, check for assigned issues and reproduce one before proposing a fix.</section>
    <section><h3>My contributions</h3>${relatedWork.join('')||'No linked work yet.'}</section><button onclick="reportData(${n})">Report incorrect information</button>`,'preview');
}
async function saveProfileProject(n){
  const c=choices[n];await togglePick(c.id,c.index,false);
  if(tab==='Explore')showChoices();else render();
  if($('profileSave'))$('profileSave').textContent=pinned(c.id,c.index)?'Unsave':'Save project';
}
function compareProfile(n){
  restoreComparison();
  if(compared.length>=5&&!compared.includes(n)){notify('Remove a selection to add another project.');go('Explore');return;}
  if(!compared.includes(n))compared.push(n);
  go('Explore');
  if(compared.length>1)$('comparison').showModal();
}
function reportData(n){
  go('Community');
  if(n!=null)$('communityOrg').value=choices[n].name;
  $('communityOrg').focus();
}
function transparency(){
  panel('Data & methodology',`<p>Historical participation · ${cycle.end-2}–${cycle.end}. Check each program’s current eligibility and closing date before applying.</p>
  <p>Activity is sampled. It cannot establish mentor identity, response guarantees or your chance of selection. Missing data is not a zero. Funding applies only under the linked program or listing terms.</p>
  ${emptyEdition?'No research dataset is bundled.':methodology('gs')}
  <details><summary>Funding sources and review dates</summary>${Object.entries(fundingEvidence).map(([id,e])=>'<p>'+link(e.source,esc(routes[id]?.[0]||id))+' · '+esc(e.checked||'Unknown')+'</p>').join('')}</details>
  <button onclick="reportData()">Prepare a local correction</button>`);
}
