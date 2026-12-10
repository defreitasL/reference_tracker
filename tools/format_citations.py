#!/usr/bin/env python3
"""Generate full AGU-style author–date citations for Crossref journal records."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import html
import json
from pathlib import Path
import re
import sys

from enrich import work


def clean(value):
    """Normalize spaces and remove metadata markup, not meaningful punctuation."""
    return ' '.join(html.unescape(re.sub(r'</?(?:jats:)?(?:i|b|em|strong|sub|sup|italic|bold|scp)(?:\s[^>]*)?>', '', str(value or ''), flags=re.I)).split())


def initials(given):
    def initial(part):
        return part[0] + '.' if part else ''
    return ' '.join('-'.join(initial(chunk) for chunk in word.split('-')) for word in re.findall(r"[^\W\d_]+(?:-[^\W\d_]+)*", clean(given), re.UNICODE))


def author_name(author):
    full = clean(author.get('name'))
    if full:
        return full
    family = clean(author.get('family'))
    given = initials(author.get('given'))
    suffix = clean(author.get('suffix'))
    return ', '.join(part for part in (family, given, suffix) if part)


def author_list(authors):
    names = [name for a in authors if (name := author_name(a))]
    if len(names) >= 2:
        return ', '.join(names[:-1]) + ', & ' + names[-1]
    return next(iter(names), '')


def format_citation(meta, row):
    auth = author_list(meta.get('author', []))
    if not auth:
        raise ValueError('Missing author names')
    title = clean(next(iter(meta.get('title', [])), row['title']))
    journal = clean(next(iter(meta.get('container-title', [])), row['journal']))
    volume = clean(meta.get('volume'))
    issue = clean(meta.get('issue'))
    loc = clean(meta.get('page') or meta.get('article-number'))
    issue = '(' + issue.replace('--','–').replace('-','–') + ')' if issue else ''
    fields = [journal, (volume+issue if volume else ''), loc.replace('--','–') if loc else '']
    doi = row['doi'].lower()
    text = auth + ' (' + str(row['year']) + '). ' + title
    if not title.endswith(('.', '?', '!')):
        text += '.'
    return text + ' ' + ', '.join(field for field in fields if field) + '. https://doi.org/' + doi


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('catalogue',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    rows = json.loads(args.catalogue.read_text())
    output = json.loads(args.output.read_text()) if args.output.exists() else {}
    output = {k:v for k,v in output.items() if k in {r['doi'].lower() for r in rows}}
    selected = [r for r in rows if r['doi'].lower() not in output]
    errors = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [pool.submit(work, r['doi']) for r in selected]
        for row, future in zip(selected, futures):
            try:
                _, meta = future.result()
                if meta['DOI'].lower()!=row['doi'].lower():
                    raise ValueError('DOI mismatch')
                output[row['doi'].lower()] = format_citation(meta, row)
            except Exception as e:
                errors.append(f"{row['doi']}: {e}")
    args.output.write_text(json.dumps(output,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    print(f'{len(output)} citations; {len(errors)} errors.','\n'.join(errors))
    return bool(errors)

if __name__ == '__main__':
    sys.exit(main())
