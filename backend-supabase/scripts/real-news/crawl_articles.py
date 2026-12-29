"""Collect public sources and render the existing mini_social SQL seed. Python 3.11+, stdlib only."""
from __future__ import annotations
import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
UA = 'Mozilla/5.0 (compatible; MiniSocialSourceSeed/1.0; public editorial research)'
GROUPS = {'tax': 'Chính sách Thuế – Kế toán', 'support': 'Khắc phục lỗi phần mềm kế toán',
          'infra': 'Hạ tầng IT doanh nghiệp', 'community': 'Thảo luận cộng đồng thực chiến'}
NS = uuid.UUID('42bc3a3e-f46a-41e3-91ac-6b87e8d5fa61')
BLOCKED_CODES = {401, 403, 406, 429}

def now():
    return datetime.now(timezone.utc).isoformat()

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))

def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temp.replace(path)

def clean(value):
    value = re.sub(r'<(script|style)\b[^>]*>.*?</\1>', ' ', value, flags=re.I | re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', value))).strip()

def canonical(url):
    p = urllib.parse.urlsplit(html.unescape(url))
    if p.scheme != 'https' or not p.hostname or p.username or p.password:
        raise ValueError(f'Invalid source URL: {url}')
    query = [(k, v) for k, v in urllib.parse.parse_qsl(p.query) if not k.lower().startswith(('utm_', 'fbclid', 'gclid'))]
    return urllib.parse.urlunsplit(('https', p.netloc.lower(), p.path.rstrip('/') or '/', urllib.parse.urlencode(query), ''))

def title_key(value):
    value = unicodedata.normalize('NFKC', value).casefold()
    return ''.join(c for c in value if c.isalnum())

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.parts = []
        self.date = None
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript'):
            self.skip += 1
        attrs = dict(attrs)
        if tag == 'meta' and (attrs.get('property') == 'article:published_time' or attrs.get('name') == 'date'):
            self.date = attrs.get('content')
    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript') and self.skip:
            self.skip -= 1
    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)
    @property
    def text(self):
        return re.sub(r'\s+', ' ', ' '.join(self.parts)).strip()

class Fetcher:
    def __init__(self, delay=1.5, timeout=20):
        self.delay = delay
        self.timeout = timeout
        self.last = None
        self.requests = []
    def get(self, url, source, phase):
        if self.last is not None:
            time.sleep(self.delay)
        self.last = time.monotonic()
        row = dict(source=source, url=url, phase=phase, checkedAt=now())
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=self.timeout) as response:
                data = response.read(8_000_001)
                if len(data) > 8_000_000:
                    raise ValueError('Response exceeded 8 MB limit')
                text = data.decode(response.headers.get_content_charset() or 'utf-8', errors='replace')
                if re.search(r'<title>\s*(Just a moment|Access denied|Attention Required)', text, re.I):
                    row.update(status='BLOCKED', reason='Challenge/access-denied page returned HTTP 200')
                    text = None
                else:
                    row.update(status='OK', httpStatus=response.status, finalUrl=response.url,
                               sha256=hashlib.sha256(data).hexdigest(), bytes=len(data))
        except urllib.error.HTTPError as error:
            row.update(status='BLOCKED' if error.code in BLOCKED_CODES else 'FAILED', httpStatus=error.code, reason=str(error))
            text = None
        except Exception as error:
            row.update(status='FAILED', reason=str(error))
            text = None
        self.requests.append(row)
        print(source, phase, row['status'], row.get('reason', ''), flush=True)
        return text, row

def parse_open(raw):
    """RSS/Atom, WordPress posts/custom types, or Reddit listing/comment JSON."""
    result = []
    if raw.lstrip().startswith(('[', '{')):
        data = json.loads(raw)
        if isinstance(data, list) and data and isinstance(data[0], dict) and 'title' in data[0]:
            for item in data:
                result.append(dict(title=clean(item['title'].get('rendered', '')), url=item.get('link'), sourceDate=item.get('date_gmt')))
        else:
            listings = data if isinstance(data, list) else [data]
            for listing in listings:
                for child in listing.get('data', {}).get('children', []):
                    item = child.get('data', {})
                    if child.get('kind') == 't3':
                        result.append(dict(title=item['title'], url='https://www.reddit.com' + item['permalink'], sourceDate=item.get('created_utc')))
        return result
    tree = ET.fromstring(raw)
    for item in tree.findall('.//item'):
        result.append(dict(title=clean(item.findtext('title') or ''), url=item.findtext('link'), sourceDate=item.findtext('pubDate')))
    ns = {'a': 'http://www.w3.org/2005/Atom'}
    for item in tree.findall('a:entry', ns):
        link = item.find('a:link', ns)
        result.append(dict(title=clean(item.findtext('a:title', '', ns)), url=link.get('href') if link is not None else None, sourceDate=item.findtext('a:updated', '', ns)))
    return result

