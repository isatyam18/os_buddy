// Compute personal summaries in the browser so private records never enter a public build.
function weekSummary(){
  const now=today(), monday=shifted(now,-((new Date(now).getUTCDay()+6)%7));
  const sessions=data.sessions||[], goal=data.goal||7;
  const hours=sessions.filter(s=>s.day>=monday&&s.day<=now).reduce((n,s)=>n+s.hours,0);
  return {now,monday,sessions,hours,goal};
}
function nextStep(){
  const records=['Contributions','Applications','Contacts'].flatMap(t=>
    data[t].map((o,i)=>({o,i,t})).filter(x=>active(x.o)));
  const next=records.sort((a,b)=>Number(due(b.o))-Number(due(a.o))||
    Number(b.o.stage==='Changes requested')-Number(a.o.stage==='Changes requested')||
    (a.o.date||'z').localeCompare(b.o.date||'z'))[0];
  if(next){
    const {o,i,t}=next;
    return [o.title, [o.stage,o.action,o.date?date(o.date):''].filter(Boolean).join(' · '),'Review '+t.toLowerCase(),`go('${t}',${i})`];
  }
  if(data.Applications.some(a=>a.stage==='Submitted'))return ['Check application updates','Review your submission and any replies.','Applications',"go('Applications')"];
  if(data.picks?.length)return ['Choose a first issue','Check recent reviews in your saved communities.','Open shortlist','openSaved()'];
  return ['Plan your next contribution','Pick a community that matches your skills.','Explore projects',"go('Explore')"];
}
function openSaved(){
  go('Explore');
  $('savedPick').checked=true;
  $('programPick').value=$('paidPick').value=$('topicPick').value='';
  document.querySelectorAll('#view input:checked:not(#savedPick)').forEach(el=>el.checked=false);
  limit=12;showChoices();window.scrollTo(0,0);
}
function journey(panel){
  const {hours,goal,sessions}=weekSummary();
  const pct=Math.min(100,Math.round(hours/goal*100));
  const merged=data.Contributions.filter(o=>o.pr&&o.stage==='Merged').length;
  const stage=data.Applications.some(a=>['Submitted','Selected'].includes(a.stage))?5:merged?4:
    data.Contributions.some(o=>o.pr)?3:data.Contributions.length?2:data.picks?.length?1:0;
  const activePlanner=stage||sessions.length||data.Applications.length||data.Plan.some(o=>o.done);
  const guide=panel.querySelector('#introGuide');
  guide.onpointermove=e=>{
    if(e.pointerType==='mouse'&&!motion.matches&&!data.still)guide.style.setProperty('--shift',((e.clientX-guide.getBoundingClientRect().left)/guide.clientWidth-.5)*12+'px');
  };
  guide.onpointerleave=()=>guide.style.removeProperty('--shift');
  guide.hidden=data.guided===false||(data.guided!==true&&!!activePlanner);
  const coords=[[367,226],[434,209],[442,191],[406,171],[418,154],[378,44]];
  guide.querySelector('.trail-point').setAttribute('transform','translate('+coords[stage].join(' ')+')');
  const home=panel.querySelector('#journey');
  if(activePlanner||guide.hidden){
    const [title,detail,label,action]=nextStep();
    home.innerHTML=`<section class="mission">
      <div><small>UP NEXT</small><h2>${esc(title)}</h2><p>${esc(detail)}</p>
      <button class="primary" onclick="${action}">${label} ${icon('arrow')}</button></div>
      <div class="weekly">
        <svg viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="46"/><circle class="arc" pathLength="100" stroke-dasharray="${pct} 100" cx="54" cy="54" r="46"/><text x="54" y="61" text-anchor="middle">${pct}%</text></svg>
        <div><small>THIS WEEK</small><h3>${hours} / ${goal} hours</h3>
        <p>${merged} merged PR${merged===1?'':'s'}</p>
        <button class="text-action" onclick="go('Progress');$('duration').focus()">Log hours →</button></div>
      </div></section>`;
  }
  const alias=data.profile?.alias?.trim();
  if(alias)panel.querySelector('h1').textContent='Welcome, '+alias;
  const continuing=panel.querySelector('#continue');
  const items=data.Contributions.map((o,i)=>({o,i})).filter(({o})=>active(o)).slice(-3).reverse();
  if(items.length)continuing.innerHTML='<div class="links resume"><strong>Continue</strong>'+items.map(({o,i})=>
    `<button onclick="go('Contributions',${i})">${esc(o.title)} · ${esc(o.stage)}</button>`).join('')+'</div>';
  if(recent.length)continuing.insertAdjacentHTML('beforeend','<div class="links resume"><strong>Recently viewed</strong>'+
    recent.map(i=>`<button onclick="projectPanel(${i})">${esc(choices[i].name)} · ${routes[choices[i].id][0]}</button>`).join('')+'</div>');
  if(activePlanner)panel.querySelector('#continue').insertAdjacentHTML('beforeend','<div class="links resume"><strong>Your matches</strong>'+recommendations()+'</div>');
}
function recommendations(){
  const skills=data.preferences?.skills||[];
  const matches=choices.map((c,i)=>({c,i,n:c.skills.filter(k=>skills.includes(k)).length})).filter(({c,n})=>
    n&&(!data.preferences.sample||rankings[c.id][c.index].metrics.count>=20)&&c.confidence!=='Limited'&&!pinned(c.id,c.index)&&(!data.preferences.paid||String(c.funded)===data.preferences.paid)&&
    (!data.preferences.program||data.preferences.program===c.id)&&(!data.preferences.topic||(c.topic+' '+c.name).toLowerCase().includes(data.preferences.topic.toLowerCase())))
    .sort((a,b)=>b.n-a.n).slice(0,3);
  return matches.map(({i,c,n})=>`<button onclick="projectPanel(${i})">${esc(c.name)} · ${n} skills</button>`).join('')||
    `<button onclick="go('Explore')">Tune skill preferences →</button>`;
}
function bar(label,n,total,suffix=''){
  return `<div class="meter"><span>${esc(label)}</span><progress aria-label="${esc(label)}" max="${Math.max(1,total)}" value="${n}"></progress><strong>${n}${suffix}</strong></div>`;
}
function analytics(monthly=false){
  const {sessions,now,monday}=weekSummary();
  const prs=data.Contributions.filter(o=>o.pr);
  const merged=prs.filter(o=>o.stage==='Merged').length;
  const closed=prs.filter(o=>o.stage==='Closed').length;
  const weeks=Array.from({length:8},(_,i)=>{
    const start=monthly?new Date(Date.UTC(+now.slice(0,4),+now.slice(5,7)-1+i-7,1)).toISOString().slice(0,10):shifted(monday,(i-7)*7);
    const rows=sessions.filter(o=>o.day<=now&&(monthly?o.day.startsWith(start.slice(0,7)):o.day>=start&&o.day<=shifted(start,6)));
    return {start,rows,hours:rows.reduce((sum,o)=>sum+o.hours,0)};
  });
  const max=Math.max(...weeks.map(w=>w.hours),1);
  const month=now.slice(0,7);
  const monthHours=sessions.filter(s=>s.day.startsWith(month)&&s.day<=now).reduce((sum,s)=>sum+s.hours,0);
  const tech=new Map(),orgs=new Map();
  for(const row of data.Contributions){
    if(row.org)orgs.set(row.org,(orgs.get(row.org)||0)+1);
    const item=choices.find(c=>c.uid===row.communityId);
    for(const skill of item?.skills||[])tech.set(skill,(tech.get(skill)||0)+1);
  }
  function counts(map,empty){
    return [...map].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,n])=>bar(k,n,data.Contributions.length)).join('')||empty;
  }
  $('analytics').innerHTML=`<section class="panel trends"><div class="row"><h3>${monthly?'Monthly':'Weekly'} hours</h3>
    <button id="period" onclick="analytics(${!monthly});restoreFocus('#period')">${monthly?'Show weeks':'Show months'}</button>
    <small>This month · ${monthHours} h · ${prs.filter(o=>o.opened?.startsWith(month)).length} PRs opened</small></div>
    <div class="weeks">${weeks.map(({start,hours},i)=>`<button onclick="weekDetails(${i})" aria-label="${monthly?start.slice(0,7):'Week of '+date(start)}, ${hours} hours"><b>${hours}</b><span style="height:${Math.round(90*hours/max)}px"></span><small>${monthly?start.slice(2,7):start.slice(5)}</small></button>`).join('')}</div>
    <p id="weekInfo" role="status"></p></section>
    <div class="grid">
      <section class="panel"><h3>PR outcomes</h3>${prs.length?`<div class="outcomes" aria-hidden="true">${[merged,prs.length-merged-closed,closed].map(n=>`<i style="flex:${n}"></i>`).join('')}</div>
        <p>${merged} merged · ${prs.length-merged-closed} other · ${closed} closed</p>`:'Add a PR link to track outcomes.'}
        <h3>Application stages</h3>${data.Applications.length?schema.Applications.stage.map(k=>bar(k,data.Applications.filter(o=>o.stage===k).length,data.Applications.length)).join(''):'Add an application to see its progress.'}</section>
      <section class="panel"><h3>Contributions by community</h3>${counts(orgs,'Record an organization on a contribution.')}
        <h3>Project skills</h3><small>Tags on linked projects can overlap.</small>${counts(tech,' Log work from a program card to see skill tags.')}</section></div>`;
  insights();
  $('analytics').weeks=weeks;
  $('analytics').monthly=monthly;
  weekDetails(7);
}
function weekDetails(i){
  const w=$('analytics').weeks[i];
  $('weekInfo').textContent=($('analytics').monthly?w.start.slice(0,7):date(w.start))+' · '+w.hours+' h · '+(w.rows.map(s=>s.work).join(' · ')||'No sessions logged');
  $('analytics').querySelectorAll('.weeks button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
}
function recordStage(row,previous){
  if(previous===row.stage)return;
  let log=stageHistory(row);
  log.push({day:today(),stage:row.stage});
  row.stageLog=JSON.stringify(log.slice(-contract.stageHistoryLimit));
}
function stageHistory(o){
  try{return JSON.parse(o.stageLog).filter(x=>typeof x?.day==='string'&&typeof x.stage==='string');}
  catch{return [];}
}
function undoRow(t,i,before,after){
  const epoch=plannerEpoch;
  return ()=>{
    if(epoch!==plannerEpoch)return;
    const rows=data[t],pos=rows.findIndex(o=>o.uid===(after||before).uid);
    if(after?!equal(rows[pos],after):pos!==-1)return notify('Record changed. Open the latest entry before editing.',null,true);
    if(after)rows.splice(pos,1);
    if(before)rows.splice(Math.min(i,rows.length),0,before);
    save();announce('Change undone');
  };
}
function stageChange(i,stage){
  const row=data.Contributions[i];
  if(!row||!schema.Contributions.stage.includes(stage)||stage===row.stage)return;
  if(stage==='Merged'&&!row.pr){render();return notify('Add a PR URL in Edit before marking this as merged.',null,true);}
  const before={...row};
  row.stage=stage;
  recordStage(row,before.stage);
  save();
  const moved=document.querySelector('[data-stage="'+i+'"]');
  if(moved)moved.focus({preventScroll:true});
  else restoreFocus('[aria-label="Filter by status"]');
  announce(row.title+' · '+stage,undoRow('Contributions',i,before,{...row}),stage==='Merged');
}
function stageMenu(i){
  const row=data.Contributions[i];
  return `<select data-stage="${i}" aria-label="Stage for ${esc(row.title)}" onchange="stageChange(${i},this.value)">${schema.Contributions.stage.map(s=>`<option ${s===row.stage?'selected':''}>${s}</option>`).join('')}</select>`;
}
function workViews(){
  return `<div class="links switches">${['List','Board','Timeline'].map(v=>`<button aria-pressed="${v===boardMode}" onclick="boardMode='${v}';render();restoreFocus('.switches [aria-pressed=true]')">${v}</button>`).join('')}</div>`;
}
function workPanel(rows){
  if(boardMode==='Timeline'){
    const log=rows.flatMap(({o,i})=>{
      const entries=stageHistory(o);
      if(!entries.length) entries.push({stage:o.stage,day:o.last||o.opened||''});
      return entries.reverse().map(e=>({...e,i,title:o.title}));
    }).sort((a,b)=>b.day.localeCompare(a.day));
    return '<section class="panel timeline"><h3>Recorded stage changes</h3>'+log.map(r=>`<button data-edit-row="${r.i}">${date(r.day)||'Undated'} · ${esc(r.title)} → ${esc(r.stage)}</button>`).join('')+'</section>';
  }
  return '<p class="sub">Drag cards between columns or use the stage menu. Drop in Done to mark work completed. Choose Merged for a merged PR.</p><div class="kanban">'+
    Object.entries(ui.lanes).map(([lane,stages])=>{
      const cards=rows.filter(({o})=>stages.includes(o.stage)||(!schema.Contributions.stage.includes(o.stage)&&lane==='Investigating'));
      return `<section data-lane="${lane}" ondragover="event.preventDefault();this.classList.add('over')" ondragleave="this.classList.remove('over')" ondrop="dropWork(event,this)">
      <h3>${lane} · ${cards.length}</h3>${cards.map(({o,i})=>{
        const days=Math.floor((Date.parse(today())-Date.parse(o.last||o.opened))/86400000);
        return `<article draggable="true" ondragstart="startWork(event,${i})" ondragend="draggedWork=null">
          <small>${esc(o.org||'Independent')}</small><h3>${esc(o.title)}</h3>
          <small>CI · ${esc(o.ci||'Unchecked')} ${days>=0?' · '+days+'d since activity':''}</small>
          ${o.date?`<span class="pill ${due(o)?'warn':''}">Follow up · ${date(o.date)}</span>`:''}
          ${stageMenu(i)}${quickFields(i)}<div class="links"><button data-edit-row="${i}">Edit</button>${link(o.pr||o.issue,'Open')}</div></article>`;
      }).join('')}</section>`;
    }).join('')+'</div>';
}
// WebKit can strip custom drag payloads. Only accept a drag started on this board.
let draggedWork=null;
function startWork(event,i){
  draggedWork=data.Contributions[i];
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain','OS Buddy contribution');
}
function dropWork(event,node){
  event.preventDefault();
  node.classList.remove('over');
  const index=data.Contributions.indexOf(draggedWork);
  draggedWork=null;
  if(index<0)return;
  const stages=ui.lanes[node.dataset.lane];
  if(stages.includes(data.Contributions[index].stage))return;
  stageChange(index,node.dataset.lane==='Done'?'Completed':stages[0]);
}
