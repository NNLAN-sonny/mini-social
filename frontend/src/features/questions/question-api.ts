import { useQuery } from '@tanstack/react-query'
import type { RichDocument } from '@/components/shared/richText'
import { apiRequest, writeWithCsrf } from '@/features/identity/auth-api'
import { syncSession, useIdentity } from '@/features/identity/identity'

export type Question = {
  id:string; code:number; title:string; summary:string; authorDisplayName:string
  createdAt:string; attachmentCount:number; status:'answered'|'unanswered'; tag:string
}
export type Detail = Question & {
  contentDoc:RichDocument
  articles:{code:number; title:string}[]
  attachments:{id:string; name:string; mime:string; contentUrl:string}[]
}
export type Page = {items:Question[]; page:number; pageSize:number; total:number}
export type Submission = {title:string; contentDoc:RichDocument; attachmentIds:string[]; requestId:string}

export class QuestionError extends Error {
  constructor(readonly status:number, message:string) { super(message) }
}

async function read<T>(request:Promise<Response>):Promise<T> {
  const response = await request
  if (response.ok) return response.json()
  if (response.status===401||response.status===403) void syncSession()
  const {code} = await response.json().catch(()=>({}))
  const reasons:Record<string,string> = {
    invalid_attachment_refs:'Tệp đính kèm chưa sẵn sàng hoặc đã được sử dụng.',
    invalid_document:'Hãy kiểm tra định dạng và độ dài nội dung.',
    content_required:'Hãy nhập nội dung câu hỏi.',
    issue_required:'Chỉ có thể liên kết với bài Báo lỗi. Hãy kiểm tra lại loại bài đã lưu.',
    invalid_questions:'Có câu hỏi không còn hợp lệ. Hãy kiểm tra lại danh sách.',
    concurrency_conflict:'Liên kết đã thay đổi ở nơi khác. Tải lại danh sách đã lưu trước khi chỉnh sửa tiếp.',
    request_conflict:'Yêu cầu đã được xử lý với nội dung khác. Hãy kiểm tra danh sách câu hỏi.',
  }
  throw new QuestionError(response.status,reasons[code] ?? 'Chưa thể hoàn tất yêu cầu. Hãy thử lại.')
}

export function useQuestions<T>(path:string, enabled=true) {
  const userId = useIdentity(s=>s.remoteUser?.id)
  const epoch = useIdentity(s=>s.epoch)
  return useQuery({
    enabled,
    queryKey:['questions',userId,epoch,path],
    queryFn:({signal})=>read<T>(apiRequest(path,{signal})),
    retry:(n,error)=>n<1 && (!(error instanceof QuestionError) || error.status>=500),
  })
}

export type QuestionLinks = {items:Question[]; version:string}

export function adminLinksPath(code:number) {
  return 'admin/articles/'+code+'/questions'
}

export function getQuestionLinks(code:number) {
  return read<QuestionLinks>(apiRequest(adminLinksPath(code)))
}

export function saveQuestionLinks(code:number, questionIds:string[], version:string) {
  return read<QuestionLinks>(writeWithCsrf(adminLinksPath(code),'PUT',{questionIds,version}))
}

export function createQuestion(body:Submission) {
  return read<Detail>(writeWithCsrf('questions','POST',body))
}

export async function discardUpload(id:string) {
  const path='questions/uploads/'+id
  const {rowVersion}=await read<{rowVersion:string}>(apiRequest(path))
  const response=await writeWithCsrf(path,'DELETE',{rowVersion})
  if (!response.ok && response.status!==404) throw new Error('Không thể xóa tệp tạm.')
}