def discover(fetcher, sources):
    candidates = []
    seen_urls, seen_titles = set(), set()
    for source in sources:
        found = []
        html_pages = []
        for endpoint in source['endpoints']:
            raw, log = fetcher.get(endpoint, source['id'], 'discovery')
            if raw is None:
                continue
            try:
                found = parse_open(raw)
            except (ET.ParseError, ValueError, KeyError, TypeError):
                found = []
            if not found:
                log['note'] = 'No usable open-feed entries; defer HTML fallback until all configured open endpoints have been attempted'
                html_pages.append((endpoint, raw, log))
            else:
                break
        if not found and html_pages:
            # All RSS/API candidates were tried first, including HTTP-200 HTML soft errors.
            endpoint, raw, log = html_pages[-1]
            log['note'] = 'HTML fallback: candidate links only; article review required'
            links = re.findall(r'<a\b[^>]*href=[\"\']([^\"\']+)[\"\'][^>]*>(.*?)</a>', raw, re.I | re.S)
            for href, label in links:
                url = urllib.parse.urljoin(endpoint, html.unescape(href))
                if urllib.parse.urlsplit(url).hostname == urllib.parse.urlsplit(endpoint).hostname and len(clean(label)) >= 30:
                    found.append(dict(title=clean(label), url=url, sourceDate=None))
        added = 0
        for item in found:
            try:
                url, key = canonical(item['url']), title_key(item['title'])
            except (ValueError, TypeError):
                continue
            if url in seen_urls or key in seen_titles:
                continue
            seen_urls.add(url); seen_titles.add(key)
            item.update(url=url, source=source['id'], group=source['group'], discoveredVia=endpoint)
            candidates.append(item); added += 1
        if found:
            log['candidates'] = added
    return candidates

def refresh(fetcher, records):
    evidence = []
    for item in records:
        endpoints = [item['url'].rstrip('/') + '.json'] if item['source'] == 'reddit' else []
        endpoints.append(item['url'])
        for endpoint in endpoints:
            raw, log = fetcher.get(endpoint, item['source'], 'article')
            if raw is None:
                continue
            if endpoint.endswith('.json'):
                try:
                    listings = json.loads(raw)
                    post = listings[0]['data']['children'][0]['data']
                    text = post['title'] + ' ' + post.get('selftext', '')
                except (ValueError, KeyError, IndexError, TypeError):
                    log.update(status='FAILED', reason='Not a Reddit post JSON response')
                    continue
            else:
                page = Page(); page.feed(raw); text = page.text
                if page.date:
                    log['sourceDate'] = page.date
            # Reject soft errors and landing pages; never turn a 200 challenge into evidence.
            if len(text) < 250 or re.search(r'^(404|Access Denied|Just a moment)', text, re.I):
                log.update(status='FAILED', reason='No usable article text')
                continue
            log['identifierChecks'] = {code: code.casefold() in text.casefold() for code in identifiers(item)}
            log['textSha256'] = hashlib.sha256(text.encode()).hexdigest()
            evidence.append(dict(url=item['url'], source=item['source'], **{k:v for k,v in log.items() if k not in ('url','source')}))
            break
        else:
            evidence.append(dict(url=item['url'], source=item['source'], status='UNVERIFIED', checkedAt=now(), reason='All direct fetch methods failed; see external evidence if present'))
    return evidence

def identifiers(item):
    return sorted(set(re.findall(r'\b(?:KB\d{6,8}|CVE-\d{4}-\d{4,7}|0x[0-9a-fA-F]{8})\b', item['title'] + ' ' + item['summary'], re.I)))

