import { createHash } from 'node:crypto'
import type { WebContents } from 'electron'
import { Client, utils, type ClientChannel } from 'ssh2'
import { get, run } from './db'
import { decrypt, encrypt } from './vault'
import { tx } from './i18n'
import { log } from './log'

interface Session { client: Client; serverId: number; stream?: ClientChannel }
const sessions = new Map<string, Session>()

interface Row { host_enc: string; port_enc: string; username_enc: string; password_enc: string; fingerprint_enc: string | null; key_enc: string | null; passphrase_enc: string | null }

/** Kaydetmeden önce: yapıştırılan metin kullanılabilir bir özel anahtar mı? */
export function assertPrivateKey(key: string, passphrase: string): void {
  const parsed = utils.parseKey(key, passphrase || undefined)
  const first = Array.isArray(parsed) ? parsed[0] : parsed
  if (first instanceof Error || !first.isPrivateKey()) {
    throw new Error(tx('SSH anahtarı okunamadı. Özel anahtarı ve parolasını kontrol et.'))
  }
}

export function connect(sender: WebContents, sessionId: string, serverId: number, cols: number, rows: number): Promise<void> {
  const server = get<Row>('SELECT host_enc, port_enc, username_enc, password_enc, fingerprint_enc, key_enc, passphrase_enc FROM servers WHERE id = ?', serverId)
  if (!server) throw new Error(tx('Sunucu bulunamadı'))
  const password = decrypt(server.password_enc)
  const fingerprint = server.fingerprint_enc && decrypt(server.fingerprint_enc)
  const privateKey = server.key_enc ? decrypt(server.key_enc) : undefined
  const passphrase = (server.passphrase_enc && decrypt(server.passphrase_enc)) || undefined
  const client = new Client()
  const session: Session = { client, serverId }
  sessions.set(sessionId, session)

  const send = (channel: string, ...args: unknown[]): void => {
    if (!sender.isDestroyed()) sender.send(channel, ...args)
  }

  return new Promise((resolve, reject) => {
    let seen = ''
    let mismatch = false
    let ready = false

    const fail = (error: Error): void => {
      client.end()
      sessions.delete(sessionId)
      reject(error)
    }

    client
      .on('ready', () => {
        client.shell({ term: 'xterm-256color', cols, rows }, (error, stream) => {
          if (error) return fail(error)
          ready = true
          session.stream = stream
          // İlk bağlantıda sunucu anahtarını hatırla (trust on first use).
          run('UPDATE servers SET fingerprint_enc = ? WHERE id = ? AND fingerprint_enc IS NULL', encrypt(seen), serverId)
          stream.on('data', (data: Buffer) => send(`ssh:data:${sessionId}`, data))
          stream.stderr.on('data', (data: Buffer) => send(`ssh:data:${sessionId}`, data))
          stream.on('close', () => client.end())
          log('info', 'ssh', `Bağlandı (sunucu #${serverId})`)
          resolve()
        })
      })
      .on('keyboard-interactive', (_name, _instructions, _lang, prompts, finish) => {
        finish(prompts.map(() => password))
      })
      .on('error', (error) => {
        log('error', 'ssh', `SSH hatası (sunucu #${serverId})`, error.message)
        if (ready) send(`ssh:data:${sessionId}`, Buffer.from(`\r\n\x1b[31m${error.message}\x1b[0m\r\n`))
        else if (mismatch) {
          fail(new Error(tx('Sunucu anahtarı değişmiş! Sunucuyu yeniden kurmadıysan bağlanma. Kurduysan "Anahtarı sıfırla ve bağlan" düğmesine bas.')))
        } else fail(error)
      })
      .on('close', () => {
        sessions.delete(sessionId)
        if (ready) log('info', 'ssh', `Bağlantı kapandı (sunucu #${serverId})`)
        if (ready) send(`ssh:close:${sessionId}`)
        else reject(new Error(tx('Bağlantı kapandı')))
      })

    try {
      client.connect({
        host: decrypt(server.host_enc),
        port: Number(decrypt(server.port_enc)),
        username: decrypt(server.username_enc),
        password: password || undefined,
        privateKey,
        passphrase,
        tryKeyboard: password !== '',
        readyTimeout: 20000,
        keepaliveInterval: 30000,
        hostVerifier: (hostKey: Buffer) => {
          seen = createHash('sha256').update(hostKey).digest('base64')
          mismatch = fingerprint !== null && fingerprint !== seen
          return !mismatch
        }
      })
    } catch (error) {
      fail(error as Error)
    }
  })
}

export const write = (id: string, data: string): void => void sessions.get(id)?.stream?.write(data)
export const resize = (id: string, cols: number, rows: number): void =>
  void sessions.get(id)?.stream?.setWindow(rows, cols, 0, 0)

export function disconnect(id: string): void {
  sessions.get(id)?.client.end()
  sessions.delete(id)
}

export function disconnectWhere(predicate: (serverId: number) => boolean = () => true): void {
  for (const [id, session] of sessions) if (predicate(session.serverId)) disconnect(id)
}
