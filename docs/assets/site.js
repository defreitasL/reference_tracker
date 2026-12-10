'use strict';

const base = document.body.dataset.base;
const mode = document.body.dataset.mode;
const topic = document.body.dataset.topic;
const topics = new Map([
  ['shoreline-modelling','Shoreline modelling'],['morphodynamics','Morphodynamics'],
  ['wave-propagation','Wave propagation'],['surfing-waves','Surfing waves'],
  ['wave-climate','Wave climate'],['shoreline-monitoring','Shoreline monitoring'],
  ['bayesian-modelling','Bayesian modelling'],
]);
const status = document.getElementById('status');
const results = document.getElementById('results');
const isoDay = /^\d{4}-\d{2}-\d{2}$/;
const dateFormat = new Intl.DateTimeFormat('en', {dateStyle:'medium',timeZone:'UTC'});
const formatDay = (value) => isoDay.test(value || '') && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '';
const node = (tag, value, className) => {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (className) item.className = className;
  return item;
};
const stringList = (value) => Array.isArray(value) ? value.filter(x => typeof x === 'string') : [];
const normalize = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const validHttps = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
};
const link = (text, href) => {const a = node('a',text); a.href = href; return a;};
const doiHref = (doi) => 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
const isEligible = (p) => p && typeof p.title === 'string' && typeof p.doi === 'string' && /^10\.\d{4,9}\/\S+$/i.test(p.doi)
  && Number.isInteger(p.year) && p.ranking?.year === p.year && /^Q[12]$/.test(p.ranking.quartile) && p.ranking.system === 'SJR' && validHttps(p.ranking.source);
const pluralize = (n, term) => n + ' ' + term + (n === 1 ? '' : 's');
const metricNumber = (num) => typeof num === 'number' && Number.isFinite(num) && num >= 0;
const sortDate = (p) => isoDay.test(p.publishedAt || '') ? p.publishedAt : String(p.year);
const searchTerms = (paper) => normalize([
  paper.title,paper.doi,paper.journal,paper.summary,paper.year,paper.ranking.category,
  ...stringList(paper.authors),...stringList(paper.keywords),...stringList(paper.findings),
  ...stringList(paper.topics).map(key=>topics.get(key)),
].join(' '));

function addMonths(date, months) {
  const end = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+months+1,0));
  return new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),Math.min(date.getUTCDate(),end.getUTCDate())));
}
function featureIsActive(value, today = new Date()) {
  if (!isoDay.test(value || '') || !Number.isFinite(Date.parse(value))) return false;
  const start = new Date(value);
  return start <= today && today < addMonths(start, 2);
}

function showEmpty(msg,destination){
  const block = node('div',undefined,'empty');
  block.append(node('span',msg));
  if (destination) {
    block.append(document.createTextNode(' '),link('Browse all papers.',base+'library/index.html'));
  }
  results.replaceChildren(block);
}

function renderDialog(p, invoker) {
  const dialog = node('dialog',undefined,'paper-dialog');
  dialog.setAttribute('aria-labelledby','detail-title');
  const panel = node('div',undefined,'detail-panel');
  const top = node('div',undefined,'detail-top');
  top.append(node('p','Publication profile','eyebrow'));
  const close = node('button','×','close-dialog');
  close.type = 'button';
  close.setAttribute('aria-label','Close publication details');
  top.append(close);
  const title = node('h2',p.title);
  title.id = 'detail-title';
  const by = node('p',stringList(p.authors).join(', '),'detail-byline');
  const journal = node('p',p.journal + ' · ' + p.year,'detail-journal');
  const metrics = node('div',undefined,'metric-grid');
  function metric(label,value,caption,source,sourceLabel){
    const elem = node('section',undefined,'metric');
    elem.append(node('h3',label),node('strong',value),node('p',caption));
    if (validHttps(source)) elem.append(link(sourceLabel,validHttps(source)));
    return elem;
  }
  const citAvailable = metricNumber(p.citations?.count);
  const rankAvailable = metricNumber(p.ranking.score);
  const measured = formatDay(p.citations?.asOf);
  const citationSource = typeof p.citations?.source === 'string' && !validHttps(p.citations.source) ? p.citations.source : '';
  const citationUrl = validHttps(p.citations?.url) || validHttps(p.citations?.source);
  metrics.append(
    metric('Citations',citAvailable ? p.citations.count.toLocaleString('en') : 'Not available',
      citAvailable ? (measured ? 'Snapshot as of ' + measured : 'Snapshot date not recorded') : 'No verified citation count yet.',
      citationUrl,(citationSource || 'Citation source') + ' ↗'),
    metric('Journal impact · SJR',rankAvailable ? p.ranking.score.toLocaleString('en',{maximumFractionDigits:4}) : 'Score not available',
      p.ranking.quartile + ' in ' + p.ranking.year + ' · ' + (p.ranking.category || 'SJR') + '. Journal metric, not Journal Impact Factor.',
      p.ranking.source,'Ranking source ↗')
  );
  const findings = node('section',undefined,'detail-findings');
  findings.append(node('h3','Main findings'));
  const bullets = stringList(p.findings);
  if (bullets.length) {
    const ul = node('ul');
    bullets.forEach(x => ul.append(node('li',x)));
    findings.append(ul);
  } else {
    findings.append(node('p','No source-checked findings are recorded yet.'));
  }
  if (p.summary && !bullets.includes(p.summary)) findings.append(node('p',p.summary,'detail-summary'));
  const foot = node('div',undefined,'detail-foot');
  const doi = link('Open paper ↗',doiHref(p.doi));
  doi.className = 'button';
  foot.append(doi,node('small',p.doi));
  panel.append(top,title,by,journal,metrics,findings,foot);
  dialog.append(panel);
  document.body.append(dialog);
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',(event)=> { if (event.target===dialog) dialog.close(); });
  dialog.addEventListener('close',()=> { dialog.remove(); document.documentElement.classList.remove('dialog-open'); invoker.focus(); });
  document.documentElement.classList.add('dialog-open');
  dialog.showModal();
  close.focus();
}

