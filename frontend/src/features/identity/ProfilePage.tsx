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
import { FormField, FormFieldGroup, FormMessage } from '@/components/shared/FormField'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card'
import { MessageCircleQuestion, FileText } from 'lucide-react'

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
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [conflict,setConflict]=useState(false)
  const [latest,setLatest]=useState<Profile>()
  const [discard,setDiscard]=useState(false)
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
  return <ListPage title="Hồ sơ cá nhân" label="Thông tin hồ sơ" busy={loading}>
    {loading ? <State title="Đang tải hồ sơ cá nhân"/>
      : !profile ? <State error title={error}><Button onClick={()=>setRetry(n=>n+1)}>Thử lại</Button></State>
      : <>
        <Card asChild><form onSubmit={event=>{event.preventDefault();void save()}} noValidate aria-labelledby="profile-details-title">
          <CardHeader><CardTitle id="profile-details-title">Thông tin cá nhân</CardTitle></CardHeader>
          <CardContent>
            <FormFieldGroup>
              <FormField layout="horizontal" id="profile-role" label="Vai trò">
                <Input id="profile-role" value={profile.role==='Admin'?'Quản trị viên':'Người xem'} disabled/>
              </FormField>
              <FormField layout="horizontal" id="profile-email" label="Email">
                <Input id="profile-email" type="email" value={profile.loginName} disabled/>
              </FormField>
              <FormField layout="horizontal" id="profile-name" label="Tên hiển thị" description="Tối đa 100 ký tự.">
                <Input ref={input} id="profile-name" value={name} disabled={busy} aria-invalid={!valid} aria-describedby="profile-name-help" onChange={e=>{setName(e.target.value);setNotice('')}}/>
              </FormField>
            </FormFieldGroup>
            {error && <>
              <FormMessage error>{error}</FormMessage>
              {conflict?<Button type="button" variant="outline" disabled={busy} onClick={()=>void compare()}>So sánh</Button>
                :uncertain.current && <Button type="button" variant="outline" disabled={busy} onClick={()=>void save()}>Thử lại</Button>}
            </>}
            {notice && <FormMessage>{notice}</FormMessage>}
          </CardContent>
          <CardFooter>
            <Button type="button" variant="outline" disabled={!dirty||busy} onClick={()=>setDiscard(true)}>Hủy</Button>
            <Button type="submit" disabled={!changed||busy||conflict}>{busy?'Đang lưu…':'Lưu thay đổi'}</Button>
          </CardFooter>
        </form></Card>
        <Card asChild><nav aria-label="Lối tắt cá nhân">
          <CardHeader><CardTitle>Truy cập nhanh</CardTitle>
            <CardDescription>Tìm lại câu hỏi và bài viết của bạn.</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild variant="outline"><Link to="/questions?scope=mine"><MessageCircleQuestion size={16} aria-hidden="true"/>Câu hỏi của tôi</Link></Button>
            {profile.role==='Admin' && <Button asChild variant="outline"><Link to="/admin/articles?scope=mine"><FileText size={16} aria-hidden="true"/>Bài do tôi tạo</Link></Button>}
          </CardFooter>
        </nav></Card>
        {conflict && latest && <Modal title="So sánh tên hiển thị" onClose={()=>setLatest(undefined)} busy={busy}>
          <FormField id="profile-entered-name" label="Tên bạn vừa nhập"><Input id="profile-entered-name" readOnly value={name}/></FormField>
          <FormField id="profile-system-name" label="Tên trên hệ thống"><Input id="profile-system-name" readOnly value={latest.displayName}/></FormField>
          <ModalActions><Button variant="outline" onClick={()=>choose(false)}>Dùng bản hệ thống</Button>
            <Button onClick={()=>choose(true)}>Giữ tên vừa nhập</Button></ModalActions>
        </Modal>}
        {(discard||blocker.state==='blocked') && <Modal title="Bỏ thay đổi hồ sơ?" busy={busy} onClose={()=>{setDiscard(false);if(blocker.state==='blocked')blocker.reset()}}>
          <p>Tên đang sửa chưa được lưu.</p><ModalActions>
            <Button variant="outline" disabled={busy} onClick={()=>{setDiscard(false);if(blocker.state==='blocked')blocker.reset()}}>Ở lại</Button>
            <Button disabled={busy} onClick={()=>{setName(profile.displayName);setDiscard(false);setConflict(false);setError('');if(blocker.state==='blocked')blocker.proceed()}}>Bỏ thay đổi</Button>
          </ModalActions>
        </Modal>}
      </>}
  </ListPage>
}
