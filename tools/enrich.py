#!/usr/bin/env python3
"""Enrich reviewed papers with Crossref metadata and historical SCImago evidence."""
import argparse, datetime as dt, hashlib, html, json, math, re, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PANEL_URL = "https://zenodo.org/api/records/22954453/files/sjr_category_panel.parquet/content"
PANEL_DOI = "https://doi.org/10.5281/zenodo.22954453"
PANEL_MD5 = "2d07196095da725fa6443dcec806c477"
ANNUAL_OVERRIDES = json.loads(Path(__file__).with_name("annual-overrides.json").read_text())
TOPICS = {"shoreline-modelling","morphodynamics","wave-propagation","surfing-waves","wave-climate","shoreline-monitoring","bayesian-modelling"}

def load_panel(path):
    if not path.exists():
        path.parent.mkdir(parents=True,exist_ok=True)
        with urllib.request.urlopen(PANEL_URL,timeout=90) as f:
            path.write_bytes(f.read())
    with path.open("rb") as f:
        if hashlib.file_digest(f,"md5").hexdigest()!=PANEL_MD5:
            raise ValueError("Historical ranking panel failed its integrity check")
    import pyarrow.parquet as pq
    return pq.ParquetFile(path)

def issns(value):
    return {i.replace("-","") for i in re.findall(r"(?<!\d)\d{4}-?\d{3}[\dX](?!\d)",(value or "").upper())}

def ids(entry):
    return issns(" ".join(entry.get("ISSN",[])))

def year_for(entry):
    for k in ("published-print","published","published-online"):
        p=entry.get(k,{}).get("date-parts",[[]])
        if p and p[0]:
            return p[0][0]
    return None

def rank(panel, intents):
    counts=defaultdict(list)
    columns=["source_id","year","category_standardized","category_quartile_raw",
             "issn_print","issn_online","issn_raw","sjr_score","validation_status","source_type_standardized"]
    for batch in panel.iter_batches(columns=columns,batch_size=40000):
        for row in batch.to_pylist():
            if row["validation_status"]!="ok" or row["source_type_standardized"]!="journal":
                continue
            keys={(row["year"],i) for k in ("issn_print","issn_online","issn_raw") for i in issns(row[k])}
            for k in keys.intersection(intents):
                counts[k].append(row)
    return counts

def work(doi):
    u="https://api.crossref.org/works/"+urllib.parse.quote(doi,safe="/")
    req=urllib.request.Request(u,headers={"User-Agent":"CoastalReferenceTracker/1.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req,timeout=18) as f:
                return u,json.load(f)["message"]
        except (urllib.error.URLError, TimeoutError) as err:
            if attempt==2 or getattr(err,"code",None) in (400,404):
                raise
            time.sleep(2**(attempt+1))

def choose_rank(entry, by_key, ranking_year=None):
    year=ranking_year if ranking_year is not None else year_for(entry)
    ranked=[r for i in ids(entry) for r in by_key[(year,i)] if r["category_quartile_raw"] in ("Q1","Q2")]
    if not ranked:
        matches=[row for row in ANNUAL_OVERRIDES if row["year"]==year and row["issn"] in ids(entry)]
        return dict(system="SJR",**{k:v for k,v in matches[0].items() if k!="issn"}) if len(matches)==1 else None
    if len({r["source_id"] for r in ranked})!=1:
        return None
    preferred=("Ocean Engineering","Oceanography","Water Science and Technology","Earth-Surface Processes",
               "Geophysics","Atmospheric Science","Geology","Environmental Science (miscellaneous)",
               "Geography, Planning and Development")
    r=min(ranked,key=lambda r:(r["category_quartile_raw"],preferred.index(r["category_standardized"]) if r["category_standardized"] in preferred else 99,r["category_standardized"] or ""))
    out={"system":"SJR","year":year,"quartile":r["category_quartile_raw"],
         "category":r["category_standardized"],"source":f"https://www.scimagojr.com/journalsearch.php?q={r['source_id']}&tip=sid",
         "dataset":PANEL_DOI}
    if r["sjr_score"] is not None and math.isfinite(r["sjr_score"]):
        out["score"]=r["sjr_score"]
    return out

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("seeds",type=Path)
    parser.add_argument("--panel",type=Path,default=Path("/tmp/sjr_category_panel.parquet"))
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--pending",type=Path,required=True)
    parser.add_argument("--allow-2025-proxy-for-2026",action="store_true",help="Use verified 2025 Q1/Q2 for 2026 records only, while official SJR 2026 is unavailable")
    args=parser.parse_args()
    seeds=json.loads(args.seeds.read_text())
    dois=[p["doi"].strip().lower() for p in seeds]
    if len(set(dois))!=len(dois) or any(set(p["topics"])-TOPICS or not p["topics"] for p in seeds):
        raise ValueError("Duplicate DOI or unknown research topic")
    found={}; pending=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures=[pool.submit(work,doi) for doi in dois]
        for doi,f in zip(dois,futures):
            try:
                found[doi]=f.result()
            except Exception as e:
                pending.append({"doi":doi,"reason":f"Crossref lookup: {e}"})
    intent={(year_for(e),i) for _,e in found.values() for i in ids(e)}
    if args.allow_2025_proxy_for_2026:
        intent.update((2025,i) for _,e in found.values() if year_for(e)==2026 for i in ids(e))
    ranked=rank(load_panel(args.panel),intent)
    final=[]
    for seed,doi in zip(seeds,dois):
        if doi not in found:
            continue
        url,e=found[doi]
        ranking=choose_rank(e,ranked)
        same_year_known=any(ranked[(year_for(e),i)] for i in ids(e))
        if not ranking and args.allow_2025_proxy_for_2026 and year_for(e)==2026 and not same_year_known:
            ranking=choose_rank(e,ranked,ranking_year=2025)
            if ranking:
                ranking["provisional"]=True
        if e.get("type")!="journal-article" or not ranking:
            pending.append({"doi":doi,"year":year_for(e),"reason":"Not a journal article or no unambiguous Q1/Q2 evidence for this year"})
            continue
        skip={"doi","title","authors","journal","year","ranking","citations"}
        d={k:v for k,v in seed.items() if k not in skip}
        d.update(doi=doi,title=html.unescape(e["title"][0]),journal=html.unescape(e["container-title"][0]),year=year_for(e),
                 authors=[a.get("name") or " ".join(v for v in [a.get("given"),a.get("family")] if v) for a in e.get("author",[])],
                 ranking=ranking)
        if isinstance(e.get("is-referenced-by-count"),int):
            d["citations"]={"count":e["is-referenced-by-count"],"source":"Crossref","asOf":str(dt.datetime.now(dt.timezone.utc).date()),"url":url}
        final.append(d)
    args.output.write_text(json.dumps(sorted(final,key=lambda p:(-p["year"],p["doi"])),ensure_ascii=False,indent=2)+"\n")
    args.pending.write_text(json.dumps(pending,indent=2)+"\n")
    print(f"{len(final)} eligible; {len(pending)} excluded/pending.")
if __name__=="__main__":
    main()