def document(item):
    def paragraph(text, marks=None):
        node = dict(type='text', text=text)
        if marks:
            node['marks'] = marks
        return dict(type='paragraph', content=[node])
    source = f"Nguồn: {item['sourceName']}."
    if item.get('sourceDate'):
        source += f" Ngày ghi tại nguồn: {item['sourceDate']}."
    if item['group'] == 'community':
        source += ' Nội dung cộng đồng; các ý kiến cần được đối chiếu với tài liệu chính thức.'
    return dict(type='doc', content=[
        dict(type='heading', attrs={'level':1,'sectionKind':'description'}, content=[dict(type='text',text='Tóm tắt')]),
        paragraph(item['summary']),
        dict(type='heading', attrs={'level':1,'sectionKind':'resolution'}, content=[dict(type='text',text='Nguồn tham khảo')]),
        paragraph(source),
        paragraph(item['url'], [dict(type='link',attrs=dict(href=item['url'],target='_blank',rel='noopener noreferrer'))])])

MISA_SOURCES = {'amis','meinvoice','helpsme','misa'}
MISA_ALLOWED_CATEGORIES = {'technical_troubleshooting','general_accounting'}

def editorial_fingerprint(item):
    return hashlib.sha256(json.dumps(dict(title=item['title'],summary=item['summary']),ensure_ascii=False,sort_keys=True).encode()).hexdigest()

def validate_misa_policy(records, policy=None):
    if not any(r['source'] in MISA_SOURCES for r in records):
        return
    policy = policy if policy is not None else read_json(ROOT/'misa_review.json')
    reviews = {canonical(r['url']):r for r in policy['reviews']}
    assert len(reviews)==len(policy['reviews']), 'Duplicate MISA review URL'
    for item in records:
        if item['source'] not in MISA_SOURCES:
            continue
        url=canonical(item['url'])
        review=reviews.get(url)
        assert review is not None, f'MISA article requires explicit scope review: {url}'
        assert review['source']==item['source'], f'MISA review source mismatch: {url}'
        assert review['decision']=='keep' and review['category'] in MISA_ALLOWED_CATEGORIES, f'MISA article excluded by content policy: {url}'
        assert review.get('editorialSha256')==editorial_fingerprint(item), f'MISA editorial changed; re-review scope: {url}'

def retired_misa_articles():
    retired=[]
    for r in read_json(ROOT/'misa_review.json')['reviews']:
        if r['decision']!='exclude':
            continue
        url=canonical(r['url'])
        assert r['source'] in MISA_SOURCES, 'Retirement restricted to reviewed MISA sources'
        assert r['articleId']==str(uuid.uuid5(NS,'article:'+url)), 'Retired article ID must match original seed URL'
        assert r['revisionId']==str(uuid.uuid5(NS,'revision:'+url)), 'Retired revision ID must match original seed URL'
        retired.append(dict(url=url,title=r['title'],articleId=r['articleId'],revisionId=r['revisionId']))
    return retired

def write_misa_review():
    policy=read_json(ROOT/'misa_review.json')
    names={'technical_troubleshooting':'Khắc phục lỗi kỹ thuật','general_accounting':'Kiến thức áp dụng chung','misa_product_workflow_or_feature':'Tính năng/thao tác riêng MISA'}
    lines=['# Rà soát nội dung MISA','',policy['rule'],'',
           f"Đã rà {len(policy['reviews'])} bài: giữ {sum(r['decision']=='keep' for r in policy['reviews'])}, loại {sum(r['decision']=='exclude' for r in policy['reviews'])}.",'',
           'Bài hỗn hợp được đánh giá theo mục đích chính: xử lý lỗi SQL/Windows/kết xuất/kết nối được giữ; cách chọn phân hệ, trường, mẫu, bảng lương hoặc lấy số liệu báo cáo MISA được loại. Tên nguồn và URL gốc vẫn được giữ để phân biệt phạm vi tài liệu.','']
    for decision,label in [('keep','Bài giữ lại'),('exclude','Bài loại khỏi seed')]:
        lines += ['## '+label,'','| Bài và nguồn | Phân loại | Lý do |','|---|---|---|']
        for r in policy['reviews']:
            if r['decision']==decision:
                lines.append(f"| [{r['title'].replace('|','/')} ]({r['url']}) | {names[r['category']]} | {r['reason'].replace('|','/')} |")
        lines.append('')
    lines += ['## Chạy lại và dữ liệu đã nhập','',
              'Validator yêu cầu mỗi bài MISA được duyệt URL, phân loại và hash tiêu đề/tóm tắt. Bài mới hoặc nội dung đổi cần được rà lại trong misa_review.json trước build. Bài đã loại không thể tự quay lại seed bằng discover/refresh.','',
              'Seed mới có danh sách ID bài MISA bị loại để lưu trữ bản công khai cũ còn nguyên: đúng ID bài, đúng revision seed, tiêu đề gốc, row_version ban đầu và không có nháp đang làm. Bản đã chỉnh sửa, xuất bản revision mới hoặc đang có nháp được giữ để rà thủ công; NOTICE ghi số chưa lưu trữ. Không xóa lịch sử hay sửa schema. Chưa thực hiện thao tác trên database thật.','']
    (ROOT/'misa_review.md').write_text('\n'.join(lines),encoding='utf-8')

