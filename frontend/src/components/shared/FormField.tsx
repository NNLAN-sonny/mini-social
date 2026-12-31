import type { ReactNode } from 'react'
import './form-field.css'

export function FormField({id,label,description,children,layout='vertical'}:{id:string;label:string;description?:string;children:ReactNode;layout?:'vertical'|'horizontal'}) {
  return <div className="form-field" data-layout={layout}>
    <label htmlFor={id}>{label}</label>
    {children}
    {description && <p className="muted" id={id+'-help'}>{description}</p>}
  </div>
}
export function FormMessage({children,error=false}:{children:ReactNode;error?:boolean}) {
  return <p className={error?'field-error':'muted'} role={error?'alert':'status'}>{children}</p>
}

export function FormFieldGroup({children,columns=1}:{children:ReactNode;columns?:1|2|3}) {
  return <div className="form-field-group" data-columns={columns}>{children}</div>
}
