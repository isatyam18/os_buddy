// Run against an extracted, reviewed blank ZIP in an isolated browser context.
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('playwright');

async function run() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({
      viewport:{width:360,height:780},isMobile:true,hasTouch:true,reducedMotion:'reduce'
    });
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.goto(pathToFileURL(path.resolve(process.argv[2],'index.html')).href);
    const button = name=>page.getByRole('button',{name,exact:true});
    await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>emptyEdition),true);
    await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    async function audit(){
      const issues = await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity)
          .map(a=>a.finished.catch(()=>{})));
        const result = await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});
        return result.violations.map(v=>[v.id,v.nodes[0].target]);
      });
      assert.deepEqual(issues,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await audit();
    await button('Tracker').tap();
    await button('+ Add contribution').tap();
    await page.getByRole('dialog',{name:'Edit tracker entry'}).waitFor();
    const title = page.getByRole('textbox',{name:'Issue or change'});
    await title.fill('Synthetic mobile test');
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(()=>document.activeElement.closest('#editor')!==null));
    await audit();
    await button('Save entry').tap();
    assert.ok(await page.evaluate(()=>writePending));
    await page.reload();
    await button('Tracker').tap();
    await page.getByText('Synthetic mobile test',{exact:true}).first().waitFor();
    assert.deepEqual(errors,[]);
    console.log('Blank archive touch, accessible names, keyboard focus, axe and persistence passed');
  } finally {
    await browser.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