def validate_classification(item):
    tags = item['tagNames']
    assert item['articleType'] in {'news','issue','training'}, 'Invalid article type'
    assert isinstance(tags,list) and 1 <= len(tags) <= 10, 'Invalid tag count'
    assert all(isinstance(t,str) and 1 <= len(t.strip()) <= 100 for t in tags), 'Invalid tag name'
    assert len({' '.join(t.split()).lower() for t in tags}) == len(tags), 'Duplicate normalized tag'
    if item['source'] == 'vacom':
        policy = read_json(ROOT/'vacom_tag_review.json')
        reviewed = {canonical(r['url']):r for r in policy['articles']}.get(item['url'])
        assert reviewed is not None, 'VACOM article requires classification review'
        assert reviewed['articleId'] == item['articleId'], 'VACOM reviewed ID mismatch'
        assert item['articleType'] == reviewed['proposal']['articleType'] and tags == reviewed['proposal']['tagNames'], 'VACOM classification differs from approved review'
        item['previousClassification'] = reviewed['currentSeed']
        item['classificationRevisionId'] = str(uuid.uuid5(NS,policy['classificationVersion']+':'+item['url']))

def validate(records, sources, evidence, external):
    by_source = {s['id']:s for s in sources}
    assert len(by_source) == len(sources), 'Duplicate source ID'
    assert records, 'No editorial records'
    assert set(r['group'] for r in records) == set(GROUPS), 'All four requested groups must be represented'
    seen_urls, seen_titles, seen_source_titles, seen_editions = set(), set(), set(), set()
    direct = {canonical(e['url']):e for e in evidence if e['status'] == 'OK'}
    fallback = {canonical(e['url']):e for e in external if e['status'] == 'RETRIEVED'}
    mapped = []
    for item in records:
        item = item.copy()
        url = canonical(item['url']); title = title_key(item['title'])
        assert url not in seen_urls and title not in seen_titles, 'Duplicate URL/title'
        seen_urls.add(url); seen_titles.add(title)
        source_title = item.get('sourceTitleKey')
        if source_title:
            assert source_title not in seen_source_titles, f'Duplicate original title: {url}'
            seen_source_titles.add(source_title)
        edition = re.sub(r'(?<=misa.vn)/20\d\d/', '/{edition}/',url) if 'helpsme.misa.vn' in url else url
        assert edition not in seen_editions, f'Duplicate edition of the same help article: {url}'
        seen_editions.add(edition)
        assert 1 <= len(item['title']) <= 200
        assert 300 <= len(item['summary']) <= 800, (item['title'], len(item['summary']))
        assert item['source'] in by_source and item['group'] in GROUPS
        allowed = urllib.parse.urlsplit(by_source[item['source']]['base']).hostname.removeprefix('www.')
        assert urllib.parse.urlsplit(url).hostname.removeprefix('www.') == allowed, 'Source host mismatch'
        assert url in direct or url in fallback, f'No retrieved evidence: {url}'
        if url in direct:
            assert all(direct[url].get('identifierChecks',{}).values()), f'Identifier missing from retrieved article: {url}'
        item.update(url=url, sourceName=by_source[item['source']]['name'], groupName=GROUPS[item['group']],
                    articleId=str(uuid.uuid5(NS,'article:'+url)), revisionId=str(uuid.uuid5(NS,'revision:'+url)),
                    articleType=item.get('articleType') or ('issue' if item['group']=='support' else 'news'), errorCodes=identifiers(item))
        item['tagNames'] = item.get('tagNames', [item['groupName']])
        validate_classification(item)
        item['contentDoc'] = document(item)
        mapped.append(item)
    validate_misa_policy(records)
    return mapped

