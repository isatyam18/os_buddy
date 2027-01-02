// Personal search terms stay out of URLs.
let openingLink = false;
function openProjectLink() {
  const target = new URLSearchParams(location.hash.slice(1)).get('project');
  if (!target) return;
  const match = allMatches().find(({id,i}) => pickKey(id,i) === target);
  if (!match) { $('results').textContent = 'Project unavailable.'; return; }
  openingLink = true;
  try { openMatch(match.id,match.i); } finally { openingLink = false; }
}
window.addEventListener('hashchange',openProjectLink);
function navigationSettings() {
  const dark=data.dark??systemDark.matches;
  document.body.classList.toggle('dark',dark);
  document.body.classList.toggle('still',!!data.still);
  document.body.classList.toggle('collapsed',!!data.collapsed);
  $('collapse').textContent=data.collapsed?'›':'‹';
  $('collapse').setAttribute('aria-expanded',String(!data.collapsed));
  $('collapse').setAttribute('aria-label',data.collapsed?'Expand sidebar':'Collapse sidebar');
  $('storage').querySelector('summary').title='Storage and backup details';
  $('theme').innerHTML=icon(dark?'sun':'moon');
  $('theme').title=dark?'Light mode':'Dark mode';
  $('theme').setAttribute('aria-label',$('theme').title);
  $('mode').textContent = data.simple ? 'Advanced view' : 'Beginner view';
  let backup;
  if (!privateMode) try {backup = localStorage.getItem(key+'.backup');} catch {}
  $('storageNotice').textContent = privateMode ? 'Memory only · existing server cookies still apply.' :
    (storageBlocked ? 'Storage blocked. ' : 'Unencrypted browser storage. ') +
    (backup ? 'Last backup requested '+new Date(backup).toLocaleString()+'.' : 'No backup recorded.');
}
$('theme').onclick = () => {data.dark=!document.body.classList.contains('dark'); navigationSettings(); persist();};
$('mode').onclick = () => {data.simple=!data.simple; navigationSettings(); renderNavigation(); persist();};
function closeSearch(){
  $('global').setAttribute('aria-expanded','false');
  $('global').removeAttribute('aria-activedescendant');
  $('results').replaceChildren();
}
$('global').oninput = function () {
  const q=this.value.trim().toLowerCase(), out=$('results');
  closeSearch();
  if (!q) return;
  this.setAttribute('aria-expanded','true');
  function result(label,action) {
    if(out.childElementCount>=12)return;
    const pos=label.toLowerCase().indexOf(q);
    if(pos<0)return;
    const b=document.createElement('button');
    const mark=document.createElement('mark');
    mark.textContent=label.slice(pos,pos+q.length);
    b.append(document.createTextNode(label.slice(0,pos)),mark,document.createTextNode(label.slice(pos+q.length)));
    b.id='option-'+out.childElementCount;
    b.setAttribute('role','option');b.tabIndex=-1;
    b.setAttribute('aria-selected','false');
    b.onclick=action;
    out.append(b);
  }
  for(const name of ui.pages)result('Page · '+name+(name==='Organizations'?' / Directory':''),()=>go(name));
  for(const [label,fn] of [['Log contribution',()=>go('Contributions',-1)],['Add session',()=>{go('Progress');$('duration').focus();}],['Export backup',openBackups],['Preferences',()=>{go('Dashboard');personalize();}],['Data and methodology',()=>{closeSearch();transparency();}]])result('Action · '+label,fn);
  for(const i of recent)result('Recent · '+choices[i].name,()=>openMatch(choices[i].id,choices[i].index));
  for(const [k,r] of Object.entries(routes)) result(r[0]+' · '+r[1],()=>go(k));
  for(const t of tabs.filter(t=>t!=='Organizations')) data[t].forEach((o,i)=>result(t+' · '+o.title,()=>go(t,i)));
  for(const c of choices) result(c.name+' · '+routes[c.id][0],()=>openMatch(c.id,c.index));
  data.Organizations.forEach((o,i)=>result('Directory · '+o.title,()=>go('Organizations',i)));
  if(!out.childElementCount&&q.length>=4&&q.length<60){
    const near=w=>{
      w=w.toLowerCase();
      if(Math.abs(w.length-q.length)>1)return false;
      let i=0;while(i<w.length&&w[i]===q[i])i++;
      return w.slice(i+1)===q.slice(i+1)||w.slice(i+1)===q.slice(i)||w.slice(i)===q.slice(i+1)||w.slice(i,i+2).split('').reverse().join('')+w.slice(i+2)===q.slice(i);
    };
    const names=ui.pages.find(near),item=choices.find(c=>near(c.name));
    if(names)result(q+' → '+names,()=>go(names));
    else if(item)result(q+' → '+item.name,()=>openMatch(item.id,item.index));
  }
  if(!out.childElementCount)out.textContent='No matches. Try a project, page or action such as Log contribution.';
};

