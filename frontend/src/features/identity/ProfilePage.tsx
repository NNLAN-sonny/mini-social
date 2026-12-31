import { useEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal, ModalActions } from '@/components/shared/Modal'
import { State } from '@/components/shared/State'
import { useWorkspace } from '@/features/authoring/workspace'
import { getProfile, saveProfile, ProfileError, type Profile } from './profile-api'
import { updateProfileName, useIdentity } from './identity'
import { ListPage } from '@/components/shared/ListPage'
import { FormField, FormMessage } from '@/components/shared/FormField'
import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/card'
import { AccountIdentity } from '@/components/shared/AccountIdentity'
import { PasswordForm } from './credentials'
import './profile.css'
import { ArrowRight, LockKeyhole } from 'lucide-react'

export function ProfilePage() {
  const account=useIdentity(s=>s.remoteUser?.id)
  const epoch=useIdentity(s=>s.epoch)
  return <ProfileForm key={account+':'+epoch}/>
}
function ProfileForm() {
  const client=useQueryClient()
  const [profile,setProfile]=useState<Profile>()
  const [name,setName]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [passwordOpen,setPasswordOpen]=useState(false)
  const [passwordBusy,setPasswordBusy]=useState(false)
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [conflict,setConflict]=useState(false)
  const [latest,setLatest]=useState<Profile>()
  const [retry,setRetry]=useState(0)
  const uncertain=useRef(false)
  const alive=useRef(true)
  const sending=useRef(false)
  const input=useRef<HTMLInputElement>(null)
  const dirty=!!profile && name!==profile.displayName
  const valid=Array.from(name.trim()).length>=1 && Array.from(name.trim()).length<=100
  const changed=!!profile && name.trim()!==profile.displayName
  const blocker=useBlocker(dirty||busy)
  useBeforeUnload(event=>{if(dirty||busy)event.preventDefault()})
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  useEffect(()=>{
    const controller=new AbortController()
    setLoading(true);setError('')
    void getProfile(controller.signal).then(data=>{
      if(!controller.signal.aborted){setProfile(data);setName(data.displayName);updateProfileName(data.id,data.displayName)}
    }).catch(()=>{if(!controller.signal.aborted)setError('Chưa thể tải hồ sơ. Hãy thử lại.')})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[retry])
  useEffect(()=>{
    useWorkspace.getState().setDirty(dirty||busy)
    return()=>useWorkspace.getState().setDirty(false)
  },[dirty,busy])

  function accepted(data:Profile){
    setProfile(data);setName(data.displayName);setConflict(false);setLatest(undefined)
    setNotice('Đã cập nhật hồ sơ');setError('');uncertain.current=false
    updateProfileName(data.id,data.displayName)
    void client.invalidateQueries({predicate:q=>['questions','admin-articles','catalog'].includes(String(q.queryKey[0]))})
  }
  async function save(){
    if(!profile||sending.current)return
    if(!valid){setError('Nhập tên hiển thị từ 1 đến 100 ký tự.');input.current?.focus();return}
    sending.current=true;setBusy(true);setError('');setNotice('')
    try{
      if(uncertain.current){
        const fresh=await getProfile()
        if(!alive.current)return
        if(fresh.displayName===name.trim()){accepted(fresh);return}
        if(fresh.rowVersion!==profile.rowVersion){setConflict(true);setLatest(fresh);setError('Hồ sơ đã thay đổi ở nơi khác.');return}
        uncertain.current=false
      }
      const saved=await saveProfile(name.trim(),profile.rowVersion)
      if(alive.current)accepted(saved)
    }catch(reason){
      if(!alive.current)return
      if(reason instanceof ProfileError && reason.status===409){setConflict(true);setLatest(undefined)}
      else uncertain.current=!(reason instanceof ProfileError) || reason.status>=500
      setError(reason instanceof ProfileError?reason.message:'Chưa nhận được xác nhận lưu hồ sơ. Hãy thử lại.')
    }finally{sending.current=false;if(alive.current)setBusy(false)}
  }
  async function compare(){
    setBusy(true)
    try{const fresh=await getProfile();if(alive.current)setLatest(fresh)}
    catch{if(alive.current)setError('Chưa tải được bản hệ thống. Hãy thử So sánh lại.')}
    finally{if(alive.current)setBusy(false)}
  }
  function choose(keep:boolean){
    if(!latest)return
    setProfile(latest);if(!keep)setName(latest.displayName)
    updateProfileName(latest.id,latest.displayName)
    setConflict(false);setLatest(undefined);setError('');uncertain.current=false;input.current?.focus()
  }
  return <ListPage className="profile-layout" title="Hồ sơ cá nhân" label="Thông tin hồ sơ" busy={loading}>
    {loading ? <State title="Đang tải hồ sơ cá nhân"/>
      : !profile ? <State error title={error}><Button onClick={()=>setRetry(n=>n+1)}>Thử lại</Button></State>
      : <>
        <Card asChild><form onSubmit={event=>{event.preventDefault();void save()}} noValidate aria-label="Thông tin cá nhân">
          <CardHeader className="border-b border-[var(--border)] pb-6">
            <AccountIdentity name={profile.displayName}>
              <p className="muted">{profile.loginName} · {profile.role==='Admin'?'Quản trị viên':'Người xem'}</p>
            </AccountIdentity>
          </CardHeader>
          <CardContent>
            <FormField id="profile-name" label="Tên hiển thị" description="Tối đa 100 ký tự.">
              <Input ref={input} id="profile-name" value={name} disabled={busy} aria-invalid={!valid} aria-describedby="profile-name-help" onChange={e=>{setName(e.target.value);setNotice('')}}/>
            </FormField>
            {error && <>
              <FormMessage error>{error}</FormMessage>
              {conflict?<Button type="button" variant="outline" disabled={busy} onClick={()=>void compare()}>So sánh</Button>
                :uncertain.current && <Button type="button" variant="outline" disabled={busy} onClick={()=>void save()}>Thử lại</Button>}
            </>}
            {notice && <FormMessage>{notice}</FormMessage>}
          </CardContent>
          <CardFooter className="justify-end" style={{borderTop: 0, paddingTop: 0}}>
            <Button type="button" variant="outline" disabled={busy} onClick={()=>setPasswordOpen(true)}>Đổi mật khẩu</Button>
            <Button type="submit" disabled={!changed||busy||conflict}>{busy?'Đang lưu…':'Lưu thay đổi'}</Button>
          </CardFooter>
        </form></Card>
        <div role="navigation" aria-label="Lối tắt cá nhân" className="profile-shortcuts">
          <Button asChild variant="outline">
            <Link to="/questions?scope=mine">
              Câu hỏi của tôi <ArrowRight size={18} aria-hidden="true"/>
            </Link>
          </Button>
          {profile.role==='Admin' && <Button asChild variant="outline">
            <Link to="/admin/articles?scope=mine">
              Bài do tôi tạo <ArrowRight size={18} aria-hidden="true"/>
            </Link>
          </Button>}
        </div>
        {passwordOpen && <Modal title={<span className="inline-flex items-center gap-2"><LockKeyhole size={18} color="var(--primary)" aria-hidden="true"/>Đổi mật khẩu</span>} closeButton busy={passwordBusy} onClose={()=>setPasswordOpen(false)}>
          <PasswordForm onBusyChange={setPasswordBusy} onClose={()=>setPasswordOpen(false)}
            onSuccess={()=>{setPasswordOpen(false);setNotice('Đã đổi mật khẩu.')}}/>
        </Modal>}
        {conflict && latest && <Modal title="So sánh tên hiển thị" onClose={()=>setLatest(undefined)} busy={busy}>
          <FormField id="profile-entered-name" label="Tên bạn vừa nhập"><Input id="profile-entered-name" readOnly value={name}/></FormField>
          <FormField id="profile-system-name" label="Tên trên hệ thống"><Input id="profile-system-name" readOnly value={latest.displayName}/></FormField>
          <ModalActions><Button variant="outline" onClick={()=>choose(false)}>Dùng bản hệ thống</Button>
            <Button onClick={()=>choose(true)}>Giữ tên vừa nhập</Button></ModalActions>
        </Modal>}
        {(blocker.state==='blocked') && <Modal title="Bỏ thay đổi hồ sơ?" busy={busy} onClose={()=>{if(blocker.state==='blocked')blocker.reset()}}>
          <p>Tên đang sửa chưa được lưu.</p><ModalActions>
            <Button variant="outline" disabled={busy} onClick={()=>{if(blocker.state==='blocked')blocker.reset()}}>Ở lại</Button>
            <Button disabled={busy} onClick={()=>{setName(profile.displayName);setConflict(false);setError('');if(blocker.state==='blocked')blocker.proceed()}}>Bỏ thay đổi</Button>
          </ModalActions>
        </Modal>}
      </>}
  </ListPage>
}
