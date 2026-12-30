import { Popover } from 'radix-ui'
import { CardActions, StatusPill, useGridView } from '@/components/shared/AdminGrid'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { useDatabaseCatalog, writeCatalog } from './catalog-api'
import { Pencil, Plus } from 'lucide-react'
import { useDemo } from '@/mocks/demo'
import { State } from '@/components/shared/State'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { categoryLabel, saveAlias, saveCategory, toggleAlias, toggleCategory, useCatalog, type Alias, type Category, type CategoryKind } from './catalog'

const catalogTitles = { products: 'Sản phẩm', modules: 'Phân hệ', tags: 'Nhãn', articleTypes: 'Loại bài viết', aliases: 'Cách gọi khác' } as const
type Tab = keyof typeof catalogTitles
type Editor = { kind: CategoryKind; category?: Category } | { kind: 'aliases'; alias?: Alias }
type StatusChange = { kind: Tab; id: string; label: string; active: boolean }

function CatalogDialog({ editor, products, onClose, onSaved }: {
  products: Category[]
  editor: Editor
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const demo = useDemo((state) => state.viewMode === 'demo')
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy,setBusy] = useState(false)
  const alias = editor.kind === 'aliases' ? editor.alias : undefined
  const category = editor.kind === 'aliases' ? undefined : editor.category
  const [name, setName] = useState(category?.name ?? '')
  const [source, setSource] = useState(alias?.source ?? '')
  const [target, setTarget] = useState(alias?.target ?? '')
  const [productId, setProductId] = useState(alias?.productId ?? category?.productId ?? '')
  const [error, setError] = useState('')
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const continueButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const scopeLabel = productId ? categoryLabel(products, productId) : 'Toàn kho'

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (editor.kind === 'modules' && !category && !productId) {
      setError('Chọn sản phẩm cho phân hệ.')
      return
    }
    setBusy(true)
    const result = !demo ? await writeCatalog(editor.kind,alias ?? category,editor.kind === 'aliases'
      ? {sourcePhrase:source,expansionPhrase:target,productId:productId||null}
      : {name,productId:productId||null}) : editor.kind === 'aliases'
      ? saveAlias(source, target, productId, alias?.id)
      : saveCategory(editor.kind, name, productId, category?.id)
    setBusy(false)
    if (result) setError(result)
    else onSaved(editor.kind === 'aliases' ? 'Đã lưu cách gọi.' : 'Đã lưu danh mục.')
  }

  useEffect(() => {
    if (confirmDiscard) continueButton.current?.focus()
    else previousFocus.current?.focus()
  }, [confirmDiscard])

  function requestClose() {
    const dirty = name !== (category?.name ?? '') || source !== (alias?.source ?? '') ||
      target !== (alias?.target ?? '') || productId !== (alias?.productId ?? category?.productId ?? '')
    if (!dirty) {
      onClose()
      return
    }
    previousFocus.current = dialog.current?.contains(document.activeElement) && document.activeElement instanceof HTMLElement
      ? document.activeElement : null
    setConfirmDiscard(true)
  }

  return <dialog className="catalog-dialog" ref={dialog} aria-labelledby={confirmDiscard ? 'catalog-discard-title' : 'catalog-dialog-title'}
    onCancel={(event) => {
      event.preventDefault()
      if (confirmDiscard) setConfirmDiscard(false)
      else requestClose()
    }}>
    {confirmDiscard ? <div className="stack compact">
      <h2 id="catalog-discard-title">Bỏ thay đổi chưa lưu?</h2>
      <div className="actions">
        <Button ref={continueButton} type="button" variant="outline" onClick={() => setConfirmDiscard(false)}>Tiếp tục nhập</Button>
        <Button type="button" onClick={onClose}>Bỏ thay đổi</Button>
      </div>
    </div> : null}
    <div hidden={confirmDiscard}><form className="stack compact" onSubmit={submit}>
      <h2 id="catalog-dialog-title">{category || alias ? 'Sửa' : 'Thêm'} {catalogTitles[editor.kind].toLocaleLowerCase('vi')}</h2>
      {editor.kind === 'aliases' ? <>
        <label className="field">Cụm người dùng nhập<Input autoFocus required maxLength={200}
          value={source} onChange={(event) => setSource(event.target.value)} placeholder={demo ? "Ví dụ: kẹt phiếu" : undefined} /></label>
        <label className="field">Cụm dùng để tìm<Input required maxLength={200}
          value={target} onChange={(event) => setTarget(event.target.value)} placeholder={demo ? "Ví dụ: không lưu được đơn hàng" : undefined} /></label>
        <label className="field">Phạm vi<SelectField aria-label="Phạm vi" disabled={!!alias} value={productId} onValueChange={setProductId}
          options={[{ value: '', label: 'Toàn kho' }, ...products.filter(item => item.active || item.id === alias?.productId)
            .map(item => ({ value: item.id, label: item.name }))]} /></label>
        <p className="catalog-preview"><strong>Khi người dùng tìm cụm từ này</strong><br />
          {source.trim() || 'Cụm người dùng nhập'} → {target.trim() || 'Cụm dùng để tìm'}<br />
          <span className="muted">{scopeLabel}</span>
        </p>
      </> : <>
        {editor.kind === 'modules' && (category
          ? <p className="muted">Sản phẩm: {scopeLabel}</p>
          : <label className="field">Sản phẩm<SelectField aria-label="Sản phẩm" required value={productId} onValueChange={setProductId}
            options={[{ value: '', label: 'Chọn sản phẩm' }, ...products.filter(item => item.active)
              .map(item => ({ value: item.id, label: item.name }))]} /></label>)}
        <label className="field">Tên {catalogTitles[editor.kind].toLocaleLowerCase('vi')}<Input autoFocus required maxLength={100}
          value={name} onChange={(event) => setName(event.target.value)} /></label>
      </>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        <Button type="button" variant="outline" onClick={requestClose}>Hủy</Button>
        <Button type="submit" disabled={busy}>{editor.kind === 'aliases' ? 'Lưu cách gọi' : 'Lưu danh mục'}</Button>
      </div>
    </form></div>
  </dialog>
}

