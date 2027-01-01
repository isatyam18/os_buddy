// Synthetic UI tests in a fresh browser context. No external requests.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const engines = require('playwright');
async function run(){
  const engine=process.env.OSB_BROWSER||'chromium';
  const browser=await engines[engine].launch(engine==='chromium'?{channel:'chrome'}:{});
  try{
    const p=await browser.newPage({reducedMotion:'reduce',colorScheme:'light'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    await p.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    await p.locator('.shared').waitFor();
    const goTo=t=>p.evaluate(t=>go(t),t);
    const click=name=>p.getByRole('button',{name,exact:true}).first().click();
    if(engine==='chromium')await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    async function audit(){
      if(engine!=='chromium')return;
      const issues=await p.evaluate(async()=> (await axe.run(document,{
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}
      })).violations.map(v=>[tab,v.id,v.nodes[0].target]));
      assert.deepEqual(issues,[]);
    }
    await audit();
    await p.click('#collapse');
    await p.locator('body.collapsed').waitFor();
    await p.click('#collapse');
    await p.click('#appearance');
    await p.selectOption('#palette','dark');
    await p.check('#still');
    await p.keyboard.press('Escape');
    await p.locator('body.still.dark').waitFor();
    await audit();
    await goTo('Explore');
    await p.fill('#skillSearch','Python');
    await p.check('.chips input[value="Python"]');
    await click('Compact list');
    await p.locator('.compact article').first().waitFor();
    await click('Save');
    assert.equal(await p.evaluate(()=>document.activeElement.hasAttribute('data-choice')),true);
    await click('Compare');await click('Compare');
    await click('View comparison');
    assert.equal(await p.locator('#comparison[open] thead th').count(),3);
    await audit();
    await p.keyboard.press('Escape');
    const oldY=await p.evaluate(()=>scrollY);
    await click('Preview');
    await click('Full evidence');
    await p.goBack();
    await p.locator('#topicPick').waitFor();
    assert.equal(await p.isChecked('.chips input[value="Python"]'),true);
    assert.ok(Math.abs(await p.evaluate(()=>scrollY)-oldY)<5);
    await p.goForward();
    await p.locator('#historySearch').waitFor();
    await goTo('Contributions');
    await click('Create entry');
    await p.fill('[name=title]','Synthetic task');
    await click('Save entry');
    await click('Board');
    await p.selectOption('[data-stage]','Merged');
    await p.locator('#failures .toast').waitFor();
    assert.notEqual(await p.inputValue('[data-stage]'),'Merged');
    await p.click('#failures button');
    await p.selectOption('[data-stage]','In progress');
    await p.locator('#messages').getByText(/In progress/).waitFor();
    await click('Undo');
    assert.equal(await p.inputValue('[data-stage]'),'Investigating');
    await p.dragAndDrop('.kanban article','[data-lane="Review"]',{sourcePosition:{x:8,y:8}});
    await p.locator('[data-lane="Review"] article').waitFor();
    await audit();
    await click('Timeline');
    await p.locator('.timeline button').filter({hasText:'In review'}).waitFor();
    await goTo('Dashboard');
    await p.locator('.mission').waitFor();
    await audit();
    await goTo('Progress');
    await click('Show months');
    assert.equal(await p.locator('.weeks button').count(),8);
    await click('Show weeks');
    await p.locator('.weeks button').last().click();
    assert.match(await p.innerText('#weekInfo'),/0 h/);
    await audit();
    await p.setViewportSize({width:375,height:810});
    await p.locator('#dock button').nth(1).click();
    await click('Filters');
    await p.selectOption('#programPick','gs');
    await p.click('#applyFilters');
    await p.locator('#filterHome #programPick').waitFor({state:'attached'});
    assert.equal(await p.inputValue('#programPick'),'gs');
    await audit();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log(engine+' experience checks passed');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
