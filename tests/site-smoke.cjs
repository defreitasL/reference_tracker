const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const topics = ['shoreline-modelling','morphodynamics','wave-propagation','surfing-waves','wave-climate','shoreline-monitoring','bayesian-modelling'];
const addedTopics = ['statistics','optimization','research-tools','coastal-hazards'];
const docs = path.resolve(__dirname,'../docs');
const types = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server = http.createServer(async(req,res)=>{
  try {
    let relative = decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    if(!relative.startsWith('/reference_tracker/')) return res.writeHead(404).end();
    relative = relative.slice('/reference_tracker/'.length);
    if(!relative || relative.endsWith('/')) relative += 'index.html';
    const file = path.resolve(docs,relative);
    if (!file.startsWith(docs+path.sep)) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(await fs.readFile(file));
  } catch { if (!res.headersSent) res.writeHead(404);res.end(); }
});
const rank = {system:'SJR',year:2025,quartile:'Q1',category:'Ocean Engineering',source:'https://www.scimagojr.com/',score:1.425};
const main={title:'A test coastal model',authors:['Léa Coastal','Sam Doe'],doi:'10.1234/shore.demo',year:2025,journal:'An example journal',topics,keywords:['sediment plumes'],summary:'Test reference.',ranking:rank,findings:['Measured wave setup.','Tested three solutions.'],citations:{count:21,asOf:'2025-03-10',source:'Crossref',url:'https://api.crossref.org/works/10.1234/shore.demo'},publishedAt:'2025-01-31',readingGuide:{scope:'full-text',source:'https://example.com/paper',sections:[{heading:'Methods',text:'Compared three solutions.'}]},featureNote:'The test illustrates a relevant new comparison.'};
const exactCitation='Coastal, L., & Doe, S. (2023). A test coastal model. An example journal, 4(2), 3–19. https://doi.org/10.1234/shore.demo';
const shapleyCitation='Shapley, L. S. (1953). A value for n-person games. In Contributions to the Theory of Games (Vol. 2, pp. 307–317). Princeton University Press.';
const personalFixture=[{title:'A value for n-person games',authors:['Lloyd Shapley'],doi:null,year:1953,journal:'Contributions to the Theory of Games',kind:'Book chapter',topics:['statistics'],parentTags:['optimization'],citation:shapleyCitation},{title:'Working with public coastal archives',authors:['Léa Coastal'],doi:'10.1234/personal.coast',year:1994,journal:'Field Notes',kind:'Journal article',topics:['shoreline-monitoring','research-tools','coastal-hazards'],citations:{count:0},citation:'Coastal, L. (1994). Working with public coastal archives. Field Notes. https://doi.org/10.1234/personal.coast'},{title:'A catalogue of coastal records',authors:['Sam Doe'],year:1970,doi:null,journal:'Public Archives',kind:'Book',topics:['morphodynamics'],citations:{count:32},citation:'Doe, S. (1970). A catalogue of coastal records. Public Archives.'}];
const library = [main,{...main,doi:'10.1234/shore.older',title:'An older accepted paper',year:2022,ranking:{...rank,year:2022,quartile:'Q2',score:undefined},citations:null,findings:[],publishedAt:'2022-12-01',readingGuide:{scope:'abstract',source:'https://example.com/abstract',sections:[{heading:'Research question',text:'Question from the abstract.'}]}},{...main,doi:main.doi.toUpperCase()}, {...main,doi:'10.1234/ineligible',ranking:{...rank,year:2024}}, {...main,doi:'10.1234/not-yet',title:'An upcoming feature',citations:{count:0},publishedAt:'2025-05-02'}];

