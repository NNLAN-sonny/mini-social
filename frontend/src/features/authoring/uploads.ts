import type { Upload } from './workspace'
import { uploadUrl } from './workspace'

const MiB = 1024 * 1024
const extensionPattern = /\.(?:jpe?g|png|webp|pdf|txt|log|csv|docx|xlsx)$/i
const imagePattern = /\.(?:jpe?g|png|webp)$/i
export const samples = {
  image: { name: 'Ảnh màn hình lưu đơn.png', src: '/samples/don-hang.png', size: 10238, kind: 'image' },
  file: { name: 'Mẫu ghi nhận sự cố.txt', src: '/samples/mau-ghi-nhan.txt', size: 294, kind: 'file' },
} as const

export const acceptedExtensions = '.jpg,.jpeg,.png,.webp,.pdf,.txt,.log,.csv,.docx,.xlsx'

export function prepareUpload(input: File | typeof samples.image | typeof samples.file, files: Upload[]): Upload {
  const name = input.name
  const kind = imagePattern.test(name) ? 'image' : 'file'
  const base = { id: crypto.randomUUID(), name, kind, size: input.size, caption: '', src: '' } as const
  let reason = ''
  if (!extensionPattern.test(name)) reason = 'Loại tệp chưa được hỗ trợ.'
  else if (input instanceof File && input.size === 0) reason = 'Tệp không có nội dung.'
  else if (input.size > 20 * MiB) reason = 'Tệp vượt giới hạn 20 MiB.'
  else if (files.length >= 20) reason = 'Mỗi bài đính kèm tối đa 20 tệp.'
  else if (files.reduce((total, file) => total + file.size, input.size) > 100 * MiB) reason = 'Tổng dung lượng vượt 100 MiB.'
  if (reason) return { ...base, status: 'rejected', reason }
  return { ...base, status: 'pending', src: input instanceof File ? uploadUrl(input) : input.src }
}

export async function checkImage(file: Upload): Promise<boolean> {
  if (file.kind !== 'image') return true
  const image = new Image()
  image.src = file.src
  try {
    await image.decode()
    return true
  } catch {
    return false
  }
}