function makeCard(p) {
  const card = node('article',undefined,'paper');
  const meta = node('div',undefined,'paper-meta');
  meta.append(node('span',p.ranking.quartile,'badge '+p.ranking.quartile.toLowerCase()),node('span',p.journal+' · '+p.year));
  if (mode === 'newsletter') meta.append(node('span','Featured '+formatDay(p.featuredAt)));
  const heading = node('h2');
  const trigger = node('button',p.title,'paper-trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-label',p.title);
  trigger.addEventListener('click',()=>renderDialog(p,trigger));
  heading.append(trigger);
  card.append(meta,heading);
  const authors = stringList(p.authors);
  if (authors.length) card.append(node('small',authors.join(', ')));
  if (p.summary) card.append(node('p',p.summary));
  if (mode === 'newsletter' && p.featureNote) {
    const why = node('p',undefined,'feature');
    why.append(node('strong','Why it matters: '),document.createTextNode(p.featureNote));
    card.append(why);
  }
  const links = node('div',undefined,'paper-links');
  links.append(link('DOI: '+p.doi,doiHref(p.doi)));
  links.append(link('SJR '+p.year+' ↗',validHttps(p.ranking.source)));
  card.append(links);
  const tags = node('div',undefined,'tags');
  for (const id of stringList(p.topics)) if(topics.has(id)) tags.append(link(topics.get(id),base+id+'/index.html'));
  if(tags.childElementCount > 0) card.append(tags);
  return card;
}

function renderPapers(papers) {
  if (mode==='newsletter') {
    const featured = papers.filter(p=>featureIsActive(p.featuredAt)).sort((a,b)=>b.featuredAt.localeCompare(a.featuredAt));
    status.textContent = pluralize(featured.length,'current highlight');
    if (!featured.length) return showEmpty('No new highlights in the current two-month window.',true);
    results.replaceChildren(...featured.map(makeCard));
    return;
  }
  const filtered = mode==='topic' ? papers.filter(p=>p.topics?.includes(topic)) : papers;
  const index = filtered.map(p=> ({p, text:searchTerms(p)}));
  const form = document.getElementById('filters');
  const input = document.getElementById('q');
  const select = document.getElementById('sort');
  const quartile = document.getElementById('quartile');
  const params = new URLSearchParams(location.search);
  input.value = params.get('q') || '';
  if (['recent','oldest','title'].includes(params.get('sort'))) select.value = params.get('sort');
  if (['Q1','Q2'].includes(params.get('quartile'))) quartile.value = params.get('quartile');
  function redraw() {
    const words = normalize(input.value).trim().split(/\s+/).filter(Boolean).map(x=>x.replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'').replace(/^doi:/,'')).filter(Boolean);
    const matches = index.filter(x=>words.every(w=>x.text.includes(w)) && (!quartile.value || x.p.ranking.quartile===quartile.value)).map(x=>x.p);
    matches.sort((a,b)=>select.value === 'title' ? a.title.localeCompare(b.title) :
      select.value === 'oldest' ? sortDate(a).localeCompare(sortDate(b)) : sortDate(b).localeCompare(sortDate(a)));
    status.textContent = pluralize(matches.length,'paper') + ' found';
    if (matches.length) results.replaceChildren(...matches.map(makeCard));
    else showEmpty(filtered.length ? 'No papers match those filters. Try a surname, DOI, or a shorter search.' : 'No verified references in this collection yet.',!filtered.length && mode==='topic');
    if (input.value.trim()) params.set('q',input.value); else params.delete('q');
    if (select.value !== 'recent') params.set('sort',select.value); else params.delete('sort');
    if (quartile.value) params.set('quartile',quartile.value); else params.delete('quartile');
    history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
  }
  form.addEventListener('submit',e=> {e.preventDefault();redraw();});
  form.addEventListener('input',redraw);
  form.addEventListener('reset',()=>setTimeout(redraw,0));
  redraw();
}

async function setup() {
  if (mode==='methods') return;
  try {
    const res = await fetch(base+'data/papers.json',{cache:'no-cache'});
    if (!res.ok) throw Error('HTTP '+res.status);
    const data = await res.json();
    if (!Array.isArray(data)) throw Error('Unexpected library data');
    const seen = new Set();
    const papers = data.filter(p=>{
      if(!isEligible(p)) return false;
      const doi = p.doi.toLowerCase();
      if(seen.has(doi)) return false;
      seen.add(doi);
      return true;
    });
    if (mode==='home') {
      document.querySelector('[data-total]').textContent = String(papers.length).padStart(2,'0');
      document.querySelectorAll('[data-topic-count]').forEach(x=> {
        const n = papers.filter(p=>p.topics?.includes(x.dataset.topicCount)).length;
        x.textContent = n ? pluralize(n,'paper') : 'View papers';
      });
    } else renderPapers(papers);
  } catch (_) {
    if (status) {status.textContent = 'Catalogue unavailable';showEmpty('Could not load the reference catalogue. Please reload this page to try again.');}
  }
}
setup();
