import { SelectField } from '@/components/shared/SelectField'
export const articleTypes = [
  {value:'news',label:'Tin tức'},
  {value:'issue',label:'Báo lỗi'},
  {value:'training',label:'Đào tạo (HDSD)'},
] as const
export type ArticleType = typeof articleTypes[number]['value']
export function articleTypeLabel(value?:string|null) {
  return articleTypes.find(item=>item.value===value)?.label ?? 'Chưa phân loại'
}
export function ArticleTypeBadge({value}:{value?:string|null}) {
  return <span className="status-badge">{articleTypeLabel(value)}</span>
}
export function ArticleTypeField({value,onChange,filter=false,disabled=false,hideLabel=false}:{value:string;onChange:(value:string)=>void;filter?:boolean;disabled?:boolean;hideLabel?:boolean}) {
  return <label className="field">{!hideLabel && 'Loại bài viết'}<SelectField aria-label="Loại bài viết" value={value} disabled={disabled} onValueChange={onChange}
    options={[{value:'',label:filter?'Tất cả loại bài':'Chưa phân loại'},...articleTypes]} /></label>
}
