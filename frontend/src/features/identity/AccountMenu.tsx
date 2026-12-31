import { Popover } from 'radix-ui'
import { Link, useLocation } from 'react-router'
import { ChevronDown, UserRound, MessageCircleQuestion, FileText, KeyRound, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardActions } from '@/components/shared/AdminGrid'
import { AccountIdentity } from '@/components/shared/AccountIdentity'
import { authPath, useIdentity } from './identity'

export function AccountMenu({onLogout,busy}:{onLogout:()=>void;busy:boolean}) {
  const user=useIdentity(state=>state.remoteUser)
  const {pathname,search,hash}=useLocation()
  if(!user)return null
  return <CardActions key={pathname+search} label="Tài khoản" wide
    trigger={<Button variant="ghost" aria-label="Menu tài khoản"><AccountIdentity name={user.name} compact/><ChevronDown size={15} aria-hidden="true"/></Button>}
    header={<AccountIdentity name={user.name} email={user.email} role={user.role}/>}>
    <Popover.Close asChild><Button asChild variant="ghost"><Link to="/me"><UserRound size={16} aria-hidden="true"/>Hồ sơ cá nhân</Link></Button></Popover.Close>
    <Popover.Close asChild><Button asChild variant="ghost"><Link to="/questions?scope=mine"><MessageCircleQuestion size={16} aria-hidden="true"/>Câu hỏi của tôi</Link></Button></Popover.Close>
    {user.role==='Admin' && <Popover.Close asChild><Button asChild variant="ghost"><Link to="/admin/articles?scope=mine"><FileText size={16} aria-hidden="true"/>Bài do tôi tạo</Link></Button></Popover.Close>}
    <Popover.Close asChild><Button asChild variant="ghost"><Link to={authPath('/change-password',pathname+search+hash)}><KeyRound size={16} aria-hidden="true"/>Đổi mật khẩu</Link></Button></Popover.Close>
    <Popover.Close asChild><Button variant="ghost" disabled={busy} onClick={onLogout}><LogOut size={16} aria-hidden="true"/>Đăng xuất</Button></Popover.Close>
  </CardActions>
}
