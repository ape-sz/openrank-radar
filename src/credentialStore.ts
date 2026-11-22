const CREDENTIAL_STORAGE_KEY = 'openrank.credentials.v1'
const REMEMBER_PREFERENCE_KEY = 'openrank.credentials.remember'
const DATABASE_NAME = 'openrank-radar'
const STORE_NAME = 'secrets'
const KEY_NAME = 'credential-key'

type EncryptedValue = {iv: string; data: string}
type StoredCredentials = Record<string, string>

function bytesToBase64(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string) {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const request = window.indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'))
  })
}

async function loadKey() {
  const database = await openDatabase()
  try {
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(KEY_NAME)
      request.onsuccess = () => resolve(request.result as CryptoKey | undefined)
      request.onerror = () => reject(request.error ?? new Error('Credential key unavailable'))
    })
    if (existing) return existing
    const key = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(key, KEY_NAME)
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error ?? new Error('Credential key unavailable'))
    })
    return key
  } finally {
    database.close()
  }
}

export function loadRememberPreference() {
  try { return window.localStorage.getItem(REMEMBER_PREFERENCE_KEY) === '1' } catch { return false }
}

export function setRememberPreference(remember: boolean) {
  try {
    if (remember) window.localStorage.setItem(REMEMBER_PREFERENCE_KEY, '1')
    else window.localStorage.removeItem(REMEMBER_PREFERENCE_KEY)
  } catch {
    // Persistence is optional; the in-memory session remains usable.
  }
}

export async function loadRememberedCredentials(): Promise<StoredCredentials> {
  if (!loadRememberPreference()) return {}
  let stored: Record<string, EncryptedValue>
  try {
    stored = JSON.parse(window.localStorage.getItem(CREDENTIAL_STORAGE_KEY) ?? '{}') as Record<string, EncryptedValue>
  } catch {
    return {}
  }
  const key = await loadKey()
  const credentials: StoredCredentials = {}
  for (const [sourceId, value] of Object.entries(stored)) {
    if (!value || typeof value.iv !== 'string' || typeof value.data !== 'string') continue
    try {
      const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: base64ToBytes(value.iv)}, key, base64ToBytes(value.data))
      credentials[sourceId] = new TextDecoder().decode(plain)
    } catch {
      // Ignore one invalid entry without blocking other credentials.
    }
  }
  return credentials
}

export async function saveRememberedCredentials(credentials: StoredCredentials) {
  if (!loadRememberPreference()) return
  const key = await loadKey()
  const stored: Record<string, EncryptedValue> = {}
  for (const [sourceId, token] of Object.entries(credentials)) {
    if (!token.trim()) continue
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const encrypted = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(token))
    stored[sourceId] = {iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(encrypted))}
  }
  try { window.localStorage.setItem(CREDENTIAL_STORAGE_KEY, JSON.stringify(stored)) } catch { /* optional persistence */ }
}

export function clearRememberedCredentials() {
  try { window.localStorage.removeItem(CREDENTIAL_STORAGE_KEY) } catch { /* optional persistence */ }
}
