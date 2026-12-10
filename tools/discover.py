#!/usr/bin/env python3
"""Find Crossref candidates for editorial review; never modify the live bibliography."""
import argparse
import concurrent.futures
import datetime as dt
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

TOPICS = {
    "shoreline-modelling": ("equilibrium shoreline change model", "shoreline evolution forecast beach erosion"),
    "morphodynamics": ("beach morphodynamics embayed beaches rotation", "coastal morphological change sediment transport shoreline"),
    "wave-propagation": ("nearshore wave propagation shoaling breaking boussinesq", "wave transformation reef surf zone"),
    "surfing-waves": ("surfability surf breaks peel angle surfing waves", "surfing wave quality reefs coastal engineering"),
    "wave-climate": ("future ocean wave climate climate change coastal projections", "wave climate hindcast extremes COWCLIP"),
    "shoreline-monitoring": ("satellite derived shoreline beach monitoring CoastSat", "video monitoring coastal shoreline uncertainty"),
    "bayesian-modelling": ("Bayesian shoreline model uncertainty prediction", "Bayesian coastal morphodynamic model calibration"),
}
ROOT = Path(__file__).resolve().parents[1]

def fetch(topic, term, since, rows):
    params = {"query.bibliographic": term, "rows": rows,
              "filter": f"from-index-date:{since},type:journal-article",
              "select": "DOI,title,author,container-title,published,published-print,published-online,ISSN,type"}
    url = "https://api.crossref.org/works?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "CoastalReferenceTracker/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return topic, json.load(resp)["message"]["items"]

def record(entry):
    def first(k):
        return next(iter(entry.get(k) or []), "")
    def date_parts(k):
        p = entry.get(k, {}).get("date-parts", [[]])
        return p[0] if p and p[0] else None
    d = date_parts("published-print") or date_parts("published") or date_parts("published-online")
    if not d or not first("title") or not first("container-title"):
        return None
    return {"doi": entry["DOI"].lower(), "title": first("title"), "year": d[0],
            "authors": [a.get("name") or " ".join(v for v in [a.get("given"),a.get("family")] if v)
                        for a in entry.get("author", [])],
            "journal": first("container-title"), "issns": entry.get("ISSN", []),
            "topics": [], "status": "needs_relevance_and_publication_year_quartile_review"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--since", type=dt.date.fromisoformat,
                        default=dt.date.today()-dt.timedelta(days=14))
    parser.add_argument("--rows", type=int, default=30)
    parser.add_argument("--catalogue", type=Path, default=ROOT/"docs/data/papers.json")
    parser.add_argument("--output", type=Path, default=Path("candidates.json"))
    args=parser.parse_args()
    known={p["doi"].lower() for p in json.loads(args.catalogue.read_text())} if args.catalogue.exists() else set()
    merged={}; errors=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        futures={pool.submit(fetch,k,q,args.since,args.rows):(k,q) for k,qs in TOPICS.items() for q in qs}
        for fut in concurrent.futures.as_completed(futures):
            try:
                topic, items=fut.result()
            except Exception as e:
                errors.append(f"{futures[fut][0]}: {e}")
                continue
            for entry in items:
                doi=entry.get("DOI","").lower()
                if not re.fullmatch(r"10\.\d{4,9}/\S+",doi) or doi in known:
                    continue
                rec=record(entry)
                if rec:
                    out=merged.setdefault(doi,rec)
                    if topic not in out["topics"]:
                        out["topics"].append(topic)
    for entry in merged.values():
        entry["topics"].sort()
    args.output.write_text(json.dumps({"since":str(args.since),"errors":sorted(errors),
       "candidates":sorted(merged.values(),key=lambda x:(-x["year"],x["doi"]))},
       ensure_ascii=False,indent=2)+"\n")
    print(f"{len(merged)} unverified candidates; {len(errors)} search errors",file=sys.stderr)
    return 1 if errors else 0

if __name__=="__main__":
    sys.exit(main())
