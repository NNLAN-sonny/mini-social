import { Popover } from 'radix-ui'
import { Link, useLocation } from 'react-router'
import { ChevronDown, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { authPath, useIdentity } from './identity'
import './profile.css'

export function AccountMenu({onLogout, busy}:{onLogout:()=>void; busy:boolean}) {
  const user=useIdentity(state=>state.remoteUser)
  const {pathname,search,hash}=useLocation()
  if(!user)return null
  return <Popover.Root key={pathname+search}>
    <Popover.Trigger asChild><Button variant="ghost" className="account-trigger" aria-label="Menu tài khoản">
      <UserRound size={18}/><span>{user.name}</span><ChevronDown size={15}/>
    </Button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="panel account-menu stack compact" align="end" sideOffset={8} aria-label="Tài khoản">
      <strong>{user.name}</strong><span className="muted">{user.email}</span>
      <Popover.Close asChild><Link to="/me">Hồ sơ cá nhân</Link></Popover.Close>
      <Popover.Close asChild><Link to="/questions?scope=mine">Câu hỏi của tôi</Link></Popover.Close>
      {user.role==='Admin' && <Popover.Close asChild><Link to="/admin/articles?scope=mine">Bài do tôi tạo</Link></Popover.Close>}
      <Popover.Close asChild><Link to={authPath('/change-password',pathname+search+hash)}>Đổi mật khẩu</Link></Popover.Close>
      <Popover.Close asChild><Button variant="ghost" disabled={busy} onClick={onLogout}>Đăng xuất</Button></Popover.Close>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}
