import type { ReactNode } from 'react'
import { Badge } from './Badge'
import './admin-grid.css'

export function AccountIdentity({name,email,role,children,compact=false}:{name:string;email?:string;role?:string;children?:ReactNode;compact?:boolean}) {
  const words=name.trim().split(/\s+/).filter(Boolean)
  const first=Array.from(words[0]??email??'?')[0]??'?'
  const last=words.length>1?Array.from(words.at(-1)!)[0]:''
  const Root=compact?'span':'div'
  const Details=compact?'span':'div'
  return <Root className="account-identity" data-compact={compact || undefined}>
    <span className="avatar" aria-hidden="true">{(first+last).toUpperCase()}</span>
    <Details><strong data-slot="account-name" title={name}>{name}</strong>
      {email && <p className="muted">{email}</p>}{children}
    </Details>
    {role && <Badge>{role}</Badge>}
  </Root>
}
