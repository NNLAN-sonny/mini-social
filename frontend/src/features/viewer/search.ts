import { getPublishedArticles, type Article } from '@/mocks/articles'
import { categoryLabel, isErrorCode, metadataLines, normalizeSearch, resolveCategory, type useCatalog, type Alias } from '@/features/catalog/catalog'

type Catalog = ReturnType<typeof useCatalog.getState>

export function validateQuery(query: string) {
  if (!query) return 'Nhập triệu chứng, mã lỗi hoặc mã bài để tra cứu.'
  if ([...query].length > 300) return 'Câu tìm kiếm tối đa 300 ký tự.'
  if (query.startsWith('#') && (!/^#\d+$/.test(query) || Number(query.slice(1)) < 1 || Number(query.slice(1)) > 2147483647)) {
    return 'Nhập mã bài là số nguyên dương sau dấu #.'
  }
  if (/^\d+$/.test(query) && Number(query) > 2147483647) return 'Mã bài vượt giới hạn cho phép.'
  return ''
}

const samplePhrases = ['bam luu don cu quay mai', 'bam luu don quay mai']
const vaguePhrases = ['bi loi', 'khong chay', 'loi']

export function readFilters(params: URLSearchParams, catalog: Catalog) {
  const product = resolveCategory(catalog.products, params.get('product'))
  const moduleValue = params.get('module')
  const module = catalog.modules.find((item) => item.id === moduleValue)?.id ??
    resolveCategory(catalog.modules.filter((item) => !product || item.productId === product), moduleValue)
  const tag = resolveCategory(catalog.tags, params.get('tag'))
  return { product, module, tag }
}

function queryVariants(query: string, aliases: Alias[], productId?: string) {
  const relevant = aliases.filter((item) => item.active && (!item.productId || item.productId === productId))
  const byPhrase = new Map<string, Alias>()
  for (const alias of relevant) {
    const source = normalizeSearch(alias.source)
    if (!byPhrase.has(source) || alias.productId) byPhrase.set(source, alias)
  }
  const variants: string[] = []
  const used: { start: number; end: number }[] = []
  for (const [source, alias] of [...byPhrase].sort(([a], [b]) => b.length - a.length)) {
    const next = normalizeSearch(alias.target)
    let start = query.indexOf(source)
    while (start !== -1 && variants.length < 5) {
      const end = start + source.length
      const boundary = !/[a-z0-9]/.test((query[start - 1] ?? '') + (query[end] ?? ''))
      if (boundary && !used.some((match) => start < match.end && end > match.start)) {
        const variant = query.slice(0, start) + next + query.slice(end)
        if (!variants.includes(variant)) variants.push(variant)
        used.push({ start, end })
      }
      start = query.indexOf(source, end)
    }
    if (variants.length >= 5) break
  }
  return [query, ...variants]
}

export function searchArticles(query: string, params: URLSearchParams, scenario: string, articles: Article[], indexing: Record<number, number>, catalog: Catalog, demo: boolean) {
  const exact = query.startsWith('#')
  const lookup = exact || /^\d+$/.test(query)
  const article = lookup && scenario !== 'empty'
    ? articles.find((item) => item.code === Number(exact ? query.slice(1) : query))
    : undefined
  const direct = article?.state === 'published' ? article : undefined
  const archived = exact && article?.state === 'archived' && article.published ? article : undefined
  const value = normalizeSearch(query)
  const vague = vaguePhrases.includes(value)
  const { product, module, tag } = readFilters(params, catalog)
  const invalidFilter = Boolean((product && !catalog.products.some((item) => item.id === product)) ||
    (module && !catalog.modules.some((item) => item.id === module && (!product || item.productId === product))) ||
    (tag && !catalog.tags.some((item) => item.id === tag)))
  const published = getPublishedArticles(articles)
  const exactError = isErrorCode(value) || published.some((item) => metadataLines(item.error ?? '').some((code) => normalizeSearch(code) === value))
  const variantsByProduct = new Map<string, string[]>()
  const matches = exact || vague || invalidFilter || scenario === 'empty' ? [] : published.filter((item) => {
    if (indexing[item.code]) return false
    const isUnclassified = !item.productId && params.get('unclassified') === '1'
    if (product && item.productId !== product && !isUnclassified) return false
    if (module && item.moduleId !== module) return false
    if (tag && !item.tagIds?.includes(tag)) return false
    if (exactError) return metadataLines(item.error ?? '').some((code) => normalizeSearch(code) === value)
    if (demo && scenario !== 'degraded' && item.code === 123 && samplePhrases.includes(value)) return true
    const content = normalizeSearch([
      item.title, item.description, ...item.steps,
      categoryLabel(catalog.products, item.productId), categoryLabel(catalog.modules, item.moduleId),
      item.version, item.alternativePhrases, ...(item.tagIds ?? []).map((id) => categoryLabel(catalog.tags, id)),
      ...(item.descriptionFiles ?? []).flatMap((file) => [file.name, file.caption]),
      ...(item.resolutionFiles ?? []).flatMap((file) => [file.name, file.caption]),
    ].join(' '))
    const scope = item.productId ?? ''
    let variants = variantsByProduct.get(scope)
    if (!variants) {
      variants = queryVariants(value, catalog.aliases, item.productId)
      variantsByProduct.set(scope, variants)
    }
    return variants.some((variant) => variant.split(' ').every((word) => content.includes(word)))
  })
  return { exact, direct, archived, matches, vague, invalidFilter }
}
