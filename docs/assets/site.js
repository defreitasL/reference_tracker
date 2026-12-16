'use strict';

const base = document.body.dataset.base;
const mode = document.body.dataset.mode;
const topic = document.body.dataset.topic;
const topics = new Map([
  ['shoreline-modelling','Shoreline modelling'],['morphodynamics','Morphodynamics'],
  ['wave-propagation','Wave propagation'],['surfing-waves','Surfing waves'],
  ['wave-climate','Wave climate'],['shoreline-monitoring','Shoreline monitoring'],
  ['bayesian-modelling','Bayesian modelling'],
  ['statistics','Statistics'],['optimization','Optimization'],['research-tools','Research tools'],['coastal-hazards','Coastal hazards'],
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
const hasDoi = (doi) => typeof doi === 'string' && /^10\.\d{4,9}\/\S+$/i.test(doi);
const doiHref = (doi) => 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
const isProvisional = p => p?.year === 2026 && p.ranking?.year === 2025 && p.ranking?.provisional === true;
const isEligible = (p) => p && typeof p.title === 'string' && hasDoi(p.doi)
  && Number.isInteger(p.year) && ((p.ranking?.year === p.year && p.ranking.provisional !== true) || isProvisional(p)) && /^Q[12]$/.test(p.ranking.quartile) && p.ranking.system === 'SJR' && validHttps(p.ranking.source);
const isPersonal = (p) => p && typeof p.title === 'string' && p.title.trim() && typeof p.citation === 'string' && p.citation.trim();
const personalMatches = (p,key) => stringList(p.topics).includes(key) || stringList(p.parentTags).includes(key);
let citationText = {}, readingGuides = {};
const exampleDoi = "10.1038/s41598-025-02300-8";
const paperSource = (p) => hasDoi(p.doi) ? doiHref(p.doi) : validHttps(p.url);
const sourceLabel = (p) => hasDoi(p.doi) ? 'DOI: '+p.doi : 'Publication source ↗';
const publicationLine = (p) => [p.journal,p.year || 'n.d.'].filter(Boolean).join(' · ');
const pluralize = (n, term) => n + ' ' + term + (n === 1 ? '' : 's');
const metricNumber = (num) => typeof num === 'number' && Number.isFinite(num) && num >= 0;
const sortDate = (p) => isoDay.test(p.publishedAt || '') ? p.publishedAt : String(p.year || '');
const citationCount = (p) => metricNumber(p.citations?.count) ? p.citations.count : -1;
const byTitle = (a,b) => a.title.localeCompare(b.title) || String(a.doi || a.citation || '').localeCompare(String(b.doi || b.citation || ''));
const searchTerms = (paper) => normalize([
  paper.title,paper.doi,paper.journal,paper.summary,paper.year,paper.ranking?.category,paper.kind,paper.citation,
  ...stringList(paper.authors),...stringList(paper.keywords),...stringList(paper.findings),
  ...stringList(paper.topics).map(key=>topics.get(key) || key),...stringList(paper.parentTags).map(key=>topics.get(key) || key),
].join(' '));

function addMonths(date, months) {
  const end = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+months+1,0));
  return new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),Math.min(date.getUTCDate(),end.getUTCDate())));
}
function isRecentlyPublished(p, today = new Date()) {
  const value = p.publishedAt;
  if (!isoDay.test(value || '') || !Number.isFinite(Date.parse(value))) return false;
  const date = new Date(value);
  if (date.toISOString().slice(0,10) !== value) return false;
  return date <= today && date >= addMonths(today, -3);
}

function readingGuideFor(p) {
  const guide = p.readingGuide || (hasDoi(p.doi) && readingGuides[p.doi.toLowerCase()]);
  const source = validHttps(guide?.source);
  const scope = guide?.scope;
  if (!source || !['full-text','abstract','abstract-data'].includes(scope)) return null;
  const sections = Array.isArray(guide.sections) ? guide.sections.filter(x =>
    typeof x?.heading === 'string' && x.heading.trim() && typeof x?.text === 'string' && x.text.trim()) : [];
  const sources = Array.isArray(guide.sources) ? guide.sources.flatMap(item => {
    const url = validHttps(item?.url);
    return url && typeof item?.label === 'string' && item.label.trim() ? [{label:item.label, url}] : [];
  }) : [];
  return sections.length ? {scope, source, sections, sources} : null;
}

