import { Link, useLocation, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'

// Shared URL-based scope selector; preserve filters and reset pagination.
export function ScopeTabs({label,mineLabel}:{label:string;mineLabel:string}) {
  const [params]=useSearchParams()
  const {pathname}=useLocation()
  const current=params.get('scope')==='mine'?'mine':'all'
  return <nav className="actions" aria-label={label}>
    {(['all','mine'] as const).map(scope=>{
      const next=new URLSearchParams(params)
      next.delete('page')
      if(scope==='mine')next.set('scope',scope)
      else next.delete('scope')
      return <Button key={scope} asChild variant="ghost">
        <Link to={{pathname,search:next.toString()}} aria-current={scope===current?'page':undefined}>{scope==='mine'?mineLabel:'Tất cả'}</Link>
      </Button>
    })}
  </nav>
}
