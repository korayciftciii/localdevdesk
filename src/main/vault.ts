// Zarf şifreleme: veriler rastgele bir veri anahtarıyla (DEK) şifrelenir. DEK, kullanıcı adı + şifreden
// scrypt ile türetilen anahtarla kilitlenip SQLite'a yazılır. Şifre hiçbir yerde saklanmaz.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync } from 'node:crypto'
import { getMeta as meta, setMeta, transaction } from './db'
import type { VaultStatus } from '../shared/types'
import { tx } from './i18n'

const MIN_LENGTH = 10
let key: Buffer | null = null

const derive = (password: string, salt: Buffer): Buffer =>
  scryptSync(password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })

function seal(data: Buffer, k: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', k, iv)
  const body = Buffer.concat([cipher.update(data), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}

function unseal(payload: string, k: Buffer): Buffer {
  const raw = Buffer.from(payload, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', k, raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()])
}

export function dataKey(): Buffer {
  if (!key) throw new Error(tx('Kasa kilitli'))
  return key
}

export const encrypt = (text: string): string => seal(Buffer.from(text, 'utf8'), dataKey())
export const decrypt = (payload: string): string => unseal(payload, dataKey()).toString('utf8')
/** İçeriği ele vermeden aynı dosyaları eşleştirmek için anahtarlı özet. */
export const keyedHash = () => createHmac('sha256', dataKey())
export const isUnlocked = (): boolean => key !== null

const normalize = (username: string): string => username.trim().toLocaleLowerCase('en')

function store(username: string, password: string, dek: Buffer): void {
  if (!normalize(username)) throw new Error(tx('Kullanıcı adı boş olamaz'))
  if (password.length < MIN_LENGTH) throw new Error(tx('Şifre en az {0} karakter olmalı', MIN_LENGTH))
  const salt = randomBytes(16)
  const wrapped = seal(
    Buffer.from(JSON.stringify({ user: normalize(username), dek: dek.toString('base64') })),
    derive(password, salt)
  )
  transaction(() => {
    setMeta('salt', salt.toString('base64'))
    setMeta('wrapped', wrapped)
  })
}

export function create(username: string, password: string): void {
  if (meta('wrapped')) throw new Error(tx('Kurulum zaten yapılmış'))
  const dek = randomBytes(32)
  store(username, password, dek)
  key = dek
}

export function status(): VaultStatus {
  if (!meta('wrapped')) return { state: 'new' }
  return { state: key ? 'unlocked' : 'locked' }
}

function verify(username: string, password: string): Buffer {
  try {
    const payload = JSON.parse(
      unseal(meta('wrapped')!, derive(password, Buffer.from(meta('salt')!, 'base64'))).toString('utf8')
    ) as { user: string; dek: string }
    if (payload.user === normalize(username)) return Buffer.from(payload.dek, 'base64')
  } catch {
    // GCM doğrulaması başarısız: yanlış şifre
  }
  throw new Error(tx('Kullanıcı adı veya şifre yanlış'))
}

export function unlock(username: string, password: string): void {
  key = verify(username, password)
}

export function lock(): void {
  key?.fill(0)
  key = null
}

// Veri anahtarı değişmediği için yalnızca zarf yeniden yazılır.
export function changePassword(username: string, current: string, next: string): void {
  store(username, next, verify(username, current))
}