function guideBlock(p) {
  const guide = readingGuideFor(p);
  const section = node('section',undefined,'detail-findings reading-guide');
  section.append(node('h3','Reading guide'));
  if (!guide) {
    section.append(node('p','A source-checked reading guide is not available yet. See the findings and original paper below.'));
    return section;
  }
  const full = guide.scope === 'full-text';
  const combined = guide.scope === 'abstract-data';
  section.append(node('p',full ? 'Based on the full paper' : combined ? 'Based on the abstract and companion data · full text not reviewed' : 'Based on the abstract only · not a full-text section summary','eyebrow'));
  for (const [index, item] of guide.sections.entries()) {
    const part = node('details');
    part.open = index === 0;
    part.style.marginBlock = '.65rem';
    part.append(node('summary',item.heading),node('p',item.text));
    section.append(part);
  }
  section.append(link(full ? 'Read the full-text source ↗' : 'Read the abstract source ↗',guide.source));
  if (guide.sources.length) {
    const evidence = node('ul');
    for (const item of guide.sources) {
      const row = node('li');
      row.append(link(item.label + ' ↗',item.url));
      evidence.append(row);
    }
    section.append(evidence);
  }
  return section;
}

function showEmpty(msg,destination){
  const block = node('div',undefined,'empty');
  block.append(node('span',msg));
  if (destination) {
    block.append(document.createTextNode(' '),link('Browse all papers.',base+'library/index.html'));
  }
  results.replaceChildren(block);
}

function citationFor(p) {
  const exact = p.citation || (hasDoi(p.doi) ? citationText[p.doi.toLowerCase()] : '');
  if (typeof exact === 'string' && exact.trim()) return {value:exact.trim(),fallback:false};
  const authors = stringList(p.authors).join(', ');
  const year = p.year || 'n.d.';
  const title = p.title.trim().replace(/\.$/,'');
  const venue = typeof p.journal === 'string' ? p.journal.trim().replace(/\.$/,'') : '';
  return {value:[authors ? authors + ' (' + year + ').' : '(' + year + ').',title + '.',venue ? venue + '.' : '',paperSource(p)].filter(Boolean).join(' '),fallback:true};
}