function icon(id) {
  return '<svg class="icon" aria-hidden="true"><use href="#i-'+id+'"/></svg>';
}
function renderNavigation() {
  [...$('dock').children].forEach((b,i)=>{
    if(['Dashboard','Explore',null,'Contributions'][i]===tab)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  const groups = {
    Discover:['Dashboard','Explore','Organizations','Programs','Calendar'],
    Workspace:['Plan','Contributions','Applications','Proposals','Contacts','Progress'],
    Tools:['GitHub','Activity','Community','Sync']
  };
  const names={Organizations:'Directory',Programs:'Program tracker'};
  const current=Object.hasOwn(routes,tab)?'Programs':tab;
  $('nav').innerHTML=Object.entries(groups).map(([title,items])=>{
    const visible=items.filter(t=>!data.simple || ['Dashboard','Explore','Calendar','Plan','Contributions',current].includes(t));
    if (!visible.length) return '';
    return '<span>'+title+'</span>'+visible.map(t=>
      '<button title="'+(names[t]||t)+'" data-tab="'+t+'" '+(current===t?'class="on" aria-current="page"':'')+'>'+icon(t)+(names[t]||t)+'</button>'
    ).join('');
  }).join('');
  if(!localApp)for(const el of $('nav').querySelectorAll('button')){
    if(['Activity','Sync','GitHub'].includes(el.dataset.tab)){
      el.setAttribute('aria-label',el.textContent);
      el.dataset.limited=el.dataset.tab==='Activity'?'Local':'Limited';
      el.title+=' · '+el.dataset.limited;
      el.setAttribute('aria-description',el.title);
    }
  }
}
$('nav').onclick=e=>{
  const target=e.target.closest('button');
  if(target) go(target.dataset.tab);
};
function openBackups() {
  closeMenu();
  closeSearch();
  $('backups').showModal();
}
function closeMenu() {
  if ($('drawer').open) $('drawer').close();
}
$('openNav').onclick=()=>{
  $('drawer').append($('sidebar'));
  $('drawer').showModal();
};
$('drawer').onclose=()=> $('shell').before($('sidebar'));
$('closeNav').onclick=closeMenu;
$('drawer').onclick=e=>{if(e.target===$('drawer')) closeMenu();};
matchMedia('(min-width: 961px)').addEventListener('change',closeMenu);
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||document.querySelector('dialog[open]')) return;
  const finder=$('finder'),input=$('global');
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus();input.select();return;}
  if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input,select,textarea,[contenteditable]')){
    e.preventDefault(); input.focus();input.select();
  }
  if(e.key==='Escape'){
    $('storage').open=false;
    if(finder.contains(e.target)){input.value='';closeSearch();input.focus();}
  }
  if(finder.contains(e.target)){
    const items=[...$('results').children],active=items.findIndex(el=>el.getAttribute('aria-selected')==='true');
    if(e.key==='Tab')closeSearch();
    if(!items.length)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const next=e.key==='ArrowDown'?(active+1)%items.length:active<=0?items.length-1:active-1;
      items.forEach((x,i)=>x.setAttribute('aria-selected',String(i===next)));
      input.setAttribute('aria-activedescendant',items[next].id);
      items[next].scrollIntoView({block:'nearest'});
    }
    if(e.key==='Enter' && e.target===input) items[Math.max(0,active)].click();
  }
});
document.addEventListener('click',e=>{
  if(!$('storage').contains(e.target)) $('storage').open=false;
  if(!$('finder').contains(e.target))closeSearch();
});
$('global').onfocus=()=> $('global').oninput();
