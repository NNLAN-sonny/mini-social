"""Paginate public archives without a fixed article quota. Output metadata for editorial review."""
import argparse
from datetime import datetime
import hashlib
import json
import re
import urllib.parse
from crawl_articles import ROOT, Fetcher, Page, canonical, clean, read_json, title_key, write_json

# Only endpoints observed during collection. No credentials or unofficial mirrors.
ARCHIVES = [
    ('helpsme','support','https://helpsme.misa.vn/2026/wp-json/wp/v2/ht-kb',['lỗi']),
    ('itsystems','infra','https://itsystems.vn/wp-json/wp/v2/posts',['Windows','SQL Server']),
    ('fast','tax','https://fast.com.vn/wp-json/wp/v2/posts',['thuế','kế toán','ERP']),
    ('webketoanvn','community','https://webketoan.vn/wp-json/wp/v2/posts',['']),
]
HTML_ARCHIVES = ['https://vacom.com.vn/tin-tuc','https://vacom.com.vn/ho-tro-ke-khai-thue','https://vacom.com.vn/phan-mem-htkk']

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--since',default='2025-01-01')
    parser.add_argument('--until',default='2027-01-01',help='Exclusive date boundary')
    parser.add_argument('--max-pages',type=int,default=0,help='0 means continue until exhausted/date boundary/repeated page')
    parser.add_argument('--delay',type=float,default=1.5)
    parser.add_argument('--timeout',type=float,default=20)
    parser.add_argument('--source',action='append',choices=['helpsme','itsystems','fast','webketoanvn','vacom'],help='Optional source filter; repeat for several sources')
    args=parser.parse_args()
    datetime.fromisoformat(args.since); datetime.fromisoformat(args.until)
    if not 1<=args.delay<=2 or args.max_pages<0 or args.since>=args.until:
        parser.error('Invalid date range, page bound or delay (must be 1–2 seconds)')
    f=Fetcher(args.delay,args.timeout)
    candidates=[]; seen_urls=set(); seen_titles=set(); stops=[]
    existing_logs=read_json(ROOT/'request_log.json') if (ROOT/'request_log.json').exists() else []
    def checkpoint():
        write_json(ROOT/'archive_candidates.json',candidates)
        write_json(ROOT/'archive_progress.json',dict(preferredSince=args.since,untilExclusive=args.until,fixedArticleQuota=None,stops=stops))
        write_json(ROOT/'request_log.json',existing_logs+f.requests)
    def add(item):
        try: url=canonical(item['url'])
        except (ValueError,TypeError): return
        key=title_key(item['title'])
        if url in seen_urls or key in seen_titles: return
        seen_urls.add(url); seen_titles.add(key)
        item.update(url=url,requiresEditorialReview=True)
        candidates.append(item)
    for sid,group,base,terms in ARCHIVES:
        if args.source and sid not in args.source: continue
        for term in terms:
            page=1; fingerprints=set()
            while not args.max_pages or page<=args.max_pages:
                params=dict(per_page=100,page=page,orderby='date',order='desc',after=args.since+'T00:00:00',before=args.until+'T00:00:00',_fields='id,link,date,modified,title')
                if term: params['search']=term
                endpoint=base+'?'+urllib.parse.urlencode(params)
                raw,log=f.get(endpoint,sid,'archive-api')
                if raw is None:
                    if page>1 and log.get('httpStatus')==400:
                        log.update(status='END',reason='Provider pagination exhausted')
                    stops.append(dict(source=sid,query=term,page=page,reason=log.get('reason'))); break
                try:
                    data=json.loads(raw)
                    if not isinstance(data,list): raise ValueError('Response is not an article array')
                except (ValueError,TypeError) as error:
                    log.update(status='FAILED',reason=str(error)); stops.append(dict(source=sid,query=term,page=page,reason=str(error))); break
                fingerprint=hashlib.sha256(json.dumps([x.get('id') for x in data]).encode()).hexdigest()
                if not data or fingerprint in fingerprints:
                    stops.append(dict(source=sid,query=term,page=page,reason='Empty or repeated page')); break
                fingerprints.add(fingerprint)
                for x in data:
                    date=x.get('date')
                    if date and args.since<=date[:10]<args.until:
                        add(dict(source=sid,group=group,url=x['link'],title=clean(x['title']['rendered']),sourceDate=date,modifiedAt=x.get('modified'),discoveredVia=endpoint,responseSha256=log['sha256']))
                checkpoint()
                if len(data)<100:
                    stops.append(dict(source=sid,query=term,page=page,reason='Last partial page')); break
                page+=1
    for base in HTML_ARCHIVES:
        if args.source and 'vacom' not in args.source: continue
        page=1; fingerprints=set()
        while not args.max_pages or page<=args.max_pages:
            endpoint=base+'?page='+str(page)
            raw,log=f.get(endpoint,'vacom','archive-html')
            if raw is None: stops.append(dict(source='vacom',archive=base,page=page,reason=log.get('reason'))); break
            links=[]
            for heading in re.findall(r'<h[23]\b[^>]*>.*?</h[23]>',raw,re.I|re.S):
                match=re.search(r'<a\b[^>]*href=[\"\']([^\"\']+)[\"\'][^>]*>(.*?)</a>',heading,re.I|re.S)
                if match:
                    url=urllib.parse.urljoin(base,match[1]); title=clean(match[2])
                    if title and urllib.parse.urlsplit(url).hostname=='vacom.com.vn' and canonical(url) not in seen_urls:
                        links.append((url,title))
            fingerprint=hashlib.sha256(json.dumps(links).encode()).hexdigest()
            if not links or fingerprint in fingerprints:
                stops.append(dict(source='vacom',archive=base,page=page,reason='No new article headings/repeated page')); break
            fingerprints.add(fingerprint); dated=[]
            for url,title in links:
                body,article_log=f.get(url,'vacom','archive-html-date')
                if body is None: continue
                doc=Page(); doc.feed(body)
                match=re.search(r'Đăng vào\s+(\d{2}/\d{2}/\d{4})',doc.text)
                date=datetime.strptime(match[1],'%d/%m/%Y').date().isoformat() if match else doc.date
                if not date: continue
                dated.append(date[:10])
                if args.since<=date[:10]<args.until:
                    add(dict(source='vacom',group='tax',url=url,title=title,sourceDate=date,discoveredVia=endpoint,responseSha256=article_log['sha256']))
            checkpoint()
            if dated and max(dated)<args.since:
                stops.append(dict(source='vacom',archive=base,page=page,reason='Reached older publication dates')); break
            page+=1
    checkpoint()
    print(f'{len(candidates)} unique dated candidates. No fixed article quota; review before adding to editorial.json.')

if __name__=='__main__': main()