function selectText(span) {
  const selection = window.getSelection?.();
  if (!selection || !document.createRange) return;
  const range = document.createRange();
  range.selectNodeContents(span);
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copyText(value,span,dialog,invoker) {
  try {
    if (navigator.clipboard?.writeText) {await navigator.clipboard.writeText(value);return true;}
  } catch { /* fall back on DOM-based copying */ }
  const input = node('textarea',undefined,'clipboard-proxy');
  input.value = value;
  input.setAttribute('readonly','');
  dialog.append(input);
  let copied = false;
  try {
    input.focus({preventScroll:true});
    input.select();
    copied = document.execCommand('copy');
  } catch { /* selection remains available for manual copy */ }
  finally {input.remove();invoker.focus({preventScroll:true});}
  if (!copied) selectText(span);
  return copied;
}

function citationBlock(p,dialog,personal) {
  const citation = citationFor(p);
  const section = node('section',undefined,'citation-block');
  const heading = node('div',undefined,'citation-head');
  const copy = node('button','Copy citation','subtle citation-copy');
  copy.type = 'button';
  copy.setAttribute('aria-describedby','citation-status');
  const label = node('div');
  label.append(node('h3','Full citation'));
  if (!personal && !citation.fallback) label.append(node('small','AGU style','citation-style'));
  heading.append(label,copy);
  const value = node('blockquote',citation.value,'citation-text');
  const notice = node('p',undefined,'citation-status');
  notice.id='citation-status';
  notice.setAttribute('role','status');
  copy.addEventListener('click',async ()=>{
    const copied = await copyText(citation.value,value,dialog,copy);
    notice.textContent = copied ? 'Citation copied.' : 'Citation selected. Use your device’s Copy command.';
  });
  section.append(heading,value);
  if (citation.fallback) section.append(node('p','Generated from available bibliographic fields; some details may be missing.','citation-note'));
  section.append(notice);
  return section;
}

function renderDialog(p, invoker, personal=false) {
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
  const journal = node('p',publicationLine(p),'detail-journal');
  const metrics = node('div',undefined,'metric-grid');
  function metric(label,value,caption,source,sourceLabel){
    const elem = node('section',undefined,'metric');
    elem.append(node('h3',label),node('strong',value),node('p',caption));
    if (validHttps(source)) elem.append(link(sourceLabel,validHttps(source)));
    return elem;
  }
  const citAvailable = metricNumber(p.citations?.count);
  const rankAvailable = metricNumber(p.ranking?.score);
  const journalApplicable = !personal || !p.kind || /^journal/i.test(p.kind);
  const measured = formatDay(p.citations?.asOf);
  const citationSource = typeof p.citations?.source === 'string' && !validHttps(p.citations.source) ? p.citations.source : '';
  const citationUrl = validHttps(p.citations?.url) || validHttps(p.citations?.source);
  metrics.append(
    metric('Citations',citAvailable ? p.citations.count.toLocaleString('en') : 'Not available',
      citAvailable ? (measured ? 'Snapshot as of ' + measured : 'Snapshot date not recorded') : 'No verified citation count yet.',
      citationUrl,(citationSource || 'Citation source') + ' ↗'),
    metric('Journal impact · SJR',rankAvailable ? p.ranking.score.toLocaleString('en',{maximumFractionDigits:4}) : (journalApplicable ? 'Score not available' : 'Not applicable'),
      p.ranking ? p.ranking.quartile + ' in ' + p.ranking.year + ' · ' + (p.ranking.category || 'SJR') + (isProvisional(p) ? '. Provisional: 2025 journal ranking used for this 2026 article until SJR 2026 is available' : '') + '. Journal metric, not Journal Impact Factor.' : (journalApplicable ? 'This personal reference has no verified SJR ranking in the tracker.' : 'SJR is a journal metric, not a measure for this type of reference.'),
      p.ranking?.source,'Ranking source ↗')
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
  const source = paperSource(p);
  if (source) {
    const sourceLink = link(personal ? 'Open publication ↗' : 'Open paper ↗',source);
    sourceLink.className = 'button';
    foot.append(sourceLink);
    if (hasDoi(p.doi)) foot.append(node('small',p.doi));
  }
  panel.append(top,title,by,journal,metrics);
  if (readingGuideFor(p) || mode === 'newsletter') panel.append(guideBlock(p));
  if (!personal || bullets.length || p.summary) panel.append(findings);
  if (foot.childElementCount) panel.append(foot);
  panel.append(citationBlock(p,dialog,personal));
  dialog.append(panel);
  document.body.append(dialog);
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',(event)=> { if (event.target===dialog) dialog.close(); });
  dialog.addEventListener('close',()=> { dialog.remove(); document.documentElement.classList.remove('dialog-open'); invoker.focus(); });
  document.documentElement.classList.add('dialog-open');
  dialog.showModal();
  close.focus();
}

function makeCard(p, personal=false, sample=false) {
  const card = node('article',undefined,'paper');
  const meta = node('div',undefined,'paper-meta');
  if (personal) {
    const kind = {'journal-article':'Journal article','book-chapter':'Book chapter','book':'Book','dataset':'Dataset','software':'Software','conference':'Conference reference'};
    meta.append(node('span',kind[p.kind] || p.kind || 'Personal bibliography','badge personal-badge'));
  }
  else meta.append(node('span',p.ranking.quartile + (isProvisional(p) ? ' · provisional' : ''),'badge '+p.ranking.quartile.toLowerCase()));
  meta.append(node('span',publicationLine(p)));
  if (mode === 'newsletter' && !sample) meta.append(node('span','Published '+formatDay(p.publishedAt)));
  const guide = readingGuideFor(p);
  if (guide) meta.append(node('span',guide.scope === 'full-text' ? 'Full-text guide' : guide.scope === 'abstract-data' ? 'Abstract + data guide' : 'Abstract-only guide','badge personal-badge'));
  const heading = node('h2');
  const trigger = node('button',p.title,'paper-trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-label',p.title);
  trigger.addEventListener('click',()=>renderDialog(p,trigger,personal));
  heading.append(trigger);
  card.append(meta,heading);
  const authors = stringList(p.authors);
  if (authors.length) card.append(node('small',authors.join(', ')));
  if (p.summary) card.append(node('p',p.summary));
  if (mode === 'newsletter' && guide) card.append(node('p',`${guide.sections.length} reading sections · open the paper card to explore`,'feature'));
  if (mode === 'newsletter' && p.featureNote && !sample) {
    const why = node('p',undefined,'feature');
    why.append(node('strong','Why it matters: '),document.createTextNode(p.featureNote));
    card.append(why);
  }
  const links = node('div',undefined,'paper-links');
  if (paperSource(p)) links.append(link(sourceLabel(p),paperSource(p)));
  if (!personal) links.append(link('SJR '+p.ranking.year+(isProvisional(p) ? ' · provisional' : '')+' ↗',validHttps(p.ranking.source)));
  if (links.childElementCount) card.append(links);
  const tags = node('div',undefined,'tags');
  for (const id of new Set([...stringList(p.topics),...stringList(p.parentTags)])) {
    if (topics.has(id)) tags.append(link(topics.get(id),personal ? base+'my-citations/index.html?topic='+encodeURIComponent(id) : base+id+'/index.html'));
  }
  if(tags.childElementCount > 0) card.append(tags);
  return card;
}

function renderPapers(papers, personal=false) {
  if (mode==='newsletter') {
    const recent = papers.filter(p=>isRecentlyPublished(p)).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt) || byTitle(a,b));
    const provisional = recent.filter(isProvisional).length;
    status.textContent = pluralize(recent.length,'recent paper') + (provisional ? ' · '+provisional+' with provisional SJR' : '');
    if (recent.length) results.replaceChildren(...recent.map(p=>makeCard(p)));
    else showEmpty('No eligible Q1/Q2 papers were found in this publication window.',true);
    const example = papers.find(p=>p.doi.toLowerCase()===exampleDoi && !isRecentlyPublished(p));
    if (!recent.length && example && readingGuideFor(example)) {
      const area = document.getElementById('reading-example');
      area.hidden = false;
      area.querySelector('.results').replaceChildren(makeCard(example,false,true));
    }
    return;
  }
  const filtered = mode==='personal-topic' ? papers.filter(p=>personalMatches(p,topic)) : mode==='topic' ? papers.filter(p=>p.topics?.includes(topic)) : papers;
  const index = filtered.map(p=> ({p, text:searchTerms(p)}));
  const form = document.getElementById('filters');
  const input = document.getElementById('q');
  const select = document.getElementById('sort');
  const quartile = document.getElementById('quartile');
  const topicFilter = document.getElementById('topic-filter');
  const params = new URLSearchParams(location.search);
  input.value = params.get('q') || '';
  if (['recent','oldest','title','citations'].includes(params.get('sort'))) select.value = params.get('sort');
  if (quartile && ['Q1','Q2'].includes(params.get('quartile'))) quartile.value = params.get('quartile');
  if (topicFilter && topics.has(params.get('topic'))) topicFilter.value = params.get('topic');
  function redraw() {
    const words = normalize(input.value).trim().split(/\s+/).filter(Boolean).map(x=>x.replace(/^https?:\/\/(?:dx\.)?doi\.org\//,'').replace(/^doi:/,'')).filter(Boolean);
    const matches = index.filter(x=>words.every(w=>x.text.includes(w)) && (!quartile?.value || x.p.ranking?.quartile===quartile.value) && (!topicFilter?.value || personalMatches(x.p,topicFilter.value))).map(x=>x.p);
    const newest = (a,b) => sortDate(b).localeCompare(sortDate(a)) || byTitle(a,b);
    matches.sort((a,b)=>select.value === 'title' ? byTitle(a,b) :
      select.value === 'oldest' ? sortDate(a).localeCompare(sortDate(b)) || byTitle(a,b) :
      select.value === 'citations' ? citationCount(b)-citationCount(a) || newest(a,b) : newest(a,b));
    status.textContent = pluralize(matches.length,personal?'reference':'paper') + ' found';
    if (matches.length) results.replaceChildren(...matches.map(p=>makeCard(p,personal)));
    else showEmpty(filtered.length ? 'No references match those filters. Try a surname, title, DOI, or a shorter search.' : personal ? 'No references in the personal bibliography yet.' : 'No eligible references in this collection yet.',!filtered.length && mode==='topic');
    if (input.value.trim()) params.set('q',input.value); else params.delete('q');
    if (select.value !== 'recent') params.set('sort',select.value); else params.delete('sort');
    if (quartile?.value) params.set('quartile',quartile.value); else params.delete('quartile');
    if (topicFilter?.value) params.set('topic',topicFilter.value); else params.delete('topic');
    history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash);
  }
  form.addEventListener('submit',e=> {e.preventDefault();redraw();});
  form.addEventListener('input',redraw);
  form.addEventListener('reset',()=>setTimeout(redraw,0));
  redraw();
}

async function load(path) {
  const res = await fetch(base+'data/'+path,{cache:'no-cache'});
  if (!res.ok) throw Error('HTTP '+res.status);
  return res.json();
}

async function setup() {
  if (mode==='methods') return;
  try {
    if (mode==='personal' || mode==='personal-topic') {
      const [personal, guides, ranked] = await Promise.all([
        load('my-citations.json'),
        load('reading-guides.json').catch(()=>({})),
        load('papers.json').catch(()=>[]),
      ]);
      if (!Array.isArray(personal)) throw Error('Unexpected bibliography data');
      if (guides && typeof guides === 'object' && !Array.isArray(guides)) readingGuides = guides;
      if (Array.isArray(ranked)) {
        for (const paper of ranked) {
          if (hasDoi(paper?.doi) && paper.readingGuide) {
            readingGuides[paper.doi.toLowerCase()] = paper.readingGuide;
          }
        }
      }
      renderPapers(personal.filter(isPersonal),true);
      return;
    }
    const [data,citations,guides] = await Promise.all([
      load('papers.json'),
      mode==='home' ? Promise.resolve({}) : load('citation-text.json').catch(()=>({})),
      mode==='home' ? Promise.resolve({}) : load('reading-guides.json').catch(()=>({})),
    ]);
    if (guides && typeof guides === 'object' && !Array.isArray(guides)) readingGuides = guides;
    if (citations && typeof citations === 'object' && !Array.isArray(citations)) citationText = citations;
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
      load('my-citations.json').then(data=>{
        if(!Array.isArray(data))return;
        document.querySelectorAll('[data-personal-topic-count]').forEach(x=>{
          const count=data.filter(p=>isPersonal(p)&&personalMatches(p,x.dataset.personalTopicCount)).length;
          x.textContent=pluralize(count,'reference');
        });
      }).catch(()=>{});
      document.querySelector('[data-total]').textContent = String(papers.length).padStart(2,'0');
      document.querySelectorAll('[data-topic-count]').forEach(x=> {
        const n = papers.filter(p=>p.topics?.includes(x.dataset.topicCount)).length;
        x.textContent = n ? pluralize(n,'paper') : 'View papers';
      });
    } else renderPapers(papers);
  } catch (_) {
    if (status) {
      status.textContent = mode.startsWith('personal') ? 'Bibliography unavailable' : 'Catalogue unavailable';
      showEmpty(mode.startsWith('personal') ? 'Could not load the personal bibliography. Please reload this page to try again.' : 'Could not load the reference catalogue. Please reload this page to try again.');
    }
  }
}
setup();