def report(sources, records, requests, evidence, external):
    selected = Counter(r['source'] for r in records)
    direct = Counter(e['source'] for e in evidence if e['status']=='OK')
    external_urls = {canonical(e['url']) for e in external if e['status']=='RETRIEVED'}
    direct_urls = {canonical(e['url']) for e in evidence if e['status']=='OK'}
    fallback = Counter(r['source'] for r in records if canonical(r['url']) not in direct_urls and canonical(r['url']) in external_urls)
    inventory = read_json(ROOT/'collection_inventory.json') if (ROOT/'collection_inventory.json').exists() else None
    misa_policy = read_json(ROOT/'misa_review.json')
    return dict(generatedAt=now(), total=len(records), groups=dict(Counter(r['group'] for r in records)),
        vacomClassification=dict(total=44,articleTypes={'news':40,'issue':1,'training':3},typeChanges=13,appliedToSeed=True,databaseApplied=False,detailsFile='vacom_tag_review.md'),
        misaReview=dict(reviewed=len(misa_policy['reviews']),kept=sum(r['source'] in MISA_SOURCES for r in records),
                        excluded=sum(r['decision']=='exclude' for r in misa_policy['reviews']),
                        allowedCategories=sorted(MISA_ALLOWED_CATEGORIES),detailsFile='misa_review.md'),
        candidateReview=dict(total=inventory['totalCandidates'],counts=inventory['counts']) if inventory else None,
        collectionPolicy=dict(preferredYears=[2025,2026],fixedArticleLimit=None,fixedGroupQuota=None),
        datedInPreferredYears=sum(bool(re.search(r'202[56]',str(r.get('sourceDate') or ''))) for r in records),
        sources=[dict(source=s['id'],name=s['name'],base=s['base'],selected=selected[s['id']],directRetrieved=direct[s['id']],externalRetrievedFallback=fallback[s['id']]) for s in sources],
        limitations=['Editorial summaries are reviewed Vietnamese paraphrases. Discovery does not automatically publish new stories.',
                      'Dates absent at source remain null. SQL published_at is import time, not original publication time.',
                      'Direct fetch failure is retained even when a separately retrieved web source supports the summary.'],
        failedRequests=[r for r in requests if r.get('status') in ('FAILED','BLOCKED')], requests=requests)

