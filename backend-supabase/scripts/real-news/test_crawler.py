"""Offline checks for source priority, deduplication, and grounding failures."""
import json
import unittest
from crawl_articles import ROOT, canonical, discover, read_json, validate, validate_misa_policy

class FakeFetcher:
    def __init__(self, responses):
        self.responses = responses
        self.requests = []
    def get(self, url, source, phase):
        row = dict(url=url,source=source,phase=phase,status='OK' if self.responses[url] else 'FAILED')
        self.requests.append(row)
        return self.responses[url],row

class CrawlerChecks(unittest.TestCase):
    def test_html_soft_error_does_not_preempt_open_api(self):
        source = dict(id='test',group='tax',endpoints=['https://test.example/feed','https://test.example/api','https://test.example/news'])
        fetcher = FakeFetcher({
            source['endpoints'][0]:'<html><a href="/wrong">This is navigation, not the intended article</a></html>',
            source['endpoints'][1]:json.dumps([dict(title={'rendered':'Actual post from the API'},link='https://test.example/actual')])})
        posts = discover(fetcher,[source])
        self.assertEqual([p['url'] for p in posts],['https://test.example/actual'])
        self.assertEqual([r['url'] for r in fetcher.requests],source['endpoints'][:2])

    def test_failed_source_does_not_stop_other_sources(self):
        a = dict(id='a',group='tax',endpoints=['https://a.example/feed'])
        b = dict(id='b',group='tax',endpoints=['https://b.example/feed'])
        fetcher = FakeFetcher({a['endpoints'][0]:None,b['endpoints'][0]:'<rss><channel><item><title>Actual article</title><link>https://b.example/article</link></item></channel></rss>'})
        self.assertEqual(len(discover(fetcher,[a,b])),1)
        self.assertEqual(fetcher.requests[0]['status'],'FAILED')

    def test_feed_deduplicates_tracking_and_title_variants(self):
        source = dict(id='test',group='tax',endpoints=['https://test.example/feed'])
        raw = '<rss><channel><item><title>A real article</title><link>https://test.example/a/?utm_source=rss</link></item><item><title>A real article!</title><link>https://test.example/a</link></item></channel></rss>'
        posts = discover(FakeFetcher({source['endpoints'][0]:raw}),[source])
        self.assertEqual(len(posts),1)
        self.assertEqual(canonical(posts[0]['url']),'https://test.example/a')

    def test_unretrieved_article_rejected(self):
        records = read_json(ROOT/'editorial.json')
        records[0]['url'] += '-not-retrieved'
        with self.assertRaisesRegex(AssertionError,'No retrieved evidence'):
            validate(records,read_json(ROOT/'sources.json'),read_json(ROOT/'source_evidence.json'),read_json(ROOT/'external_evidence.json'))

    def test_misa_feature_cannot_be_reintroduced(self):
        review=next(r for r in read_json(ROOT/'misa_review.json')['reviews'] if r['decision']=='exclude')
        with self.assertRaisesRegex(AssertionError,'excluded by content policy'):
            validate_misa_policy([dict(url=review['url'],source=review['source'])])

    def test_unreviewed_misa_article_requires_scope_review(self):
        with self.assertRaisesRegex(AssertionError,'requires explicit scope review'):
            validate_misa_policy([dict(url='https://helpsme.misa.vn/2026/kb/not-reviewed',source='helpsme')])

    def test_changed_misa_summary_requires_re_review(self):
        article=next(r for r in read_json(ROOT/'editorial.json') if r['source']=='helpsme')
        article['summary']+=' Nội dung đã thay đổi.'
        with self.assertRaisesRegex(AssertionError,'editorial changed'):
            validate_misa_policy([article])

    def test_vacom_approved_mapping_and_tag_limits(self):
        from crawl_articles import validate_classification
        records = read_json(ROOT/'articles.json')
        item = next(r for r in records if r['source']=='vacom')
        item['articleType']='issue' if item['articleType']!='issue' else 'news'
        with self.assertRaisesRegex(AssertionError,'differs from approved'):
            validate_classification(item)
        item['tagNames']=['tag']*11
        with self.assertRaisesRegex(AssertionError,'Invalid tag count'):
            validate_classification(item)

if __name__ == '__main__':
    unittest.main()
