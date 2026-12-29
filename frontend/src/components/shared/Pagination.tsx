import { Button } from '@/components/ui/button'

export function Pagination({page,total,size,onPage,label='Chọn trang bài viết',showSummary=false}:{
  page:number;total:number;size:number;onPage:(page:number)=>void;label?:string;showSummary?:boolean
}) {
  const pageCount=Math.ceil(total/size)
  if(pageCount<=1)return null
  const pages=[...new Set([1,page-1,page,page+1,pageCount])].filter(value=>value>=1&&value<=pageCount).sort((a,b)=>a-b)
  return <nav className="article-pagination" aria-label={label}>
    <Button type="button" variant="outline" aria-label={showSummary?'Trang trước':undefined} disabled={page<=1} onClick={()=>onPage(page-1)}>Trước</Button>
    {showSummary && <span>Trang {page} / {pageCount}</span>}
    {!showSummary && pages.map((value,index)=><span key={value} className="pagination-slot">
      {index>0&&value-pages[index-1]>1&&<span className="pagination-ellipsis" aria-hidden="true">…</span>}
      <Button type="button" variant="outline" className={value===page?'active':''} aria-label={'Trang '+value} aria-current={value===page?'page':undefined} onClick={()=>onPage(value)}>{value}</Button>
    </span>)}
    <Button type="button" variant="outline" aria-label={showSummary?'Trang sau':undefined} disabled={page>=pageCount} onClick={()=>onPage(page+1)}>Sau</Button>
  </nav>
}
