import type { RichDocument } from '@/components/shared/richText'
export type Attachment = { thumbnailUrl?:string; name: string; src: string; caption: string; kind: 'image' | 'file'; size?: number }
export type Article = {
  articleType?:string|null
  code: number
  state: 'published' | 'draft' | 'archived'
  title: string
  description: string
  steps: string[]
  descriptionList?: boolean
  resolutionList?: boolean
  richTextVersion?: number
  articleFormat?: 'structured'|'freeform'
  contentDoc?: RichDocument
  descriptionDoc?: RichDocument
  resolutionDoc?: RichDocument
  alternativePhrases?: string
  productId?: string
  moduleId?: string
  version?: string
  tagIds?: string[]
  error?: string
  published: string
  publishedAt?: number
  verifiedBy?: string
  descriptionFiles?: Attachment[]
  resolutionFiles?: Attachment[]
  replacement?: number
}

export const articles: Article[] = [
  {
    code: 123, state: 'published', title: 'Không lưu được đơn hàng',
    description: 'Sau khi chọn Lưu trên màn hình lập đơn bán hàng, trạng thái xử lý kéo dài và chưa hiển thị thông báo hoàn tất. Có thể kèm mã E101.',
    productId: productIds.sales, moduleId: moduleIds.orders, version: '3.8.2–3.8.4', tagIds: [tagIds.saving], error: 'E101',
    published: '2026-12-15', verifiedBy: 'Nguyễn Minh Anh',
    steps: ['Ghi lại mã đơn đang thao tác và thời điểm xảy ra lỗi. Tránh bấm Lưu thêm lần nữa khi màn hình còn đang xử lý.', 'Mở danh sách đơn hàng ở tab khác và tìm theo mã đơn. Nếu đơn đã xuất hiện, mở lại để đối chiếu nội dung.', 'Nếu danh sách chưa có đơn hoặc vẫn báo lỗi, giữ màn hình hiện tại và chuyển thông tin cho kỹ thuật.'],
    descriptionFiles: [{ kind: 'image', name: 'Màn hình lưu đơn hàng', src: '/samples/don-hang.png', caption: 'Ảnh minh họa màn hình đang xử lý sau khi chọn Lưu.' }],
    resolutionFiles: [{ kind: 'file', name: 'Mẫu ghi nhận sự cố.txt', src: '/samples/mau-ghi-nhan.txt', caption: 'Mẫu thu thập thông tin để chuyển kỹ thuật.' }],
  },
  {
    code: 126, state: 'published', title: 'Hóa đơn đã lập chưa hiển thị trên danh sách',
    description: 'Danh sách hóa đơn báo E101 khi người dùng tải lại sau khi lập chứng từ.',
    productId: productIds.invoices, moduleId: moduleIds.issuance, version: '2.6', tagIds: [tagIds.display], error: 'E101',
    published: '2026-12-14', verifiedBy: 'Trần Thu Hà',
    steps: ['Kiểm tra bộ lọc ngày lập và trạng thái trước khi đối chiếu danh sách.'],
  },
  {
    code: 127, state: 'published', title: 'Thông báo lỗi 123 khi đồng bộ danh mục',
    description: 'Hệ thống hiển thị mã lỗi 123 khi đồng bộ danh mục. Thông tin phân loại đang được rà soát.',
    error: '123', published: '2026-12-12', verifiedBy: 'Nguyễn Minh Anh',
    steps: ['Ghi lại mã lỗi, thời điểm và tên danh mục để trao đổi với kỹ thuật.'],
  },
  {
    code: 122, state: 'published', title: 'Danh sách đơn hàng tải chậm',
    description: 'Màn hình danh sách đơn hàng chờ lâu khi chọn khoảng thời gian rộng.',
    productId: productIds.sales, moduleId: moduleIds.orders, published: '2026-12-10', verifiedBy: 'Nguyễn Minh Anh',
    steps: ['Thu hẹp bộ lọc thời gian rồi tải lại danh sách.'],
  },
  {
    code: 121, state: 'published', title: 'Bản xem trước hóa đơn chưa hiển thị',
    description: 'Khung xem trước để trống sau khi mở hóa đơn vừa lập.',
    productId: productIds.invoices, moduleId: moduleIds.issuance, published: '2026-12-09', verifiedBy: 'Trần Thu Hà',
    steps: ['Đối chiếu số hóa đơn và mở lại bản xem trước từ danh sách.'],
  },
  { code: 124, state: 'draft', title: 'Hướng dẫn đang rà soát', description: '', steps: [], published: '' },
  { code: 125, state: 'archived', title: 'Quy trình lưu đơn cũ',
    description: 'Bản hướng dẫn cũ cho đơn bán hàng chờ xử lý sau khi bấm Lưu.',
    steps: ['Ghi lại mã đơn và đối chiếu đơn đã xuất hiện trong danh sách.', 'Nếu vẫn chưa thấy đơn, gửi thông tin cho kỹ thuật.'],
    published: '2026-11-18', verifiedBy: 'Nguyễn Minh Anh', replacement: 123 },
]

export const getPublishedArticles = (items: Article[]) => items.filter((article) => article.state === 'published')
  .sort((left, right) => right.published.localeCompare(left.published) ||
    (right.publishedAt ?? 0) - (left.publishedAt ?? 0) || right.code - left.code)
export const formatDate = (date: string) => date.split('-').reverse().join('/')
const publicationClock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
export const formatPublication = (article: Article) => article.publishedAt === undefined
  ? formatDate(article.published) : `${formatDate(article.published)} ${publicationClock.format(article.publishedAt)}`

import { moduleIds, productIds, tagIds } from '@/features/catalog/catalog'
