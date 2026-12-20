import { useId, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { categoryLabel, metadataLines, normalizeSearch, useCatalog } from './catalog'
import type { Category } from './catalog'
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

type MetadataForm = Pick<Draft,'productId'|'moduleId'|'tagIds'|'error'|'alternativePhrases'|'version'>
type Props = {
  catalog?: {products:Category[];modules:Category[];tags:Category[]}
  draft: MetadataForm
  change: {
    (key: 'tagIds', value: string[]): void
    (key: Exclude<keyof MetadataForm,'tagIds'>, value: string): void
  }
  changeProduct: (productId: string) => void
}

export function MetadataFields({ draft, change, changeProduct, catalog }: Props) {
  const local = useCatalog()
  const { products, modules, tags } = catalog ?? local
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  const [tagQuery, setTagQuery] = useState('')
  const tagPickerId = useId()
  const availableTags = tags.filter((tag) => tag.active && normalizeSearch(tag.name).includes(normalizeSearch(tagQuery)))
  const selectedTags = tags.filter((tag) => draft.tagIds.includes(tag.id))
  const product = products.find((item) => item.id === draft.productId)
  const moduleOptions = modules.filter((item) => item.productId === draft.productId &&
    (item.id === draft.moduleId || (item.active && product?.active)))
  return <details className="panel">
    <summary>Thông tin bổ sung</summary>
    <div className="editor-meta">
      <label className="field">Sản phẩm<select aria-label="Sản phẩm" value={draft.productId} onChange={(event) => changeProduct(event.target.value)}>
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
      <div className="field tag-field">
        <span>Nhãn để lọc bài</span>
        <div className="actions">
          {selectedTags.map((tag) => <Button key={tag.id} type="button" variant="outline"
            aria-label={`Bỏ nhãn ${tag.name}`} onClick={() => change('tagIds', draft.tagIds.filter((id) => id !== tag.id))}>
            {categoryLabel(tags, tag.id)}{!tag.active && ' (Đã ngừng sử dụng)'} <X size={14} aria-hidden="true" />
          </Button>)}
          <Button type="button" variant="outline" aria-expanded={tagPickerOpen} aria-controls={tagPickerId}
            onClick={() => { setTagPickerOpen(!tagPickerOpen); setTagQuery('') }}>
            <Plus size={16} aria-hidden="true" /> Gắn nhãn
          </Button>
        </div>
        <div className="tag-picker" id={tagPickerId} hidden={!tagPickerOpen}>
          {tagPickerOpen && <>
            <Input autoFocus aria-label="Tìm nhãn" placeholder="Tìm nhãn" value={tagQuery} onChange={(event) => setTagQuery(event.target.value)} />
            {availableTags.length > 0 ? <div className="tag-options" role="group" aria-label="Nhãn đang sử dụng">
              {availableTags.map((tag) => <label className="checkbox" key={tag.id}>
                <input type="checkbox" checked={draft.tagIds.includes(tag.id)}
                  disabled={!draft.tagIds.includes(tag.id) && draft.tagIds.length >= 10}
                  onChange={(event) => change('tagIds', event.target.checked
                    ? [...draft.tagIds, tag.id] : draft.tagIds.filter((id) => id !== tag.id))} />
                {tag.name}
              </label>)}
            </div> : <p className="muted">Không có nhãn phù hợp.</p>}
            <p className="muted">Đã gắn {draft.tagIds.length}/10 nhãn</p>
            <Link className="text-link" to="/admin/catalog?tab=tags" target="_blank" rel="noreferrer">Mở quản lý nhãn ở tab mới</Link>
          </>}
        </div>
      </div>
    </div>
  </details>
}
