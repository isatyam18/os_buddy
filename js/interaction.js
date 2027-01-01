// History contains only opaque IDs. Filters and private search terms remain in memory.
const visits=new Map(), lastView=new Map();
let visit=0, seq=0, restoring=false, exploreState=null, recent=[], layout=matchMedia('(max-width:650px)').matches?'compact':'grid',boardMode='List';
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const systemDark=matchMedia('(prefers-color-scheme: dark)');
history.scrollRestoration='manual';
function resetContext(){
  selectedApplicationId=null;
  drafts.clear();syncDrafts();sessionPage=0;
  workView={};comparisonLoaded=false;boardMode='List';layout=matchMedia('(max-width:650px)').matches?'compact':'grid';draggedWork=null;
  $('global').value='';closeSearch();
  phrase=query=group=subset=filter=fundingFilter='';page=0;
  visits.clear(); lastView.clear(); exploreState=null; compared=[]; recent=[];
  $('messages').replaceChildren(); $('failures').replaceChildren();
}
function captureVisit(){
  if(tab==='Explore' && $('topicPick')) rememberExplore();
  const entry={tab,phrase,subset,by,order,query,group,page,filter,fundingFilter,y:scrollY,
    explore:exploreState,boardMode,workView:{...workView},programFilter:$('programFilters')?.querySelector('[aria-pressed=true]')?.dataset.filter};
  visits.set(visit,entry);
  if(visits.size>100)visits.delete(visits.keys().next().value);
  lastView.set(tab,entry);
}
function navigate(t,i,entry){
  if(![...tabs,...workspaceTabs,...routeKeys,'Dashboard','Explore','Calendar','GitHub'].includes(t))return;
  closeMenu();
  if($('sheet').open) $('sheet').close();
  if($('editor').open){
    if(drafts.has(draftId))return requestClose(()=>navigate(t,i,entry));
    $('editor').close();
  }
  if(!restoring){
    captureVisit();
    if(!openingLink) {
      visit=++seq;
      history.pushState({osb:visit},'',location.href.split('#')[0]);
    }
  }
  const saved=entry||lastView.get(t);
  phrase=saved?.phrase||''; subset=saved?.subset||''; by=saved?.by||'rank';
  order=saved?.order||'priority'; query=saved?.query||''; group=saved?.group||'';
  page=saved?.page||0; filter=saved?.filter||''; fundingFilter=saved?.fundingFilter||'';
  if(t==='Explore') exploreState=saved?.explore??exploreState;
  if(t==='Contributions'){
    if(saved?.workView)workView={...saved.workView};
    if(!saved&&data.workView){workView={...data.workView};filter=workView.filter||'';}
    boardMode=saved?.boardMode||data.workView?.boardMode||boardMode;
  }
  tab=t;
  closeSearch();
  $('global').value='';
  render();
  if(t==='Dashboard' && saved?.programFilter) filterPrograms(saved.programFilter);
  const y=entry?.y??(t==='Explore'?saved?.y:0);
  window.scrollTo(0,y||0);
  $('view').focus({preventScroll:true});
  if(!motion.matches&&!data.still)$('view').animate([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
  if(i!=null)edit(i);
}
window.addEventListener('popstate',e=>{
  if(location.hash.startsWith('#project='))return;
  if($('editor').open&&drafts.has(draftId)){
    history.pushState({osb:visit},'',location.href.split('#')[0]);
    requestClose(()=>history.back());return;
  }
  captureVisit();
  visit=e.state?.osb??0;
  const entry=visits.get(visit);
  restoring=true;
  try{navigate(entry?.tab||'Dashboard',null,entry);}finally{restoring=false;}
});
function panel(title,html,kind=''){
  const d=$('sheet');
  $('sheetTitle').textContent=title;
  $('sheetBody').onclick=null;
  $('sheetBody').innerHTML=html;
  d.className=kind;
  if(!d.open)d.showModal();
  d.scrollTop=0;
}
function quickAdd(){
  panel('Quick add',['Contributions','Applications','Contacts','Plan'].map((t,i)=>
    `<button onclick="go('${t}',-1)">${icon(t)} ${['Contribution','Application','Contact','Milestone'][i]}</button>`
  ).join('')+'<button onclick="go(\'Progress\');$(\'duration\').focus()">Log hours</button>','quick-add');
}
function appearance(){
  panel('Appearance',`<label>Theme<select id="palette"><option value="auto">System default</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <label><input id="still" type="checkbox"> Reduce motion</label>
    <p>Your device’s reduced motion setting always takes priority.</p>
    <button onclick="collapseRail()">Toggle sidebar labels</button>
    <button onclick="data.guided=true; persist();go('Dashboard')">Show contributor guide</button>`,'appearance');
  $('palette').value=data.dark===undefined?'auto':data.dark?'dark':'light';
  $('palette').onchange=e=>{
    if(e.target.value==='auto')delete data.dark;
    else data.dark=e.target.value==='dark';
    navigationSettings();persist();
  };
  $('still').checked=!!data.still;
  $('still').onchange=e=>{data.still=e.target.checked;navigationSettings();persist();};
}
function collapseRail(){
  data.collapsed=!data.collapsed; navigationSettings();persist();
}
systemDark.onchange=()=>navigationSettings();
function notify(message,undo,error=false,celebrate=false){
  const region=$(error?'failures':'messages'),node=document.createElement('div');
  node.className='toast'+(celebrate&&data.setup?.celebrate!==false?' celebrate':'');
  const text=document.createElement('span');
  text.textContent=message;node.append(text);
  if(undo){
    const action=document.createElement('button');
    action.textContent='Undo';action.onclick=()=>{node.remove();undo();};node.append(action);
  }
  const close=document.createElement('button');
  close.textContent='×';close.setAttribute('aria-label','Dismiss notification');
  close.onclick=()=>node.remove();node.append(close);region.replaceChildren(node);
  if(!error){
    function expire(){
      if(node.isConnected && node.matches(':hover,:focus-within'))setTimeout(expire,1500);
      else node.remove();
    }
    setTimeout(expire,undo?9500:4200);
  }
}
function announce(message,undo,celebrate=false){
  const version=plannerEpoch;
  lastSave.then(ok=>{
    if(version!==plannerEpoch||storageBlocked||!ok)return;
    notify(message,undo,false,celebrate);
  });
}
function restoreFocus(selector){
  const node=document.querySelector(selector);
  if(node)node.focus({preventScroll:true});
}
function flipPage(delta){
  page+=delta;render();
  const bar=document.querySelector('.pager');
  bar?.scrollIntoView({block:'start'});
  bar?.focus({preventScroll:true});
}
function countUp(node,value){
  if(!value||motion.matches||data.still)return;
  const start=performance.now();
  function tick(t){
    if(!node.isConnected)return;
    const fraction=Math.min(1,Math.max(0,(t-start)/420));
    node.textContent=Math.round(value*(1-(1-fraction)**3));
    if(fraction<1)requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
