import { Badge } from '@/components/shared/Badge'
import { useQuery } from '@tanstack/react-query'
import { SelectField } from '@/components/shared/SelectField'
import { Button } from '@/components/ui/button'
import { apiRequest } from '@/features/identity/auth-api'
import { useIdentity } from '@/features/identity/identity'
import { useDemo } from '@/mocks/demo'
import { useCatalog, type Category } from '@/features/catalog/catalog'

export function useArticleTypes(enabled=true) {
  const userId=useIdentity(state=>state.remoteUser?.id)
  const demo=useDemo(state=>state.viewMode==='demo')
  const local=useCatalog(state=>state.articleTypes)
  const query=useQuery({queryKey:['article-types',userId],enabled:enabled&&!demo&&Boolean(userId),staleTime:30_000,
    queryFn:async({signal})=>{
      const response=await apiRequest('article-types',{signal})
      if(!response.ok)throw new Error('Chưa tải được loại bài viết.')
      const result=await response.json() as {items:{id:string;name:string;isActive:boolean}[]}
      return result.items.map(item=>({id:item.id,name:item.name,active:item.isActive})) as Category[]
    }})
  return {items:demo?local:query.data??[],loading:!demo&&enabled&&!query.data&&!query.error,
    error:query.error?.message??'',reload:()=>void query.refetch()}
}

export function ArticleTypeBadge({value, plain=false}:{value?:string|null;plain?:boolean}) {
  const {items}=useArticleTypes(Boolean(value))
  const label=value ? items.find(item=>item.id===value)?.name??'Loại bài viết' : 'Chưa phân loại'
  return plain ? <span className="muted">{label}</span> : <Badge>{label}</Badge>
}

export function ArticleTypeField({value,onChange,filter=false,disabled=false,hideLabel=false, prefix}:{value:string;onChange:(value:string)=>void;filter?:boolean;disabled?:boolean;hideLabel?:boolean;prefix?:string}) {
  const {items,loading,error,reload}=useArticleTypes()
  const options=items.filter(item=>filter||item.active||item.id===value).map(item=>({value:item.id,label:item.name+(!item.active?' (Đã ngừng sử dụng)':'')}))
  if(value&&!options.some(item=>item.value===value))options.push({value,label:loading?'Đang tải…':'Loại bài hiện tại'})
  return <label className="field">{!hideLabel && 'Loại bài viết'}<SelectField prefix={prefix} aria-label="Loại bài viết" value={value} disabled={disabled||loading||Boolean(error)} onValueChange={onChange}
      options={[{value:'',label:filter?(prefix?'Tất cả':hideLabel?'Loại bài':'Tất cả loại bài'):'Chưa phân loại'},...options]} />
    {error && <span role="alert" className="field-error">{error} <Button type="button" variant="ghost" onClick={reload}>Thử lại</Button></span>}
  </label>
}
