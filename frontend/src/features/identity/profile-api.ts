import { apiRequest, writeWithCsrf, type ApiUser } from './auth-api'
import { syncSession } from './identity'
export type Profile=ApiUser & {rowVersion:string}
export class ProfileError extends Error {
  constructor(readonly status:number, message:string){super(message)}
}
async function checked(response:Response):Promise<Profile> {
  if(response.ok)return response.json()
  if(response.status===401 || response.status===403)void syncSession()
  throw new ProfileError(response.status,response.status===409?'Hồ sơ đã thay đổi ở nơi khác.':response.status===422?'Nhập tên hiển thị từ 1 đến 100 ký tự.':'Chưa thể cập nhật hồ sơ. Hãy thử lại.')
}
export async function getProfile(signal?:AbortSignal){return checked(await apiRequest('me/profile',{signal}))}
export async function saveProfile(displayName:string,rowVersion:string){return checked(await writeWithCsrf('me/profile','PATCH',{displayName,rowVersion}))}