def write_report(value):
    write_json(ROOT/'crawl_report.json', value)
    lines = ['# Báo cáo thu thập', '', f"Lần cập nhật báo cáo (UTC): {value['generatedAt']}", '',
             f"Tổng: **{value['total']} bài**. Không áp trần số bài hoặc quota cố định theo nhóm; ưu tiên 2025–2026 theo yêu cầu cập nhật.",
             f"Có {value['datedInPreferredYears']} bài có ngày nguồn trong 2025–2026. Tóm tắt 300–800 ký tự, chưa tính dòng nguồn.", '',
             '| Nhóm | Số bài |','|---|---:|']
    for group,count in value['groups'].items():
        lines.append(f'| {GROUPS[group]} | {count} |')
    lines += ['', '| Nguồn | Được chọn | Đã lấy qua HTTP/RSS/API | Nguồn web đã đọc khi HTTP lỗi |', '|---|---:|---:|---:|']
    for source in value['sources']:
        lines.append(f"| {source['name']} | {source['selected']} | {source['directRetrieved']} | {source['externalRetrievedFallback']} |")
    lines += ['', '## Phân loại VACOM đã áp dụng vào seed', '', '44 bài: 40 Tin tức, 1 Báo lỗi, 3 Đào tạo; 13 bài đổi loại. Tag theo bảng vacom_tag_review.json; SQL tái sử dụng normalized_name, chỉ tạo nhãn còn thiếu và dừng nếu nhãn đã ngừng hoạt động. Bản seed cũ còn nguyên được nâng cấp bằng revision mới; giữ bài đã biên tập hoặc có nháp. Chưa chạy database thật.', '']
    scope=value['misaReview']
    lines += ['', '## Phạm vi bài MISA', '',
              f"Rà {scope['reviewed']} bài MISA: giữ {scope['kept']} bài khắc phục lỗi kỹ thuật hoặc kiến thức kế toán áp dụng chung; loại {scope['excluded']} bài tính năng/thao tác riêng trên MISA. misa_review.md/json ghi quyết định từng URL.",
              'Validator chặn bài MISA chưa được duyệt hoặc đã bị loại; thay đổi nội dung cũng cần rà lại. Seed có bước lưu trữ các bản đã nhập còn nguyên, giữ bản đã chỉnh sửa hoặc có nháp để kiểm tra thủ công.', '']
    if value.get('candidateReview'):
        lines += ['', '## Rà soát ứng viên mở rộng', '',
                  f"Đã ghi nhận {value['candidateReview']['total']} URL ứng viên ở các archive/API mở rộng; collection_inventory.json có URL, ngày nguồn và trạng thái từng mục. Đây không phải danh sách đầy đủ mọi bài trên các website.", '',
                  '| Trạng thái | Số URL |', '|---|---:|']
        for status,count in value['candidateReview']['counts'].items():
            lines.append(f'| {status} | {count} |')
        lines += ['', 'Seed còn có bài đã xác minh ở đợt RSS/tìm kiếm ban đầu, ngoài tập ứng viên này. Không áp quota số bài; các mục ngoài trọng tâm, cũ, trùng hoặc chưa đủ đối chiếu không được dùng để tăng số lượng.', '']
    lines += ['', '## Endpoint bị chặn hoặc thất bại', '',
              'Lỗi dưới đây là của từng endpoint, không đồng nghĩa toàn bộ website không truy cập được. Một endpoint RSS lỗi vẫn có thể lấy bài qua HTML.', '',
              '| Nguồn | Trạng thái | Endpoint | Lý do |', '|---|---|---|---|']
    for row in value['failedRequests']:
        reason = str(row.get('reason','')).replace('|','/')
        lines.append(f"| {row['source']} | {row['status']} | {row['url']} | {reason} |")
    lines += ['', '## Phạm vi và giới hạn', '',
              '- Ưu tiên RSS/API; HTML được dùng khi endpoint mở không có dữ liệu phù hợp.',
              '- Reddit JSON được thử trước HTML. Nếu bị chặn, bản tóm tắt chỉ được giữ khi có mục đã đọc trong external_evidence.json; lỗi HTTP vẫn được báo cáo.',
              '- external_evidence.json ghi những trang được đọc qua công cụ tìm kiếm web trong lần chuẩn bị dữ liệu, không giả lập thành phản hồi HTTP của crawler.',
              '- RSS, WordPress REST và HTML đều là dữ liệu nguồn thực tế. Bằng chứng API ghi endpoint, checksum phản hồi và URL bài trong object; không cần tải lại HTML để giả lập một lần đọc khác.',
              '- Discovery chỉ tạo ứng viên. Các bản tóm tắt tiếng Việt trong editorial.json đã được biên tập; refresh xác minh lại nguồn, không tự dịch hay tự cập nhật kết luận.',
              '- Đợt dò ban đầu trong request_log.json không có timestamp từng request; các lần chạy script bàn giao đều ghi checkedAt.',
              '- Không gán ngày xuất bản nguồn khi không tìm thấy. Thời gian xuất bản trong ứng dụng là thời gian import; ngày nguồn nếu có nằm trong nội dung.',
              '- Đây là tập bài tham khảo, gồm cả tài liệu lịch sử. Bài cộng đồng ghi rõ tính chất trao đổi; không thay thế hướng dẫn nhà cung cấp hoặc văn bản gốc.', '']
    (ROOT/'crawl_report.md').write_text('\n'.join(lines),encoding='utf-8')

