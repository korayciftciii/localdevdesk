// Şifreli dosya deposu: data/objects/<ilk 2 karakter>/<HMAC>
// Dosya biçimi: [12 bayt IV][AES-256-GCM şifreli içerik][16 bayt doğrulama etiketi]
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync } from 'node:fs'
import { appendFile, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { app, shell } from 'electron'
import { all, get, run } from './db'
import { dataDir } from './paths'
import { dataKey, decrypt, encrypt, keyedHash } from './vault'
import { tx } from './i18n'

const root = join(dataDir, 'objects')
const tempRoot = join(app.getPath('temp'), 'localdevdesk-opened')
const objectPath = (hash: string): string => join(root, hash.slice(0, 2), hash)

export function createFolder(projectId: number, parentId: number | null, name: string): number {
  return run('INSERT INTO folders (project_id, parent_id, name_enc) VALUES (?, ?, ?)', projectId, parentId, encrypt(name))
}

/** Dosyayı, klasörse alt klasörleriyle birlikte içeri alır. */
export async function addPath(projectId: number, folderId: number | null, source: string): Promise<void> {
  const info = await stat(source)
  if (info.isFile()) return addFile(projectId, folderId, source)
  if (!info.isDirectory()) return
  const id = createFolder(projectId, folderId, basename(source))
  for (const entry of await readdir(source, { withFileTypes: true })) {
    // Sembolik bağlar atlanır: döngüye girmesin.
    if (entry.isFile() || entry.isDirectory()) await addPath(projectId, id, join(source, entry.name))
  }
}

async function addFile(projectId: number, folderId: number | null, source: string): Promise<void> {
  const { hash, size } = await storeObject(source)
  run(
    'INSERT INTO documents (project_id, folder_id, name_enc, hash, size) VALUES (?, ?, ?, ?, ?)',
    projectId, folderId, encrypt(basename(source)), hash, size
  )
}

/** Uygulama içinde oluşturulan yeni dosya. */
export async function createFile(projectId: number, folderId: number | null, name: string, data: Buffer): Promise<number> {
  const hash = await storeBuffer(data)
  return run('INSERT INTO documents (project_id, folder_id, name_enc, hash, size) VALUES (?, ?, ?, ?, ?)', projectId, folderId, encrypt(name), hash, data.length)
}

export async function addTaskFile(taskId: number, source: string): Promise<void> {
  if (!(await stat(source)).isFile()) throw new Error(tx('Dosya değil: {0}', basename(source)))
  const { hash, size } = await storeObject(source)
  run('INSERT INTO task_files (task_id, name_enc, hash, size) VALUES (?, ?, ?, ?)', taskId, encrypt(basename(source)), hash, size)
}

/** Dosyayı şifreleyip depoya yazar. */
async function storeObject(source: string): Promise<{ hash: string; size: number }> {
  await mkdir(root, { recursive: true })
  const staging = join(root, `.${randomUUID()}.tmp`)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', dataKey(), iv)
  const hasher = keyedHash()
  let size = 0
  const tap = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hasher.update(chunk)
      size += chunk.length
      done(null, chunk)
    }
  })

  try {
    await appendFile(staging, iv)
    await pipeline(createReadStream(source), tap, cipher, createWriteStream(staging, { flags: 'a' }))
    await appendFile(staging, cipher.getAuthTag())

    const hash = hasher.digest('hex')
    const target = objectPath(hash)
    await mkdir(join(root, hash.slice(0, 2)), { recursive: true })
    if (!existsSync(target)) await rename(staging, target)
    return { hash, size }
  } finally {
    await rm(staging, { force: true })
  }
}

/** Bellekteki içeriği (not görseli) şifreleyip depoya yazar. */
export async function storeBuffer(data: Buffer): Promise<string> {
  const hasher = keyedHash()
  hasher.update(data)
  const hash = hasher.digest('hex')
  const target = objectPath(hash)
  if (existsSync(target)) return hash
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', dataKey(), iv)
  const body = Buffer.concat([cipher.update(data), cipher.final()])
  await mkdir(join(root, hash.slice(0, 2)), { recursive: true })
  const staging = join(root, `.${randomUUID()}.tmp`)
  await appendFile(staging, Buffer.concat([iv, body, cipher.getAuthTag()]))
  await rename(staging, target)
  return hash
}

export async function readObject(hash: string): Promise<Buffer> {
  const file = await readFile(objectPath(hash))
  const decipher = createDecipheriv('aes-256-gcm', dataKey(), file.subarray(0, 12))
  decipher.setAuthTag(file.subarray(-16))
  return Buffer.concat([decipher.update(file.subarray(12, -16)), decipher.final()])
}

async function decryptTo(hash: string, target: string): Promise<void> {
  const path = objectPath(hash)
  const { size } = await stat(path)
  const iv = Buffer.alloc(12)
  const tag = Buffer.alloc(16)
  const handle = await open(path, 'r')
  try {
    await handle.read(iv, 0, 12, 0)
    await handle.read(tag, 0, 16, size - 16)
  } finally {
    await handle.close()
  }
  const decipher = createDecipheriv('aes-256-gcm', dataKey(), iv)
  decipher.setAuthTag(tag)
  const body = size > 28 ? createReadStream(path, { start: 12, end: size - 17 }) : Readable.from([])
  try {
    await pipeline(body, decipher, createWriteStream(target))
  } catch (error) {
    await rm(target, { force: true })
    throw error
  }
}

type Source = 'documents' | 'task_files'

function document(id: number, source: Source): { name: string; hash: string } {
  const doc = get<{ name_enc: string; hash: string }>(`SELECT name_enc, hash FROM ${source} WHERE id = ?`, id)
  if (!doc) throw new Error(tx('Doküman bulunamadı'))
  return { name: decrypt(doc.name_enc), hash: doc.hash }
}

export const nameOf = (id: number, source: Source = 'documents'): string => document(id, source).name

export const exportTo = (id: number, target: string, source: Source = 'documents'): Promise<void> =>
  decryptTo(document(id, source).hash, target)

/** Çözülmüş geçici kopya açılır; kilitlenince ve kapanırken silinir. */
export async function openDocument(id: number, source: Source = 'documents'): Promise<void> {
  const doc = document(id, source)
  const dir = join(tempRoot, randomUUID())
  await mkdir(dir, { recursive: true })
  const target = join(dir, doc.name)
  await decryptTo(doc.hash, target)
  const error = await shell.openPath(target)
  if (error) throw new Error(error)
}

// Başka programda açık kalan dosya Windows'ta silinemez; bir sonraki temizlikte tekrar denenir.
export const clearTemp = (): Promise<void> => rm(tempRoot, { recursive: true, force: true }).catch(() => {})

/** Hiçbir dokümanın göstermediği nesneleri siler. */
export async function collectGarbage(): Promise<void> {
  if (!existsSync(root)) return
  const used = new Set(all<{ hash: string }>('SELECT hash FROM documents UNION SELECT hash FROM task_files UNION SELECT hash FROM note_images').map((r) => r.hash))
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isFile()) await rm(join(root, entry.name), { force: true }) // yarım kalmış yükleme
    else
      for (const file of await readdir(join(root, entry.name))) {
        if (!used.has(file)) await rm(join(root, entry.name, file), { force: true })
      }
  }
}