export function CatalogAdmin() {
  const demo = useDemo(state => state.viewMode === 'demo')
  const local = useCatalog()
  const remote = useDatabaseCatalog(!demo)
  const catalog = demo ? local : remote.catalog
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('tab') ?? ''
  const tab: Tab = Object.hasOwn(catalogTitles, requestedTab) ? requestedTab as Tab : 'products'
  const view=useGridView('catalog')
  const grid=tab!=='aliases' && view.grid
  const setTab = (value: Tab) => setParams(previous => {
    const next = new URLSearchParams(previous)
    next.set('tab', value)
    return next
  }, { replace: true })
  const [editor, setEditor] = useState<Editor>()
  const [change, setChange] = useState<StatusChange>()
  const [message, setMessage] = useState('')
  const statusDialog = useRef<HTMLDialogElement>(null)
  if (!demo && (remote.error || !catalog)) return <State title={remote.error || 'Đang tải danh mục'}>
    {remote.error && <Button onClick={remote.reload}>Thử lại</Button>}</State>
  if (!catalog) return null
  const entries = tab === 'aliases' ? [] : catalog[tab]

  async function confirmStatus() {
    if (!change) return
    if (!demo) {
      const item = catalog?.[change.kind].find(entry=>entry.id===change.id)
      if (!item) return
      const fields = 'source' in item ? {sourcePhrase:item.source,expansionPhrase:item.target} : {name:item.name}
      const error = await writeCatalog(change.kind,item,{...fields,isActive:change.active})
      remote.reload()
      if (error) { statusDialog.current?.close(); setChange(undefined); setMessage(error); return }
    } else if (change.kind === 'aliases') toggleAlias(change.id, change.active)
    else toggleCategory(change.kind, change.id, change.active)
    setMessage(change.active ? `Đã dùng lại ${change.label}.` : `Đã ngừng dùng ${change.label}.`)
    statusDialog.current?.close()
    setChange(undefined)
  }

  function askStatus(kind: Tab, id: string, label: string, active: boolean) {
    setChange({ kind, id, label, active })
    statusDialog.current?.showModal()
  }

  return <div className="stack">
    <header className="admin-heading management-heading">
      <h1>Danh mục</h1>
      <Button onClick={() => setEditor({ kind: tab })}><Plus size={16} /> Thêm {catalogTitles[tab].toLocaleLowerCase('vi')}</Button>
    </header>
    <section className="stack">
      <div className="admin-heading catalog-toolbar">
        <div className="actions" role="group" aria-label="Loại danh mục">
          {Object.entries(catalogTitles).map(([kind, title]) => <Button key={kind} variant="ghost" aria-pressed={tab === kind}
            onClick={() => { setTab(kind as Tab); setMessage('') }}>{title}</Button>)}
        </div>
        {tab !== 'aliases' && view.toggle}
      </div>
      {message && <p role="status">{message}</p>}
      {tab === 'aliases' ? <>
        {!catalog.aliases.length && <State title="Chưa có cách gọi khác"><p>Thêm cụm từ người xem hay nhập và chọn phạm vi áp dụng.</p></State>}
        {catalog.aliases.length > 0 && <ul className="panel admin-list catalog-list">{catalog.aliases.map((alias) => <li key={alias.id}>
          <div className="catalog-item">
            <strong>{alias.source} → {alias.target}</strong>
            <p className="muted">{categoryLabel(catalog.products, alias.productId) || 'Toàn kho'} | {alias.active ? 'Đang sử dụng' : 'Đã ngừng sử dụng'}</p>
          </div>
          <div className="actions">
            <Button variant="outline" onClick={() => setEditor({ kind: 'aliases', alias })}>Sửa</Button>
            <Button variant="outline" onClick={() => askStatus('aliases', alias.id, alias.source, !alias.active)}>
              {alias.active ? 'Ngừng sử dụng' : 'Dùng lại'}
            </Button>
          </div>
        </li>)}</ul>}
      </> : <>
        {!entries.length && <State title="Danh mục chưa có mục nào"><p>Chọn Thêm để tạo mục đầu tiên.</p></State>}
        {entries.length > 0 && <ul className={grid ? (tab==='tags'?'admin-grid grid-tags':'admin-grid') : 'panel admin-list catalog-list'}>{entries.map((category) => {
          const parent = catalog.products.find((item) => item.id === category.productId)
          return <li className={grid?'panel':undefined} key={category.id}>
            <div className="catalog-item"><strong>{category.name}</strong>
              {grid ? <p className="muted">{parent?.name ?? catalogTitles[tab]}</p> : <p className="muted">{parent && `${parent.name} | `}
                {!category.active ? 'Đã ngừng sử dụng' : parent && !parent.active ? 'Sản phẩm đã ngừng sử dụng' : 'Đang sử dụng'}
              </p>}
            </div>
            <div className="actions">
              {grid && <div className="card-status">
                <StatusPill tone={!category.active?'disabled':parent && !parent.active?'warning':'good'}>
                  {!category.active ? 'Đã ngừng sử dụng' : parent && !parent.active ? 'Sản phẩm đã ngừng sử dụng' : 'Đang sử dụng'}
                </StatusPill>
              </div>}
              <Button variant={grid ? 'ghost' : 'outline'} title="Sửa" aria-label="Sửa" onClick={() => setEditor({ kind: tab, category })}>
                {grid ? <Pencil size={18} /> : 'Sửa'}
              </Button>
              {grid ? <CardActions label={'Thao tác khác của '+category.name}>
                <Popover.Close asChild>
                  <Button variant="ghost" onClick={() => askStatus(tab, category.id, category.name, !category.active)}>
                    {category.active ? 'Ngừng sử dụng' : 'Dùng lại'}
                  </Button>
                </Popover.Close>
              </CardActions> : <Button variant="outline" onClick={() => askStatus(tab, category.id, category.name, !category.active)}>
                {category.active ? 'Ngừng sử dụng' : 'Dùng lại'}
              </Button>}
            </div>
          </li>
        })}</ul>}
      </>}
    </section>
    {editor && <CatalogDialog products={catalog.products} editor={editor} onClose={() => setEditor(undefined)}
      onSaved={(result) => { if (!demo) remote.reload(); setEditor(undefined); setMessage(result) }} />}
    <dialog ref={statusDialog} className="catalog-dialog" aria-labelledby="catalog-status-title"
      onCancel={(event) => { event.preventDefault(); statusDialog.current?.close(); setChange(undefined) }}>
      {change && <>
        <h2 id="catalog-status-title">{change.active ? 'Dùng lại' : 'Ngừng sử dụng'} {change.label}?</h2>
        <p>{change.kind === 'aliases'
          ? change.active ? 'Ánh xạ sẽ áp dụng cho lượt tìm tiếp theo.' : 'Lượt tìm tiếp theo sẽ bỏ qua ánh xạ này.'
          : change.active ? 'Quản trị viên có thể chọn mục này khi soạn bài.' : 'Bài đã gắn mục này vẫn giữ liên kết. Mục này sẽ ẩn khỏi lựa chọn gắn mới.'}</p>
        <div className="actions">
          <Button variant="outline" autoFocus onClick={() => { statusDialog.current?.close(); setChange(undefined) }}>Hủy</Button>
          <Button onClick={confirmStatus}>{change.active ? 'Xác nhận dùng lại' : 'Xác nhận ngừng sử dụng'}</Button>
        </div>
      </>}
    </dialog>
  </div>
}
