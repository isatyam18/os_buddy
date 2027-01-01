// Deterministic synthetic data. The timings are diagnostics, not service guarantees.
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
  const p=await b.newPage({reducedMotion:'reduce'});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?private=1');
  await p.locator('.shared').waitFor();
  for(const count of [100,1000,5000,10000]){
   const sample=await p.evaluate(count=>{
     data.Contributions=Array.from({length:count},(_,i)=>({title:'Synthetic '+i,uid:'r'+i,stage:'In progress',org:'Example'}));
     data.sessions=Array.from({length:count},(_,i)=>({day:shifted('2026-01-01',-Math.floor(i/4)),hours:.5,work:'Example',uid:'s'+i}));
     const results={count};
     for(const screen of ['Contributions','Dashboard','Progress']){
       const start=performance.now();go(screen);void document.body.offsetHeight;
       results[screen]=Math.round(performance.now()-start);
       if(screen==='Contributions')results.rendered=document.querySelectorAll('article').length;
     }
     return results;
   },count);
   assert.ok(sample.rendered<=24&&sample.rendered>0);
   console.log(sample);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