(async()=>{
  let browser;
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const host = `http://127.0.0.1:${server.address().port}/reference_tracker`;
    browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/chromium', args:['--no-sandbox']});
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/data/papers.json',route=>route.fulfill({json:library}));
    await page.route('**/data/my-citations.json',route=>route.fulfill({json:personalFixture}));
    await page.route('**/data/citation-text.json',route=>route.fulfill({json:{[main.doi]:exactCitation}}));
    await page.clock.setFixedTime(new Date('2025-03-30T12:00:00Z'));
    await page.goto(host+'/');
    await page.getByText('03',{exact:true}).filter({visible:true}).last().waitFor();
    assert.equal(await page.locator('.topic-card').count(),11);
    assert.equal(await page.locator('.coastal-diagram').count(),1);
    assert.equal(await page.locator('.diagram-kicker,.plot-label').count(),0);
    for(const slug of topics){
      await page.goto(host+'/'+slug+'/');
      const status = page.locator('#status');
      await status.filter({hasText:'3 papers found'}).waitFor();
      const sort=page.getByRole('combobox',{name:'Sort by'});
      await sort.selectOption('citations');
      assert.match(page.url(),/sort=citations/);
      assert.deepEqual(await page.locator('.paper-trigger').allTextContents(),['A test coastal model','An upcoming feature','An older accepted paper']);
      const input=page.getByRole('searchbox');
      for(const query of ['lea coastal sediment','https://doi.org/10.1234/shore.demo','plumes']){
        await input.fill(query);
        await page.getByRole('button',{name:/A test coastal model/}).waitFor();
      }
      await input.fill('https://doi.org/10.1234/shore.demo');
      assert.equal(await page.locator('.paper').count(),1);
    }
    const trigger=page.getByRole('button',{name:/A test coastal model/});
    await trigger.focus();
    await page.keyboard.press('Enter');
    let dialog = page.getByRole('dialog',{name:'A test coastal model'});
    await dialog.waitFor();
    assert.equal(await dialog.locator('.metric strong').allTextContents().then(x=>x.join(',')),'21,1.425');
    assert.equal(await dialog.locator('.detail-findings li').count(),2);
    assert.equal(await dialog.getByRole('link',{name:/Crossref/}).getAttribute('href'),'https://api.crossref.org/works/10.1234/shore.demo');
    assert.equal(await dialog.getByRole('link',{name:/Open paper/}).getAttribute('href'),'https://doi.org/10.1234/shore.demo');
    assert.equal(await dialog.locator('.citation-text').textContent(),exactCitation);
    assert.equal(await dialog.locator('.citation-style').textContent(),'AGU style');
    assert.equal(await dialog.locator('.detail-panel > :last-child').getAttribute('class'),'citation-block');
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await dialog.getByRole('button',{name:'Copy citation'}).click();
    await dialog.getByRole('status').filter({hasText:'Citation copied.'}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),exactCitation);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    assert(await trigger.evaluate(x=>document.activeElement===x));
    await page.getByRole('button',{name:'Clear filters'}).click();
    await page.getByRole('combobox',{name:'Journal rank'}).selectOption('Q2');
    await page.getByRole('button',{name:/An older accepted paper/}).click();
    dialog=page.getByRole('dialog',{name:'An older accepted paper'});
    assert.equal(await dialog.getByText('Score not available',{exact:true}).count(),1);
    assert.equal(await dialog.getByText('No source-checked findings are recorded yet.').count(),1);
    await dialog.getByText('Based on the abstract only',{exact:false}).waitFor();
    await dialog.getByText('Question from the abstract.').waitFor();
    assert.match(await dialog.locator('.citation-text').textContent(),/An older accepted paper/);
    assert.equal(await dialog.locator('.citation-note').count(),1);
    await dialog.getByRole('button',{name:'Close publication details'}).click();
    await page.goto(host+'/newsletter/');
    await page.locator('#status').filter({hasText:'1 recent paper'}).waitFor();
    await page.locator('.feature').filter({hasText:'relevant new comparison'}).waitFor();
    await page.getByRole('button',{name:'A test coastal model'}).click();
    await page.getByText('Based on the full paper').waitFor();
    assert.equal(await page.locator('.reading-guide details[open]').count(),1);
    await page.getByText('Compared three solutions.').waitFor();
    await page.keyboard.press('Escape');
    await page.clock.setFixedTime(new Date('2025-05-01T00:00:00Z'));
    await page.reload();
    await page.getByText('No eligible Q1/Q2 papers were found in this publication window.',{exact:false}).waitFor();
    // The only allowed cross-year rank is explicit 2026 publication / 2025 SJR.
    await page.unroute('**/data/papers.json');
    const provisional={...main,doi:'10.1234/allowed',title:'Provisional 2026 paper',year:2026,publishedAt:'2026-12-10',ranking:{...rank,year:2025,quartile:'Q2',provisional:true}};
    const promoted={...provisional,doi:'10.1234/promoted',title:'Confirmed 2026 paper',ranking:{...provisional.ranking,year:2026,provisional:false}};
    await page.route('**/data/papers.json',route=>route.fulfill({json:[provisional,promoted,
      {...provisional,doi:'10.1234/unmarked',ranking:{...provisional.ranking,provisional:false}},
      {...provisional,doi:'10.1234/wrong-year',ranking:{...provisional.ranking,year:2024}},
      {...provisional,doi:'10.1234/future',year:2027},
      {...provisional,doi:'10.1234/q3',ranking:{...provisional.ranking,quartile:'Q3'}}
    ]}));
    await page.clock.setFixedTime(new Date('2026-12-14T00:00:00Z'));
    await page.goto(host+'/newsletter/');
    await page.getByText('2 recent papers · 1 with provisional SJR',{exact:true}).waitFor();
    await page.getByRole('link',{name:'SJR 2025 · provisional ↗',exact:true}).waitFor();
    await page.getByRole('button',{name:provisional.title,exact:true}).click();
    await page.getByText(/Provisional: 2025 journal ranking used for this 2026 article/).waitFor();
    await page.keyboard.press('Escape');
    await page.unroute('**/data/papers.json');
    await page.route('**/data/papers.json',route=>route.fulfill({json:library}));
    await page.clock.setFixedTime(new Date('2025-05-01T00:00:00Z'));
    await page.goto(host+'/shoreline-monitoring/');
    await page.getByRole('link',{name:/Browse my citations for this topic/}).click();
    await page.locator('#status').filter({hasText:'1 reference found'}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Topic'}).inputValue(),'shoreline-monitoring');
    for (const slug of addedTopics) {
      await page.goto(host+'/'+slug+'/');
      await page.getByRole('heading',{name:'From my list of citations'}).waitFor();
      await page.locator('#status').filter({hasText:'1 reference found'}).waitFor();
      assert.equal(await page.getByRole('combobox',{name:'Journal rank'}).count(),0);
      assert.equal(await page.locator('#results .paper').count(),1);
    }
    await page.getByRole('link',{name:'My list of citations',exact:true}).click();
    await page.locator('#status').filter({hasText:'3 references found'}).waitFor();
    await page.getByRole('combobox',{name:'Sort by'}).selectOption('citations');
    assert.deepEqual(await page.locator('.paper-trigger').allTextContents(),['A catalogue of coastal records','Working with public coastal archives','A value for n-person games']);
    await page.reload();
    await page.locator('#status').filter({hasText:'3 references found'}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'Sort by'}).inputValue(),'citations');
    await page.getByRole('searchbox').fill('shapley');
    await page.getByRole('button',{name:'A value for n-person games',exact:true}).click();
    const personalDialog=page.getByRole('dialog',{name:'A value for n-person games'});
    assert.equal(await personalDialog.locator('.citation-text').textContent(),shapleyCitation);
    assert.equal(await personalDialog.locator('.citation-style').count(),0);
    assert.equal(await personalDialog.locator('.detail-foot').count(),0);
    assert.equal(await personalDialog.locator('.detail-panel > :last-child').getAttribute('class'),'citation-block');
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});
      document.execCommand=()=>false;
    });
    await personalDialog.getByRole('button',{name:'Copy citation'}).click();
    await personalDialog.getByRole('status').filter({hasText:'Citation selected.'}).waitFor();
    assert.equal(await page.evaluate(()=>window.getSelection().toString()),shapleyCitation);
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:320,height:640});
    await page.goto(host+'/library/?q=sediment');
    await page.getByRole('button',{name:/A test coastal model/}).click();
    assert(await page.getByRole('dialog').evaluate(x=>x.scrollWidth<=x.clientWidth));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({path:process.env.SMOKE_SCREENSHOT || '/tmp/reference-tracker-mobile.png'});
    await page.getByRole('button',{name:'Close publication details'}).click();
    for(const route of ['/','/newsletter/','/methods/','/shoreline-modelling/','/my-citations/','/statistics/','/optimization/','/research-tools/','/coastal-hazards/']){
      await page.goto(host+route);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    }
    const live = JSON.parse(await fs.readFile(path.join(docs,'data/papers.json')));
    if (live.length) {
      await page.unroute('**/data/papers.json');
      await page.setViewportSize({width:390,height:844});
      await page.goto(host+'/library/');
      await page.locator('#status').filter({hasText:live.length+' papers found'}).waitFor();
      const p=live.find(x=>x.keywords.includes('CoastSat')) || live[0];
      await page.getByRole('searchbox').fill(p.doi);
      await page.getByRole('button',{name:p.title,exact:true}).click({timeout:4000});
      const detail=page.getByRole('dialog',{name:p.title,exact:true});
      await detail.waitFor();
      assert.equal(await detail.locator('.detail-findings li').count(),p.findings.length);
      assert.equal(await detail.locator('.metric strong').first().textContent(),p.citations.count.toLocaleString('en'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({path:'/tmp/reference-tracker-live-paper.png'});
      for(const slug of topics){
        await page.goto(host+'/'+slug+'/');
        const count=live.filter(x=>x.topics.includes(slug)).length;
        await page.locator('#status').filter({hasText:count+' paper'+(count===1?'':'s')+' found'}).waitFor();
      }
    }
    const phone = await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
    const themed = await phone.newPage();
    await themed.route('**/data/my-citations.json',route=>route.fulfill({json:personalFixture}));
    await themed.goto(host+'/');
    const toggle=themed.getByRole('button',{name:'Dark mode'});
    const theme=()=>themed.locator('html').getAttribute('data-theme');
    assert.equal(await theme(),'dark');
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    assert.equal(await themed.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(10, 18, 25)');
    await themed.emulateMedia({colorScheme:'light'});
    await themed.waitForFunction(()=>document.documentElement.dataset.theme==='light');
    await toggle.focus();
    await themed.keyboard.press('Space');
    assert.equal(await theme(),'dark');
    await themed.goto(host+'/shoreline-monitoring/');
    assert.equal(await theme(),'dark');
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    await themed.goto(host+'/my-citations/?sort=citations');
    await themed.locator('#status').filter({hasText:'3 references found'}).waitFor();
    assert.deepEqual(await themed.locator('.paper-trigger').allTextContents(),['A catalogue of coastal records','Working with public coastal archives','A value for n-person games']);
    await themed.getByRole('button',{name:'A value for n-person games',exact:true}).click();
    const darkPersonal=themed.getByRole('dialog',{name:'A value for n-person games'});
    assert.equal(await darkPersonal.locator('.citation-text').textContent(),shapleyCitation);
    assert.equal(await darkPersonal.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(18, 30, 39)');
    assert(await darkPersonal.evaluate(x=>x.scrollWidth<=x.clientWidth));
    await themed.keyboard.press('Escape');
    await themed.goto(host+'/shoreline-monitoring/');
    if(live.length){
      const p=live.find(x=>x.keywords.includes('CoastSat')) || live.find(x=>x.topics.includes('shoreline-monitoring'));
      await themed.getByRole('searchbox').fill(p.doi);
      await themed.getByRole('button',{name:p.title,exact:true}).click();
      const dlg=themed.getByRole('dialog',{name:p.title,exact:true});
      await dlg.waitFor();
      assert.equal(await dlg.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(18, 30, 39)');
      assert(await themed.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await themed.screenshot({path:'/tmp/coastal-dark-paper.png'});
      await themed.keyboard.press('Escape');
    }
    await toggle.click();
    await themed.reload();
    assert.equal(await theme(),'light');
    await themed.emulateMedia({colorScheme:'dark'});
    assert.equal(await theme(),'light');
    await themed.goto(host+'/newsletter/');
    assert.equal(await theme(),'light');
    await themed.setViewportSize({width:320,height:680});
    assert(await themed.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await themed.setViewportSize({width:390,height:844});
    await themed.goto(host+'/');
    if (live.length) await themed.locator('[data-total]').filter({hasText:String(live.length)}).waitFor();
    await themed.screenshot({path:'/tmp/coastal-light-mobile.png'});
    await toggle.click();
    await themed.screenshot({path:'/tmp/coastal-dark-mobile.png'});
    await themed.setViewportSize({width:1440,height:1040});
    await themed.screenshot({path:'/tmp/coastal-dark-desktop.png'});
    await toggle.click();
    await themed.screenshot({path:'/tmp/coastal-light-desktop.png'});
    const imported=JSON.parse(await fs.readFile(path.join(docs,'data/my-citations.json'),'utf8').catch(()=> '[]'));
    if(imported.length){
      await themed.unroute('**/data/my-citations.json');
      await themed.setViewportSize({width:390,height:844});
      await themed.goto(host+'/my-citations/?sort=citations');
      await themed.locator('#status').filter({hasText:imported.length+' references found'}).waitFor();
      const names=await themed.locator('.paper-trigger').allTextContents();
      const max=Math.max(...imported.map(p=>p.citations?.count ?? -1));
      assert(imported.some(p=>p.title===names[0] && p.citations?.count===max));
      const shapley=imported.find(p=>p.doi==='10.1515/9781400881970-018');
      if(shapley){
        await themed.getByRole('searchbox').fill('Shapley 1953');
        await themed.getByRole('button',{name:shapley.title,exact:true}).click();
        const popup=themed.getByRole('dialog',{name:shapley.title,exact:true});
        assert.equal(await popup.locator('.citation-text').textContent(),shapley.citation);
        assert.equal(await popup.locator('.detail-panel > :last-child').getAttribute('class'),'citation-block');
        assert(await popup.evaluate(x=>x.scrollWidth<=x.clientWidth));
        await themed.screenshot({path:'/tmp/coastal-shapley-mobile.png'});
        await themed.keyboard.press('Escape');
        await themed.goto(host+'/statistics/');
        const n=imported.filter(p=>p.topics.includes('statistics')).length;
        await themed.locator('#status').filter({hasText:n+' references found'}).waitFor();
        await themed.getByRole('searchbox').fill(shapley.doi);
        await themed.getByRole('button',{name:shapley.title,exact:true}).waitFor();
      }
    }
    await phone.close();
    assert.deepEqual(errors,[]);
    console.log('PASS: subpath hosting, 11 topic pages + separate personal bibliography, accent-insensitive author/DOI/keyword search, Q2 filter, metrics and findings, modal keyboard, full citation copy, and close, newsletter expiry, 320px layout, light/dark system default, keyboard toggle, cross-page persistence and modal colours');
  } finally {
    if(browser) await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
