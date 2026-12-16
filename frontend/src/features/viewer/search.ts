import { getPublishedArticles, modules, products, tags, type Article } from '@/mocks/articles'

export function validateQuery(query: string) {
  if (!query) return 'Nhập triệu chứng, mã lỗi hoặc mã bài để tra cứu.'
  if ([...query].length > 300) return 'Câu tìm kiếm tối đa 300 ký tự.'
  if (query.startsWith('#') && (!/^#\d+$/.test(query) || Number(query.slice(1)) < 1 || Number(query.slice(1)) > 2147483647)) {
    return 'Nhập mã bài là số nguyên dương, ví dụ #123.'
  }
  if (/^\d+$/.test(query) && Number(query) > 2147483647) return 'Mã bài vượt giới hạn cho phép.'
  return ''
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').trim().replace(/\s+/g, ' ')
const samplePhrases = ['bam luu don cu quay mai', 'bam luu don quay mai', 'hoa don ky roi van cho gui']
const vaguePhrases = ['bi loi', 'khong chay', 'loi']

export function searchArticles(query: string, params: URLSearchParams, scenario: string, articles: Article[], indexing: Record<number, number>) {
  const exact = query.startsWith('#')
  const lookup = exact || /^\d+$/.test(query)
  const article = lookup && scenario !== 'empty'
    ? articles.find((item) => item.code === Number(exact ? query.slice(1) : query))
    : undefined
  const direct = article?.state === 'published' ? article : undefined
  const archived = exact && article?.state === 'archived' && article.published ? article : undefined
  const value = normalize(query)
  const vague = vaguePhrases.includes(value)
  const product = params.get('product') || ''
  const module = params.get('module') || ''
  const tag = params.get('tag') || ''
  const invalidFilter = Boolean((product && !products.includes(product)) ||
    (module && !modules.some((item) => item.name === module && (!product || product === item.product))) ||
    (tag && !tags.includes(tag)))
  const matches = exact || vague || invalidFilter || scenario === 'empty' ? [] : getPublishedArticles(articles).filter((item) => {
    if (indexing[item.code]) return false
    const isUnclassified = !item.product && params.get('unclassified') === '1'
    if (product && item.product !== product && !isUnclassified) return false
    if (module && item.module !== module) return false
    if (tag && !item.tags?.includes(tag)) return false
    if (/^(?:[a-z]+[- ]?)?\d+$/i.test(value)) return normalize(item.error || '') === value
    if (samplePhrases.includes(value)) return scenario !== 'degraded' && value !== samplePhrases[2] && item.code === 123
    const content = normalize([item.title, item.description, ...item.steps, item.product, item.module, item.version, item.alternativePhrases,
      ...(item.tags ?? []), ...(item.descriptionFiles ?? []).flatMap((file) => [file.name, file.caption]),
      ...(item.resolutionFiles ?? []).flatMap((file) => [file.name, file.caption])].join(' '))
    return value.split(' ').every((word) => content.includes(word))
  })
  return { exact, direct, archived, matches, vague, invalidFilter }
}
