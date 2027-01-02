// Run in a temporary browser profile. No external API calls or user data.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const engines=require('playwright');
async function run(){
 const engine=process.env.OSB_BROWSER||'chromium';
 const b=await engines[engine].launch(engine==='chromium'?{channel:'chrome'}:{});
 try{
  const ctx=await b.newContext({timezoneId:'Asia/Kolkata',reducedMotion:'reduce'});
  const p=await ctx.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
  p.setDefaultTimeout(12000);
  await p.goto(url);await p.locator('.shared').waitFor();
  assert.equal(await p.evaluate(()=>localDay('2027-02-16T23:59:00Z')),'2027-02-17');
  assert.equal(await p.evaluate(()=>localDay('2027-02-16')),'2027-02-16');
  assert.deepEqual(await p.evaluate(()=>{
    const row=(uid,hours)=>({uid,day:'2026-01-01',work:'Test',hours});
    const one={...data,sessions:[row('a',18)]}, two={...data,sessions:[row('b',12)]};
    const merged=reconcile(data,one,two);
    let rejected=false;
    try{validateSnapshot(merged);}catch{rejected=true;}
    return [valid(one),valid(two),valid(merged),rejected,valid({...one,sessions:[row('a',12),row('b',12)]}),
      valid({...one,sessions:[row('a',12),{...row('b',16),day:'2026-01-02'}]})];
  }),[true,true,false,true,true,true]);
  assert.deepEqual(await p.evaluate(()=>{
    const old=cycle.current;
    try{
      cycle.current=2031;group='listed';
      const list=selectOrgs([old,2031].map(year=>({o:{title:'Fixture',verified:'Listed for GSoC '+year}})));
      return [list.length,list[0].o.verified,controls().includes('Marked listed for 2031')];
    }finally{cycle.current=old;group='';}
  }),[1,'Listed for GSoC 2031',true]);
  assert.deepEqual(await p.evaluate(()=>{
    const roster='2026-12-01T00:00:00Z';
    return ['2026-01-01',null,'2026-12-02'].map(checked=>monitorLabel({kind:'event',status:'review',checked},roster).includes('(stale)'));
  }),[true,true,false]);
  assert.deepEqual(await p.evaluate(()=>{
    const original=download, originalWriter=exportCSV, copies=[];
    try{
      download=(name,body,type)=>copies.push({name,body,type});
      const input=[['=x','  +x','@x','-1','a"b,c','line\nbreak',null]];
      const expected="\ufeff\"'=x\",\"'  +x\",\"'@x\",\"'-1\",\"a\"\"b,c\",\"line\nbreak\",\"\"";
      exportCSV=(name,rows)=>originalWriter(name,input);
      go('Dashboard');csv();
      go('Organizations');csv();
      go('Calendar');$('past').checked=true;showCalendar();csv();
      go('Progress');csv();
      go('Contacts');csv();
      exportComparison();
      return [copies.length,copies.every(c=>c.body===expected&&c.type==='text/csv;charset=utf-8')];
    }finally{download=original;exportCSV=originalWriter;go('Dashboard');}
  }),[6,true]);
  await p.evaluate(async()=>{data.Contributions=['A','B','C'].map(title=>({title,stage:'In progress'}));await persist();go('Contributions')});
  const second=await ctx.newPage();await second.goto(url);await second.locator('.shared').waitFor();
  await second.evaluate(async()=>{data.Contributions.shift();await persist()});
  await p.click('#theme');await p.evaluate(()=>writePending);
  assert.deepEqual(await p.locator('article h3').allTextContents(),['B','C']);
  await p.locator('article').first().getByText('Edit',{exact:true}).click();
  assert.equal(await p.inputValue('[name=title]'),'B');
  await p.keyboard.press('Escape');
  await second.close();
  assert.deepEqual(await p.evaluate(()=>{
    go('Organizations');group='repeat';query='nothing';render();
    [...$('view').querySelectorAll('button')].find(b=>b.textContent==='Clear filters').click();
    return [query,group,document.activeElement.id];
  }),['','','search']);
  for(const index of [0,1]){
    assert.equal(await p.evaluate(index=>{
      const d=structuredClone(data), uid='Contacts-'+index;
      d.Contacts=[{title:'missing'}];
      d.Contacts.splice(1-index,0,{uid,title:'existing'});
      return valid(prepare(d)) && d.Contacts[1-index].uid===uid && d.Contacts[index].uid!==uid;
    },index),true);
  }
  assert.deepEqual(await p.evaluate(async()=>{
    go('Contributions',-1);
    const f=$('form');
    f.elements.title.value='one';
    f.elements.title.dispatchEvent(new Event('input',{bubbles:true}));
    f.requestSubmit();data.dark=!data.dark;await persist();
    return [drafts.size,data.Contributions.length];
  }),[0,3]);
  await p.evaluate(async()=>{
    data.Applications=['One','Two','Three'].map(title=>({title,problem:title}));
    await persist();go('Proposals');
    $('draftSelect').value='1';$('draftSelect').onchange();$('problem').focus();
  });
  const peer=await ctx.newPage();
  for(const remaining of [2,1]){
    await peer.goto(url);await peer.locator('.shared').waitFor();
    await peer.evaluate(async()=>{data.Applications.shift();await persist()});
    assert.deepEqual(await p.evaluate(async()=>{
      data.dark=!data.dark;await persist();
      return [data.Applications.length,$('problem')?.value||'', $('draftSelect').selectedIndex];
    }),remaining===2?[2,'Two',0]:[1,'',-1]);
  }
  await peer.close();
  for(const i of [0,1]){
    await p.evaluate(i=>related('gs',i,'Contributions'),i);
    assert.equal(await p.inputValue('[name=title]'),'');
    await p.fill('[name=title]','Draft '+i);
    await p.keyboard.press('Escape');
    await p.getByText('Save draft',{exact:true}).click();
  }
  await p.evaluate(()=>related('gs',0,'Contributions'));
  assert.equal(await p.inputValue('[name=title]'),'Draft 0');
  await p.keyboard.press('Escape');await p.getByText('Save draft',{exact:true}).click();
  assert.deepEqual(await p.evaluate(async()=>{
    const original=transact,prior=structuredClone(data);
    try{transact=async()=>{throw Error('Quota')};await replacePlanner({...prior,goal:9});return [];}
    catch{return [drafts.size,equal(data,prior)]}finally{transact=original;}
  }),[2,true]);
  await p.evaluate(()=>sessionStorage.setItem(draftStore, JSON.stringify([...drafts,['bad',{}],null])));
  await p.reload();await p.locator('.shared').waitFor();
  assert.equal(await p.evaluate(()=>{manageDrafts();$('sheet').close();return drafts.size}),2);
  assert.deepEqual(await p.evaluate(async()=>{
    let prompt='';
    const oldConfirm=window.confirm;
    const input={files:[new Blob([JSON.stringify(data)])],value:'fixture'};
    try{
      window.confirm=message=>{prompt=message;return false;};
      await restore(input);
      return [prompt.includes('unfinished drafts'),drafts.size,input.value];
    }finally{window.confirm=oldConfirm;}
  }),[true,2,'']);
  assert.deepEqual(await p.evaluate(async()=>{
    const old=transact, before=structuredClone(data);
    try{
      transact=async()=>{throw Error('Storage failure')};
      data.dark=!data.dark;
      const request=save();
      announce('Unexpected success');
      const ok=await request;
      return [ok,storageBlocked,$('messages').textContent.includes('Unexpected success')];
    }finally{transact=old;storageBlocked=false;data=before;await persist();}
  }),[false,true,false]);
  const result=await p.evaluate(async()=>{
    data.sessions=Array.from({length:contract.maxRows},(_,i)=>({uid:'s'+i,day:shifted('2025-12-01',-Math.floor(i/4)),work:'Test',hours:.25}));
    await persist();go('Progress');
    const visible=$('sessions').querySelectorAll('button').length;
    $('duration').value='1';$('work').value='final';$('logForm').requestSubmit();
    const length=data.sessions.length;
    data.sessions.push({...data.sessions[0],uid:'overflow'});
    const failed=persist();
    announce('Unexpected success');
    const saved=await failed;
    return [length,visible<=27,saved,valid(data),$('messages').textContent.includes('Unexpected success')];
  });
  assert.deepEqual(result,[10000,true,false,true,false]);
  await p.reload();await p.locator('.shared').waitFor();
  assert.deepEqual(await p.evaluate(()=>[storageBlocked,data.sessions.length]),[false,10000]);
  await p.evaluate(async()=>{await transact(store=>store.put('invalid test snapshot',key));});
  await p.reload();await p.locator('#versions button').first().waitFor();
  assert.equal(await p.evaluate(()=>storageBlocked),true);
  const recovery=p.waitForEvent('download');
  await p.getByRole('button',{name:'Export stored copy as-is'}).click();
  await recovery;
  assert.equal(await p.evaluate(()=>localStorage.getItem(key+'.backup')),null);
  assert.deepEqual(errors,[]);
  console.log(engine+' persistence regression checks passed');
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
