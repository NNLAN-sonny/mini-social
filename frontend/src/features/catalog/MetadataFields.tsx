import { Input } from '@/components/ui/input'
import { categoryLabel, metadataLines, useCatalog } from './catalog'
import type { Draft } from '@/features/authoring/workspace'

export function validateMetadata(draft: Draft) {
  const { products, modules, tags } = useCatalog.getState()
  if (draft.productId && !products.some((item) => item.id === draft.productId)) return 'Sản phẩm chưa hợp lệ.'
  if (draft.moduleId && !modules.some((item) => item.id === draft.moduleId && item.productId === draft.productId)) {
    return 'Chọn phân hệ thuộc sản phẩm đang chọn.'
  }
  if (draft.tagIds.length > 10 || draft.tagIds.some((id) => !tags.some((item) => item.id === id))) return 'Chọn tối đa 10 nhãn hợp lệ.'
  if ([...draft.version].length > 300) return 'Phiên bản áp dụng tối đa 300 ký tự.'
  const errors = metadataLines(draft.error)
  if (errors.length > 20 || errors.some((value) => [...value].length > 100)) return 'Nhập tối đa 20 mã lỗi, mỗi mã tối đa 100 ký tự.'
  const alternatives = metadataLines(draft.alternativePhrases)
  if (alternatives.length > 20 || alternatives.some((value) => [...value].length > 200)) return 'Nhập tối đa 20 cách gọi, mỗi cách tối đa 200 ký tự.'
  return ''
}

type Props = {
  draft: Draft
  change: <K extends keyof Draft>(key: K, value: Draft[K]) => void
  changeProduct: (productId: string) => void
}

export function MetadataFields({ draft, change, changeProduct }: Props) {
  const { products, modules, tags } = useCatalog()
  const product = products.find((item) => item.id === draft.productId)
  const moduleOptions = modules.filter((item) => item.productId === draft.productId &&
    (item.id === draft.moduleId || (item.active && product?.active)))
  return <details className="panel">
    <summary>Thông tin bổ sung</summary>
    <div className="editor-meta">
      <label className="field">Sản phẩm<select value={draft.productId} onChange={(event) => changeProduct(event.target.value)}>
        <option value="">Chưa chọn</option>
        {products.filter((item) => item.active || item.id === draft.productId).map((item) => <option key={item.id} value={item.id}>
          {item.name}{!item.active && ' (Đã ngừng sử dụng)'}
        </option>)}
      </select></label>
      <label className="field">Phân hệ<select value={draft.moduleId} disabled={!product} onChange={(event) => change('moduleId', event.target.value)}>
        <option value="">Chưa chọn</option>
        {moduleOptions.map((item) => <option key={item.id} value={item.id}>
          {item.name}{(!item.active || !product?.active) && ' (Đã ngừng sử dụng)'}
        </option>)}
      </select></label>
      <label className="field">Phiên bản áp dụng<Input maxLength={300} value={draft.version} onChange={(event) => change('version', event.target.value)} /></label>
      <label className="field">Mã lỗi <textarea className="input metadata-text" rows={2} value={draft.error} placeholder="Mỗi dòng một mã"
        onChange={(event) => change('error', event.target.value)} /></label>
      <label className="field">Cách gọi của bài <textarea className="input metadata-text" rows={2} value={draft.alternativePhrases}
        placeholder="Mỗi dòng một cách gọi" onChange={(event) => change('alternativePhrases', event.target.value)} /></label>
      <div className="field"><span>Nhãn</span><div className="actions">
        {tags.filter((item) => item.active || draft.tagIds.includes(item.id)).map((tag) => <label className="checkbox" key={tag.id}>
          <input type="checkbox" checked={draft.tagIds.includes(tag.id)}
            disabled={!draft.tagIds.includes(tag.id) && draft.tagIds.length >= 10}
            onChange={(event) => change('tagIds', event.target.checked
              ? [...draft.tagIds, tag.id] : draft.tagIds.filter((id) => id !== tag.id))} />
          {categoryLabel(tags, tag.id)}{!tag.active && ' (Đã ngừng sử dụng)'}
        </label>)}
      </div></div>
    </div>
  </details>
}
