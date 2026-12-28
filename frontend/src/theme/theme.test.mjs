import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { startTheme, setTheme, getTheme, themeStorageKey } from './theme.ts'

function browser(saved, dark=false, blocked=false) {
  const values=new Map(saved ? [[themeStorageKey,saved]] : [])
  const classes=new Set()
  const root={dataset:{},style:{},classList:{toggle(name,on){on?classes.add(name):classes.delete(name)}}}
  const mediaEvents=new Set()
  const events=new Map()
  const media={matches:dark,addEventListener(_name,fn){mediaEvents.add(fn)},removeEventListener(_name,fn){mediaEvents.delete(fn)}}
  const storage={getItem(key){if(blocked)throw Error('blocked');return values.get(key)??null},setItem(key,value){if(blocked)throw Error('blocked');values.set(key,value)}}
  globalThis.localStorage=storage
  globalThis.document={documentElement:root}
  globalThis.window={matchMedia:()=>media,addEventListener(name,fn){events.set(name,fn)},removeEventListener(name){events.delete(name)}}
  return {root,classes,values,storage,events,
    system(dark){media.matches=dark;mediaEvents.forEach(fn=>fn())},
    storageEvent(key,newValue,storageArea=storage){events.get('storage')?.({key,newValue,storageArea})}}
}

test('defaults to light and explicit toggle persists without tracking OS',()=>{
  const b=browser(undefined,true)
  const stop=startTheme()
  assert.equal(getTheme(),'light')
  assert.equal(b.root.dataset.theme,'light')
  setTheme('dark')
  assert.equal(b.values.get(themeStorageKey),'dark')
  b.system(false)
  assert.equal(b.root.dataset.theme,'dark')
  assert.ok(b.classes.has('dark'))
  assert.equal(b.root.style.colorScheme,'dark')
  setTheme('light')
  b.system(true)
  assert.equal(b.root.dataset.theme,'light')
  stop()
  assert.equal(b.events.size,0)
})

test('saved preference, invalid storage, and unavailable storage',()=>{
  for(const [saved,os,expected] of [['light',true,'light'],['dark',false,'dark'],['bad',true,'light'],['system',true,'light']]) {
    const b=browser(saved,os)
    const stop=startTheme()
    assert.equal(b.root.dataset.theme,expected)
    stop()
  }
  const b=browser(undefined,true,true)
  const stop=startTheme()
  assert.equal(b.root.dataset.theme,'light')
  assert.doesNotThrow(()=>setTheme('light'))
  assert.equal(b.root.dataset.theme,'light')
  stop()
})

test('other tabs synchronize preference and storage clearing restores light',()=>{
  const b=browser('light',true)
  const stop=startTheme()
  b.storageEvent(themeStorageKey,'dark',{}) // Ignore sessionStorage.
  assert.equal(getTheme(),'light')
  b.storageEvent(themeStorageKey,'dark')
  assert.equal(getTheme(),'dark')
  b.storageEvent(null,null)
  assert.equal(getTheme(),'light')
  assert.equal(b.root.dataset.theme,'light')
  stop()
})

test('HTML bootstrap applies the same theme before React loads',()=>{
  const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
  const source=html.match(/<script>([\s\S]*?)<\/script>/)[1]
  for(const [saved,os,blocked,expected] of [[undefined,true,false,'light'],['light',true,false,'light'],['dark',false,false,'dark'],['invalid',false,false,'light'],[undefined,true,true,'light']]) {
    const b=browser(saved,os,blocked)
    vm.runInNewContext(source,{localStorage:b.storage,document:{documentElement:b.root},matchMedia:()=>({matches:os})})
    assert.equal(b.root.dataset.theme,expected)
    assert.equal(b.root.style.colorScheme,expected)
    assert.equal(b.classes.has('dark'),expected==='dark')
  }
})
