import { create } from 'zustand'
import { isAdmin } from '@/features/identity/identity'

export const productIds = { sales: 'sales', invoices: 'invoices' } as const
export const moduleIds = { orders: 'orders', issuance: 'issuance' } as const
export const tagIds = { saving: 'saving', display: 'display' } as const

export type CategoryKind = 'products' | 'modules' | 'tags' | 'articleTypes'
export type Category = { id: string; name: string; active: boolean; rowVersion?: string; productId?: string }
export type Alias = { id: string; source: string; target: string; productId: string; active: boolean; rowVersion?: string }
type Catalog = Record<CategoryKind, Category[]> & { aliases: Alias[] }

const defaults: Catalog = {
  products: [
    { id: productIds.sales, name: 'VACOM Bán hàng', active: true },
    { id: productIds.invoices, name: 'VACOM Hóa đơn', active: true },
  ],
  modules: [
    { id: moduleIds.orders, name: 'Đơn hàng', productId: productIds.sales, active: true },
    { id: moduleIds.issuance, name: 'Phát hành', productId: productIds.invoices, active: true },
  ],
  tags: [
    { id: tagIds.saving, name: 'Lưu dữ liệu', active: true },
    { id: tagIds.display, name: 'Hiển thị', active: true },
  ],
  articleTypes: [
    {id:'news',name:'Tin tức',active:true},
    {id:'issue',name:'Báo lỗi',active:true},
    {id:'training',name:'Đào tạo (HDSD)',active:true},
  ],
  aliases: [],
}
export const useCatalog = create<Catalog>(() => defaults)
export const resetCatalog = () => useCatalog.setState(defaults)
export const metadataLines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean)
export const categoryLabel = (list: Category[], id?: string) => list.find((item) => item.id === id)?.name ?? ''
export const normalizeSearch = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').trim().replace(/\s+/g, ' ')
const clean = (value: string) => value.trim().replace(/\s+/g, ' ')
const uniqueName = (value: string) => clean(value).normalize('NFC').toLocaleLowerCase('vi')

export function saveCategory(kind: CategoryKind, name: string, productId?: string, id?: string) {
  if (!isAdmin()) return 'Bạn không có quyền sửa danh mục.'
  const state = useCatalog.getState()
  const current = id ? state[kind].find((item) => item.id === id) : undefined
  if (id && !current) return 'Mục này không còn trong danh mục.'
  const normalized = clean(name)
  if (!normalized || [...normalized].length > 100) return 'Nhập tên từ 1 đến 100 ký tự.'
  const parent = current?.productId ?? (kind === 'modules' ? productId : undefined)
  if (kind === 'modules' && !current && !state.products.some((item) => item.id === parent && item.active)) {
    return 'Chọn sản phẩm đang sử dụng cho phân hệ mới.'
  }
  if (state[kind].some((item) => item.id !== id && item.productId === parent && uniqueName(item.name) === uniqueName(normalized))) {
    return 'Tên này đã có trong danh mục.'
  }
  const item = { id: id ?? crypto.randomUUID(), name: normalized, active: current?.active ?? true, productId: parent }
  useCatalog.setState({ [kind]: id ? state[kind].map((entry) => entry.id === id ? item : entry) : [...state[kind], item] })
  return ''
}

export function toggleCategory(kind: CategoryKind, id: string, active: boolean) {
  if (!isAdmin()) return
  useCatalog.setState((state) => ({ [kind]: state[kind].map((item) => item.id === id ? { ...item, active } : item) }))
}

export function saveAlias(source: string, target: string, productId: string, id?: string) {
  if (!isAdmin()) return 'Bạn không có quyền sửa cách gọi.'
  const state = useCatalog.getState()
  const current = id ? state.aliases.find((item) => item.id === id) : undefined
  if (id && !current) return 'Cách gọi này không còn trong danh sách.'
  const from = clean(source)
  const to = clean(target)
  if (!from || !to || [...from].length > 200 || [...to].length > 200) return 'Nhập hai cụm từ, mỗi cụm dài tối đa 200 ký tự.'
  if (normalizeSearch(from) === normalizeSearch(to)) return 'Cụm dùng để tìm cần khác cụm người dùng nhập.'
  if (from.startsWith('#') || to.startsWith('#') || isErrorCode(from) || isErrorCode(to)) return 'Dùng cụm mô tả, không dùng mã bài hoặc mã lỗi.'
  if (productId && productId !== current?.productId && !state.products.some((item) => item.id === productId && item.active)) {
    return 'Chọn sản phẩm đang sử dụng hoặc phạm vi toàn kho.'
  }
  if (state.aliases.some((item) => item.id !== id && item.productId === productId && normalizeSearch(item.source) === normalizeSearch(from))) {
    return 'Cụm người dùng nhập đã có trong phạm vi này.'
  }
  const alias = { id: id ?? crypto.randomUUID(), source: from, target: to, productId, active: current?.active ?? true }
  useCatalog.setState({ aliases: id ? state.aliases.map((item) => item.id === id ? alias : item) : [...state.aliases, alias] })
  return ''
}

export function toggleAlias(id: string, active: boolean) {
  if (!isAdmin()) return
  useCatalog.setState((state) => ({ aliases: state.aliases.map((item) => item.id === id ? { ...item, active } : item) }))
}

export function isErrorCode(value: string) {
  return /^(?:[a-z][a-z0-9]*[-_ ]?)?\d+(?:[-_.][a-z0-9]+)*$/i.test(value.trim())
}

export function resolveCategory(list: Category[], value: string | null) {
  if (!value) return ''
  return list.find((item) => item.id === value)?.id ?? list.find((item) => item.name === value)?.id ?? value
}
