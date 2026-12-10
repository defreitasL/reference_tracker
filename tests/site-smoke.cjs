const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const topics = ['shoreline-modelling','morphodynamics','wave-propagation','surfing-waves','wave-climate','shoreline-monitoring','bayesian-modelling'];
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
const rank = {system:'SJR',year:2023,quartile:'Q1',category:'Ocean Engineering',source:'https://www.scimagojr.com/',score:1.425};
const main={title:'A test coastal model',authors:['Léa Coastal','Sam Doe'],doi:'10.1234/shore.demo',year:2023,journal:'An example journal',topics,keywords:['sediment plumes'],summary:'Test reference.',ranking:rank,findings:['Measured wave setup.','Tested three solutions.'],citations:{count:21,asOf:'2025-03-10',source:'Crossref',url:'https://api.crossref.org/works/10.1234/shore.demo'},featuredAt:'2025-01-31',featureNote:'The test illustrates a relevant new comparison.'};
const library = [main,{...main,doi:'10.1234/shore.older',title:'An older accepted paper',year:2022,ranking:{...rank,year:2022,quartile:'Q2',score:undefined},citations:null,findings:[],featuredAt:'2024-12-01'},{...main,doi:main.doi.toUpperCase()}, {...main,doi:'10.1234/ineligible',ranking:{...rank,year:2024}}, {...main,doi:'10.1234/not-yet',title:'An upcoming feature',featuredAt:'2025-04-01'}];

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
    await page.clock.setFixedTime(new Date('2025-03-30T12:00:00Z'));
    await page.goto(host+'/');
    await page.getByText('03',{exact:true}).filter({visible:true}).last().waitFor();
    assert.equal(await page.locator('.topic-card').count(),7);
    for(const slug of topics){
      await page.goto(host+'/'+slug+'/');
      const status = page.locator('#status');
      await status.filter({hasText:'3 papers found'}).waitFor();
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
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    assert(await trigger.evaluate(x=>document.activeElement===x));
    await page.getByRole('button',{name:'Clear filters'}).click();
    await page.getByRole('combobox',{name:'Journal rank'}).selectOption('Q2');
    await page.getByRole('button',{name:/An older accepted paper/}).click();
    dialog=page.getByRole('dialog',{name:'An older accepted paper'});
    assert.equal(await dialog.getByText('Score not available',{exact:true}).count(),1);
    assert.equal(await dialog.getByText('No source-checked findings are recorded yet.').count(),1);
    await dialog.getByRole('button',{name:'Close publication details'}).click();
    await page.goto(host+'/newsletter/');
    await page.locator('#status').filter({hasText:'1 current highlight'}).waitFor();
    assert.match(await page.locator('.feature').innerText(),/relevant new comparison/);
    await page.clock.setFixedTime(new Date('2025-03-31T00:00:00Z'));
    await page.reload();
    await page.getByText('No new highlights in the current two-month window.').waitFor();
    await page.setViewportSize({width:320,height:640});
    await page.goto(host+'/library/?q=sediment');
    await page.getByRole('button',{name:/A test coastal model/}).click();
    assert(await page.getByRole('dialog').evaluate(x=>x.scrollWidth<=x.clientWidth));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({path:process.env.SMOKE_SCREENSHOT || '/tmp/reference-tracker-mobile.png'});
    await page.getByRole('button',{name:'Close publication details'}).click();
    for(const route of ['/','/newsletter/','/methods/','/shoreline-modelling/']){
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
    await phone.close();
    assert.deepEqual(errors,[]);
    console.log('PASS: subpath hosting, 7 topic pages, accent-insensitive author/DOI/keyword search, Q2 filter, metrics and findings, modal keyboard and close, newsletter expiry, 320px layout, light/dark system default, keyboard toggle, cross-page persistence and modal colours');
  } finally {
    if(browser) await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
