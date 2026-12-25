import type { RichDocument } from '@/components/shared/richText'

export type LabFile = { id: string; name: string; type: string; size: number; blob: Blob }
export type LabArticle = {
  id: string
  ownerId: string
  title: string
  contentDoc: RichDocument
  files: LabFile[]
  updatedAt: number
}

const databaseName = 'vacom-article-lab'
const storeName = 'articles'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Kho dữ liệu thử nghiệm đang được mở ở tab khác.'))
  })
}

async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, resolve: (value: T) => void, reject: (reason: unknown) => void) => void): Promise<T> {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(storeName, mode)
    let result: T
    let ready = false
    transaction.oncomplete = () => { db.close(); if (ready) resolve(result) }
    transaction.onerror = () => { db.close(); reject(transaction.error) }
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Không thể lưu dữ liệu thử nghiệm.')) }
    run(transaction.objectStore(storeName), value => { result = value; ready = true }, reject)
  })
}

export function listLabArticles(ownerId: string) {
  return transact<LabArticle[]>('readonly', (store, resolve) => {
    const request = store.getAll()
    request.onsuccess = () => resolve((request.result as LabArticle[])
      .filter(article => article.ownerId === ownerId)
      .sort((a, b) => b.updatedAt - a.updatedAt))
  })
}

export function saveLabArticle(article: LabArticle) {
  return transact<void>('readwrite', (store, resolve) => {
    store.put(article)
    resolve(undefined)
  })
}

export function deleteLabArticle(id: string) {
  return transact<void>('readwrite', (store, resolve) => {
    store.delete(id)
    resolve(undefined)
  })
}

export function resetLabArticles(ownerId: string) {
  return transact<void>('readwrite', (store, resolve) => {
    const request = store.openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) { resolve(undefined); return }
      if ((cursor.value as LabArticle).ownerId === ownerId) cursor.delete()
      cursor.continue()
    }
  })
}
