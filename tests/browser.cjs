// Optional browser smoke test. Only synthetic records in a fresh browser profile.
const engines = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');

async function run() {
  const engine = process.env.OSB_BROWSER || 'chromium';
  const browser = await engines[engine].launch(engine === 'chromium' ? { channel: 'chrome', args: ['--disable-gpu'] } : {});
  try {
    const context = await browser.newContext();
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const messages = [];
    p.on('dialog', async (d) => {
      messages.push(d.message());
      await d.accept();
    });
    const click = async (name) => {
      const button = p.getByRole('button', { name, exact: true }).first();
      if (await p.locator('#openNav').isVisible() &&
          await p.locator('#sidebar button').evaluateAll((nodes,label)=>nodes.some(n=>n.textContent.trim()===label),name) &&
          !await p.locator('#drawer').isVisible()) await p.locator('#openNav').click();
      await button.click();
    };
    const fill = (k, v) => p.fill('[name=' + k + ']', v);
    const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../index.html')).href;
    if (process.argv[2] && !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url))
      throw Error('Expected a local test server');
    await p.goto(url);
    await p.locator('.shared').waitFor();
    assert.deepEqual(await p.evaluate(() => {
      const fixture=structuredClone(data);
      fixture.picks=['gs-1','gs-99999'];
      const gs=fixture.Programs.find(p=>p.programId==='gs');
      gs.officialDate='2027-03-11';
      gs.date='2027-03-12';
      const copy=prepare(fixture);
      const row=historyData.gs.shift();
      const name=historyData.gs.find((o,i)=>copy.picks.includes(pickKey('gs',i))).name;
      historyData.gs.unshift(row);
      return [name,copy.picks[1],gs.date,gs.reminder,gs.previousDeadline,
        valid({...data,sessions:[{work:'x',day:'2027-02-30',hours:2}]}),
        valid({...data,Contacts:Array(10001).fill({title:'x'})}),
        valid({...data,version:99})];
    }),['AboutCode','gs-99999','2027-03-30','2027-03-12','2027-03-11',false,false,false]);
    await p.keyboard.press('/');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'global');
    await p.keyboard.type('AboutCode');
    await p.keyboard.press('ArrowDown');
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-activedescendant')),'option-0');
    await p.keyboard.press('Escape');
    await click('3+ years');
    assert.equal(await p.locator('.route:visible').count(),8);
    await click('Mixed funding');
    assert.equal(await p.locator('.route:visible').count(),4);
    await click('All programs');
    await click('Dark mode');
    await click('Light mode');
    await click('Beginner view');
    await click('Advanced view');
    await p.fill('#global','AboutCode');
    await p.locator('#global').press('Enter');
    await p.locator('.match .project a').filter({hasText:'Project link'}).first().click();
    await p.waitForFunction(()=>location.hash.startsWith('#project='));
    await click('Dashboard');
    await p.locator('.shared').waitFor();
    assert.equal(await p.locator('.route').count(), 14);
    assert.equal(await p.locator('.route a').filter({hasText:'Conditional stipend'}).count(),1);
    assert.equal(await p.locator('.route a').filter({hasText:'No cash terms published'}).count(),2);
    assert.equal(await p.locator('.route a').filter({hasText:'Competition prizes'}).count(),1);
    assert.equal(await p.locator('.route').filter({hasText:'Automatic source check unavailable'}).count(),0);
    assert.equal(await p.locator('.shared-list button').count(), 6);
    await click('Explore');
    await p.getByLabel('Python', { exact: true }).check();
    await p.selectOption('#paidPick', '100');
    await click('Remember preferences');
    await click('Compare');
    await click('Compare');
    assert.equal(await p.locator('.compare-scroll thead th').count(), 3);
    await p.setViewportSize({ width: 375, height: 800 });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
    await p.evaluate(()=>writePending);
    await p.reload();
    await click('Explore');
    assert.ok(await p.getByLabel('Python', { exact: true }).isChecked());
    await click('Reset filters');
    await p.fill('#topicPick', 'Meshery');
    await click('Find issues');
    assert.equal(await p.locator('#target').inputValue(), 'meshery/meshery');
    if (process.argv[2]) {
      await p.route('**/api/github', (route) => {
        const q = route.request().postDataJSON();
        const item = {
          org: q.target,
          title: 'Synthetic issue',
          issue: 'https://github.com/meshery/meshery/issues/1',
          labels: ['<img src=x>'],
          stage: 'Investigating',
          last: '2026-12-25',
          comments: 1,
        };
        const pr = {
          org: 'sample/repo',
          title: 'Synthetic pull request',
          pr: 'https://github.com/sample/repo/pull/2',
          last: '2026-12-25',
          opened: '2026-12-12',
          stage: 'In review',
          comments: 1,
        };
        return route.fulfill({
          json: { total: 1, partial: false, items: [q.kind === 'prs' ? pr : item] },
        });
      });
      await click('Search GitHub');
      await click('Track issue');
      await click('Edit');
      await click('Delete');
      for (let i = 0; i < 2; i++) {
        await click('GitHub');
        await p.fill('#target', 'dev-test');
        await click('Search GitHub');
        await click('Import or update 1 PRs');
        assert.equal(await p.locator('article h3').count(), 1);
        await click('Edit');
        if (!i) {
          await fill('notes', 'retain this');
          await click('Save entry');
        } else {
          assert.equal(await p.inputValue('[name=notes]'), 'retain this');
          await click('Delete');
        }
      }
    } else {
      await click('Search GitHub');
      assert.equal(await p.locator('#lookupResults a').count(), 1);
    }
    await click('Calendar');
    await p.check('#past');
    const calendar = p.waitForEvent('download');
    await click('Download calendar (.ics)');
    const ics = fs.readFileSync(await (await calendar).path(), 'utf8');
    assert.ok(ics.includes('DTSTART:20270330T180000Z') && ics.includes('DTSTART;VALUE=DATE:20270114'));
    assert.equal(ics.match(/BEGIN:VEVENT/g).length, 12);
    await p.setViewportSize({ width: 1280, height: 800 });
    await click('Dashboard');
    await click('Open GNOME Foundation in Outreachy');
    assert.equal(await p.locator('.match h3').innerText(), 'GNOME');
    await click('Save');
    await p.evaluate(()=>writePending);
    await p.reload();
    assert.equal(await p.locator('.stats b').nth(2).innerText(), '1');
    await click('Open CNCF LFX →');
    await p.selectOption('[aria-label="History filter"]','research');
    assert.equal(await p.locator('.match').count(),5);
    await p.selectOption('[aria-label="Switch program"]','gs');
    assert.equal(await p.locator('#view h1').innerText(),'GSoC');
    await p.selectOption('[aria-label="Switch program"]','cncf');
    assert.equal(await p.inputValue('[aria-label="History filter"]'),'research');
    await p.selectOption('[aria-label="History filter"]','');
    const top = await p.locator('.match h3').first().innerText();
    const badge = await p.locator('.grade strong').first().innerText();
    assert.match(badge, /^#1 /);
    await p.fill('#historySearch', top);
    assert.equal(await p.locator('.grade strong').first().innerText(), badge);
    await p.fill('#historySearch', '');
    for (const value of ['merge', 'competition', 'funding', 'response', 'capacity', 'az', 'rank']) {
      await p.selectOption('[aria-label="Program sort"]', value);
      assert.equal(await p.locator('.match').count(), 12);
    }
    await click('Next');
    assert.equal(await p.locator('.match').count(), 6);
    const download = p.waitForEvent('download');
    await click('Export matches');
    const file = await download;
    const csv = require('node:fs').readFileSync(await file.path(), 'utf8');
    assert.equal(csv.split('\n').length, 19);
    assert.match(csv, /competition/);
    await p.fill('#historySearch', 'meshery');
    await click('Log work');
    assert.equal(await p.locator('[name=org]').inputValue(), 'Meshery / CNCF LFX');
    await fill('title', '<img src=x onerror=alert(1)>');
    await fill('pr', 'https://github.com/example/example/pull/1');
    await click('Save entry');
    assert.equal(await p.locator('article img').count(), 0);
    await p.route('https://api.github.com/**', (route) =>
      route.fulfill({
        json: {
          state: 'closed',
          merged_at: '2026-11-11',
          created_at: '2026-11-09',
          updated_at: '2026-11-11',
        },
      }),
    );
    await click('Refresh PR');
    await p
      .locator('article .pill')
      .filter({ hasText: /^Merged$/ })
      .waitFor();
    const saved = p.waitForEvent('download');
    await click('Backup & export');
    await click('Save backup');
    const backup = await (await saved).path();
    await click('Edit');
    await click('Delete');
    await p.setInputFiles('#fileInput', {
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    });
    await p.waitForFunction(() => !document.querySelector('#fileInput').value);
    assert.match(messages.at(-1), /valid planner/);
    await p.setInputFiles('#fileInput', backup);
    await p.locator('.shared').waitFor();
    await click('Contributions');
    assert.equal(await p.locator('article h3').innerText(), '<img src=x onerror=alert(1)>');
    await click('Directory');
    await p.selectOption('[aria-label=Directory]', 'repeat');
    await p.getByText(/128 matches/).first().waitFor();
    assert.equal(await p.getByText(/128 matches/).count(),2);
    await click('Dashboard');
    await p.setViewportSize({ width: 375, height: 800 });
    for (const label of await p.locator('.route button').allTextContents()) {
      await click(label);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375, label);
      await click('Dashboard');
    }
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
    await click('Progress');
    await p.fill('#duration', '1.5');
    await p.fill('#work', 'Test documentation');
    await click('Log session');
    assert.equal(await p.locator('#heat button').count(), 84);
    assert.match(await p.locator('#totals').innerText(), /1.5 \/ 7/);
    await click('Proposals');
    await click('New application');
    await fill('title', 'Synthetic idea');
    await fill('org', 'Example');
    await click('Save entry');
    await click('Proposals');
    await p.fill('#problem', 'Synthetic problem');
    await p.check('#eligible');
    await p.evaluate(()=>writePending);
    await p.reload();
    await click('Proposals');
    assert.equal(await p.inputValue('#problem'), 'Synthetic problem');
    assert.match(await p.innerText('#readiness'), /2 \/ 11/);
    const md = p.waitForEvent('download');
    await click('Download proposal');
    assert.match(fs.readFileSync(await (await md).path(), 'utf8'), /Synthetic problem/);
    await click('Log interaction');
    assert.equal(await p.inputValue('[name=org]'), 'Example');
    await fill('title', 'Example mentor');
    await click('Save entry');
    await click('Community');
    await p.fill('#alias', 'Reader');
    await click('Save profile');
    await p.fill('#communityOrg', 'Example');
    await p.fill('#sourceLink', 'https://example.org/');
    await p.fill('#correction', 'Example correction');
    await click('Save correction');
    const fullBackup = p.waitForEvent('download');
    await click('Backup & export');
    await click('Save backup');
    const snapshotPath = await (await fullBackup).path();
    await click('Remove correction');
    await p.setInputFiles('#fileInput', snapshotPath);
    await p.locator('.shared').waitFor();
    await click('Community');
    const proposal = p.waitForEvent('download');
    await click('Export correction');
    const correction = JSON.parse(fs.readFileSync(await (await proposal).path(), 'utf8'));
    assert.equal(correction.alias, 'Reader');
    assert(!JSON.stringify(correction).includes('Synthetic problem'));
    for (const name of ['Progress', 'Activity', 'Proposals', 'Community', 'Sync']) {
      await click(name);
      if (name === 'Community' && process.env.OSB_TEST_ROSTERS === '1') {
        const reports = p.locator('#updateSummary details');
        await reports.nth(13).waitFor();
        assert.equal(await reports.count(), 14);
        assert.equal(
          await p.locator('#updateSummary summary').filter({ hasText: 'Current' }).count(),
          3,
        );
        for (const item of await reports.all()) {
          await item.locator('summary').click();
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
        }
      }
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375, name);
    }
    if (process.argv[2]) {
      if (process.env.OSB_TEST_TEMP === '1') {
        await click('Create temporary profile');
        let release;
        const paused=new Promise(resolve=>{release=resolve});
        await p.route('**/api/snapshot',async route=>{
          const response=await route.fetch();
          if(route.request().method()==='POST') await paused;
          await route.fulfill({response});
        });
        const posted = p.waitForRequest(r=>r.url().endsWith('/api/snapshot') && r.method()==='POST');
        await click('Save to SQLite');
        await posted;
        await click('Dashboard');
        release();
        await p.waitForFunction(()=>data.syncBase?.revision===1);
        await p.unroute('**/api/snapshot');
        await click('Sync');
        await p.getByText(/Saved revision 1/).waitFor();
        const previousPanel = await p.locator('#connection').elementHandle();
        await click('Load saved snapshot');
        await p.waitForFunction((panel) => !panel.isConnected, previousPanel);
        await p.getByText(/Saved revision 1/).waitFor();
        // A delayed recovery must not replace edits made after leaving Sync.
        assert.equal(await p.evaluate(async()=>{
          const realApi=api, before=plannerEpoch;
          let release;
          const delayed=new Promise(resolve=>{release=resolve});
          try{
            api=async path=>path==='previous'?delayed:{connected:true,previous:true,...data.syncBase};
            await syncPanel();
            const recover=[...$('connection').querySelectorAll('button')]
              .find(b=>b.textContent==='Recover earlier revision');
            const request=recover.onclick();
            go('Dashboard');
            release({planner:structuredClone(data)});
            await request;
            return plannerEpoch===before;
          }finally{api=realApi}
        }),true);
        await p.route('**/api/snapshot', async (route) => {
          const response = await route.fetch();
          const status = await response.json();
          await route.fulfill({ json: { ...status, revision: status.revision + 1 } });
        });
        await click('Sync');
        await p.getByText(/newer server data/).waitFor();
        assert.equal(await p.getByRole('button', { name: 'Save to SQLite', exact: true }).count(), 0);
        await p.unroute('**/api/snapshot');
        await click('Sync');
        await click('Disconnect');
        await p.getByText(/No connected profile/).waitFor();
      }
      await p.route('**/api/activity', (route) =>
        route.fulfill({
          json: {
            total: 8,
            merged: 3,
            closed: 4,
            rate: 75,
            hours: 6,
            reviewed: 5,
            authors: 4,
            checked: new Date().toISOString(),
          },
        }),
      );
      await click('Activity');
      await p.fill('#repository', 'example/test');
      await click('Check activity');
      await p.getByText('75%', { exact: true }).waitFor();
    }
    // Regressions for edited program names, custom dates and program card links.
    await p.evaluate(async () => {
      await writePending;
      data.Programs[0].title = 'Renamed program';
      data.Programs.push({ title: 'Personal cycle', date: '2099-06-01', stage: 'Preparing' });
      await persist();
      go('Calendar');
    });
    await p.check('#personal');
    await p.getByText('Personal cycle', { exact: true }).waitFor();
    await click('Progress');
    await p
      .getByText(/Prior work/)
      .first()
      .waitFor();
    await click('Backup & export');
    await click('Encrypted backup');
    const encrypted = p.waitForEvent('download');
    await p.fill('#passkey', 'synthetic example password');
    await click('Continue');
    const secureFile = await (await encrypted).path();
    assert(!fs.readFileSync(secureFile, 'utf8').includes('Personal cycle'));
    await p.setInputFiles('#fileInput', secureFile);
    await p.fill('#passkey', 'synthetic example password');
    await click('Continue');
    await p.locator('.shared').waitFor();
    const second = await p.context().newPage();
    await second.goto(url);
    await second.locator('.shared').waitFor();
    await p.evaluate(async () => {
      data.Contacts.push({ title: 'Synthetic tab one' });
      await persist();
    });
    await second.evaluate(async () => {
      data.Contributions.push({ title: 'Synthetic tab two' });
      await persist();
    });
    await p.evaluate(()=>writePending);
    await p.reload();
    await p.locator('.shared').waitFor();
    const merged = await p.evaluate(() => data);
    assert(merged.Contacts.some((row) => row.title === 'Synthetic tab one'));
    assert(merged.Contributions.some((row) => row.title === 'Synthetic tab two'));
    await second.reload();
    await second.locator('.shared').waitFor();
    await p.evaluate(async () => {
      data.Contacts[0].notes = 'First edit';
      await persist();
    });
    await second.evaluate(async () => {
      data.Contacts[0].notes = 'Concurrent edit';
      await persist();
    });
    assert.equal(await second.evaluate(() => storageBlocked), true);
    await p.evaluate(()=>writePending);
    await p.reload();
    await p.locator('.shared').waitFor();
    assert.equal(await p.evaluate(() => data.Contacts[0].notes), 'First edit');
    await second.close();
    const privatePage = await context.newPage();
    await privatePage.goto(url + '?private=1');
    await privatePage.locator('.shared').waitFor();
    assert.equal(await privatePage.evaluate(() => data.Contacts.length), 0);
    await privatePage.close();
    await p.evaluate(async()=>{
      const previous=transact;
      try {
        transact=async()=>{throw new DOMException('Quota','QuotaExceededError')};
        await persist();
      } finally {transact=previous;}
    });
    assert.equal(await p.evaluate(()=>storageBlocked),true);
    assert.deepEqual(errors, []);
    console.log(
      'Passed dashboard, ranking, PR mock, storage, backup, workspace and 14 mobile program views.',
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