def build_vacom_seed(mapped):
    selected = [r for r in mapped if r['source']=='vacom']
    policy = read_json(ROOT/'vacom_tag_review.json')
    assert {r['url'] for r in selected} == {canonical(r['url']) for r in policy['articles']}, 'VACOM selection must match reviewed URLs'
    payload = json.dumps(selected,ensure_ascii=False,indent=2)
    assert all(d not in payload for d in ('$news_data$', '$seed_news$')), 'SQL dollar-quote delimiter in input'
    template = (ROOT/'seed-real-news.template.sql').read_text(encoding='utf-8')
    # Scope excludes the global demo/MISA retirement steps from the full-corpus seed.
    marker = '  -- Retire only the published fixtures'
    assert template.count(marker)==1
    template = template[:template.index(marker)] + 'END;\n$seed_news$;\nCOMMIT;\n'
    template = template.replace('-- Repeated import preserves active entries and edits; excluded unchanged MISA seeds are archived.',
                                '-- VACOM ONLY: preserves articles from other sources and demo fixtures; no global retirement.')
    assert template.count('__NEWS_DATA__')==1 and '__RETIRED_DATA__' not in template
    (ROOT/'seed-vacom.sql').write_text(template.replace('__NEWS_DATA__',payload),encoding='utf-8')
    write_json(ROOT/'articles-vacom.json',selected)
    return selected

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['discover','refresh','build','build-vacom','validate'])
    parser.add_argument('--delay', type=float, default=1.5)
    parser.add_argument('--timeout', type=float, default=20)
    args = parser.parse_args()
    if args.delay < 1 or args.delay > 2:
        parser.error('--delay must be between 1 and 2 seconds')
    sources = read_json(ROOT/'sources.json')
    records = read_json(ROOT/'editorial.json')
    fetcher = Fetcher(args.delay, args.timeout)
    requests = read_json(ROOT/'request_log.json') if (ROOT/'request_log.json').exists() else []
    if args.command == 'discover':
        candidates = discover(fetcher,sources)
        write_json(ROOT/'candidates.json',candidates)
        write_json(ROOT/'request_log.json',requests+fetcher.requests)
        print(f'{len(candidates)} candidates; review into editorial.json before seed generation')
        return
    if args.command == 'refresh':
        previous = {canonical(e['url']):e for e in read_json(ROOT/'source_evidence.json')} if (ROOT/'source_evidence.json').exists() else {}
        evidence = refresh(fetcher,records)
        for index, entry in enumerate(evidence):
            old = previous.get(canonical(entry['url']))
            if entry['status'] != 'OK' and old and old['status'] == 'OK':
                evidence[index] = dict(old, isCached=True, lastAttemptStatus=entry['status'], lastAttemptAt=entry['checkedAt'], lastAttemptReason=entry.get('reason'))
        write_json(ROOT/'source_evidence.json',evidence)
        requests += fetcher.requests
        write_json(ROOT/'request_log.json',requests)
        external = read_json(ROOT/'external_evidence.json') if (ROOT/'external_evidence.json').exists() else []
        write_report(report(sources,records,requests,evidence,external))
        print('Refresh complete. Review source changes before building; summaries are not rewritten automatically.')
        return
    evidence = read_json(ROOT/'source_evidence.json')
    external = read_json(ROOT/'external_evidence.json') if (ROOT/'external_evidence.json').exists() else []
    mapped = validate(records,sources,evidence,external)
    if args.command == 'build-vacom':
        selected = build_vacom_seed(mapped)
        print(f'PASS: seed-vacom.sql / articles-vacom.json contain {len(selected)} VACOM articles only; no global retirement')
        return
    if args.command == 'build':
        payload = json.dumps(mapped,ensure_ascii=False,indent=2)
        retired = json.dumps(retired_misa_articles(),ensure_ascii=False,indent=2)
        assert all(delimiter not in payload+retired for delimiter in ('$news_data$', '$seed_news$', '$retired_data$')), 'SQL dollar-quote delimiter in input'
        template = (ROOT/'seed-real-news.template.sql').read_text(encoding='utf-8')
        assert template.count('__NEWS_DATA__') == 1 and template.count('__RETIRED_DATA__')==1
        (ROOT/'seed-real-news.sql').write_text(template.replace('__NEWS_DATA__',payload).replace('__RETIRED_DATA__',retired),encoding='utf-8')
        write_json(ROOT/'articles.json',mapped)
        write_json(ROOT/'corpus_stats.json',dict(total=len(mapped),groups=dict(Counter(r['group'] for r in mapped)),
                   sources=dict(Counter(r['source'] for r in mapped)),articleTypes=dict(Counter(r['articleType'] for r in mapped)),
                   tagLinks=sum(len(r['tagNames']) for r in mapped),
                   summaryLengths=dict(min=min(len(r['summary']) for r in mapped),max=max(len(r['summary']) for r in mapped))))
        write_report(report(sources,records,requests,evidence,external))
        write_misa_review()
    print(f'PASS: {len(mapped)} grounded records; all four groups; unique URL/title/edition; summaries 300–800 characters')

if __name__ == '__main__':
    main()
