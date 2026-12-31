import { useEffect, useMemo } from 'react'
import { useIdentity } from '@/features/identity/identity'
const positions=new Map<string,number>()
useIdentity.subscribe((next,previous)=>{if(next.epoch!==previous.epoch || next.remoteUser?.id!==previous.remoteUser?.id)positions.clear()})
export function useListScroll(path:string,ready:boolean){
  const user=useIdentity(s=>s.remoteUser?.id)
  const epoch=useIdentity(s=>s.epoch)
  const key=user+':'+epoch+':'+path
  const saved=useMemo(()=>positions.get(key)??0,[key])
  useEffect(()=>{
    if(!ready)return
    let active=false
    const frame=requestAnimationFrame(()=>{window.scrollTo(0,saved);active=true})
    const record=()=>{if(active)positions.set(key,window.scrollY)}
    window.addEventListener('scroll',record)
    return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',record)}
  },[key,ready,saved])
}
