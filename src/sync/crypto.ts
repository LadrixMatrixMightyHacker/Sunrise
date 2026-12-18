import type { Remote, RemoteRow } from './engine'

/**
 * Chiffrement de bout en bout de la synchronisation, comme Crescent.
 * La phrase secrète passe par PBKDF2 (600 000 tours, SHA-256) pour donner une clé AES-GCM de 256 bits.
 * Seul le contenu (`data`) est chiffré : le serveur voit le type de ligne, son identifiant, sa date
 * et si elle est supprimée, ce dont il a besoin pour départager les versions. La phrase et la clé
 * ne quittent jamais l'appareil.
 */

/** Ligne spéciale qui garde le sel et le vérificateur de la phrase secrète. */
export const KEY_KIND = '_crypto'
export const KEY_ID = 'key'
const ITERATIONS = 600_000
const CHECK = 'sunrise-ok'

export interface Box { v: 1; iv: string; c: string }
export interface KeyInfo { v: 1; salt: string; check: Box; updatedAt: number }

const enc = new TextEncoder()
const dec = new TextDecoder()

export const toB64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export const fromB64 = (b64: string) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** La clé n'est pas exportable : même rangée sur l'appareil, elle ne peut pas être recopiée. */
export async function deriveKey(passphrase: string, salt: Uint8Array, iterations = ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<Box> {
  const iv = random(12)
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(JSON.stringify(value))))
  return { v: 1, iv: toB64(iv), c: toB64(c) }
}

export async function decryptJson<T = unknown>(key: CryptoKey, box: Box): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) as BufferSource }, key, fromB64(box.c) as BufferSource)
  return JSON.parse(dec.decode(plain)) as T
}

export const isBox = (x: unknown): x is Box =>
  typeof x === 'object' && x !== null && (x as Box).v === 1 && typeof (x as Box).iv === 'string' && typeof (x as Box).c === 'string'

/** Nouvelle phrase : nouveau sel, nouvelle clé et nouveau vérificateur. */
export async function newKeyInfo(passphrase: string, iterations = ITERATIONS): Promise<{ key: CryptoKey; info: KeyInfo }> {
  const salt = random(16)
  const key = await deriveKey(passphrase, salt, iterations)
  return { key, info: { v: 1, salt: toB64(salt), check: await encryptJson(key, CHECK), updatedAt: Date.now() } }
}

/** Retrouve la clé à partir de la phrase ; null si la phrase ne correspond pas. */
export async function unlock(passphrase: string, info: KeyInfo, iterations = ITERATIONS): Promise<CryptoKey | null> {
  const key = await deriveKey(passphrase, fromB64(info.salt), iterations)
  try {
    return (await decryptJson(key, info.check)) === CHECK ? key : null
  } catch {
    return null
  }
}

/** Empreinte courte du vérificateur : change dès que la phrase change sur un autre appareil. */
export const keyStamp = (info: KeyInfo) => info.check.c

/**
 * Enveloppe un serveur : tout part chiffré, tout revient déchiffré.
 * Une ligne illisible avec la clé actuelle (restée d'une ancienne phrase) est ignorée : la version
 * de l'appareil, renvoyée avec la nouvelle clé, la remplace.
 */
export function encryptedRemote(inner: Remote, key: CryptoKey): Remote {
  return {
    async push(rows) {
      await inner.push(await Promise.all(rows.map(async (r) => ({ ...r, data: (await encryptJson(key, r.data)) as unknown as Record<string, unknown> }))))
    },
    async pull(rev, limit) {
      const rows = await inner.pull(rev, limit)
      const out: RemoteRow[] = []
      for (const r of rows) {
        // Une ligne écartée reste dans la liste sous un type que le moteur ignore :
        // le nombre de lignes et la dernière version servent à paginer.
        const skip = { ...r, kind: KEY_KIND }
        if (r.kind === KEY_KIND || !isBox(r.data)) {
          out.push(skip) // ligne de la clé, ou contenu en clair : jamais accepté
          continue
        }
        try {
          out.push({ ...r, data: await decryptJson<Record<string, unknown>>(key, r.data) })
        } catch {
          out.push(skip) // illisible avec la clé actuelle
        }
      }
      return out
    },
  }
}
