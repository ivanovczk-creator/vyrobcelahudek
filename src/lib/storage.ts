/**
 * Úložiště pro administraci (blokované termíny, přepsané fotky produktů).
 *
 * - Na Netlify se používá @netlify/blobs – změny jsou vidět okamžitě, bez rebuildu.
 * - Lokálně (`npm run dev`, kde Blobs nejsou dostupné) se data ukládají do složky `.tmp/blobs/`.
 *   Složka je v .gitignore.
 */
import { getStore } from '@netlify/blobs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { orderConfig } from '../config/site';
import { parseSpecialDays, type SpecialDay } from './special-days';

export type StoreName = 'shop-config' | 'product-images';

const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,100}$/i;

/** Na Netlify (build i runtime funkce) je proměnná NETLIFY; `netlify dev` nastavuje NETLIFY_DEV. */
const useBlobs = () =>
  typeof process !== 'undefined' &&
  Boolean(process.env.NETLIFY || process.env.NETLIFY_DEV || process.env.NETLIFY_BLOBS_CONTEXT);

const blobStore = (name: StoreName) => getStore({ name, consistency: 'strong' });

const localDir = (name: StoreName) => path.join(process.cwd(), '.tmp', 'blobs', name);

function assertKey(key: string) {
  if (!KEY_RE.test(key)) throw new Error(`Neplatný klíč úložiště: ${key}`);
}

async function readLocal(name: StoreName, key: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(localDir(name), key));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

async function writeLocal(name: StoreName, key: string, data: Uint8Array | string) {
  await mkdir(localDir(name), { recursive: true });
  await writeFile(path.join(localDir(name), key), data);
}

/**
 * Na Netlify vždy Blobs (chyba se nikdy nemaskuje). Mimo Netlify (npm run dev) se Blobs zkusí,
 * a když nejsou dostupné, použije se lokální složka `.tmp/blobs/`.
 */
async function run<T>(blobs: () => Promise<T>, local: () => Promise<T>): Promise<T> {
  if (!useBlobs()) return local();
  try {
    return await blobs();
  } catch (err) {
    if (process.env.NETLIFY) throw err;
    console.warn('[storage] Netlify Blobs nejsou dostupné, používám lokální složku .tmp/blobs:', (err as Error).message);
    return local();
  }
}

export async function getJSON<T>(name: StoreName, key: string): Promise<T | null> {
  assertKey(key);
  return run(
    async () => ((await blobStore(name).get(key, { type: 'json' })) as T | null) ?? null,
    async () => {
      const buf = await readLocal(name, key);
      return buf ? (JSON.parse(buf.toString('utf8')) as T) : null;
    },
  );
}

export async function setJSON(name: StoreName, key: string, value: unknown): Promise<void> {
  assertKey(key);
  await run(
    () => blobStore(name).setJSON(key, value).then(() => undefined),
    () => writeLocal(name, key, JSON.stringify(value)),
  );
}

export async function getBinary(name: StoreName, key: string): Promise<Uint8Array | null> {
  assertKey(key);
  return run(
    async () => {
      const data = await blobStore(name).get(key, { type: 'arrayBuffer' });
      return data ? new Uint8Array(data) : null;
    },
    async () => {
      const buf = await readLocal(name, key);
      return buf ? new Uint8Array(buf) : null;
    },
  );
}

export async function setBinary(name: StoreName, key: string, data: Uint8Array): Promise<void> {
  assertKey(key);
  await run(
    async () => {
      // Kopie do čistého ArrayBufferu (Blobs nechce sdílený pool bufferu).
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      await blobStore(name).set(key, copy.buffer);
    },
    () => writeLocal(name, key, data),
  );
}

export async function remove(name: StoreName, key: string): Promise<void> {
  assertKey(key);
  await run(
    () => blobStore(name).delete(key),
    () => rm(path.join(localDir(name), key), { force: true }),
  );
}

export async function listKeys(name: StoreName): Promise<string[]> {
  return run(
    async () => (await blobStore(name).list()).blobs.map((b) => b.key),
    async () => {
      try {
        return await readdir(localDir(name));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw err;
      }
    },
  );
}

// ── Blokované termíny ──

const BLOCKED_KEY = 'blocked-dates';

export async function getBlockedDates(): Promise<string[]> {
  const stored = await getJSON<unknown>('shop-config', BLOCKED_KEY);
  return Array.isArray(stored) ? stored.filter((d): d is string => typeof d === 'string') : [];
}

export async function setBlockedDates(dates: string[]): Promise<void> {
  await setJSON('shop-config', BLOCKED_KEY, dates);
}

// ── Zvláštní dny provozu (svátky, dovolená, zkrácené vyzvednutí) – viz special-days.ts ──

const SPECIAL_KEY = 'special-days';
/** Starší verze ukládala jen zkrácené vyzvednutí jednoho dne; převede se při čtení. */
const LEGACY_SPECIAL_KEY = 'pickup-exceptions';

/** Dny nastavené v administraci. */
export async function getStoredSpecialDays(): Promise<SpecialDay[]> {
  const stored = await getJSON<unknown>('shop-config', SPECIAL_KEY);
  return parseSpecialDays(stored ?? (await getJSON<unknown>('shop-config', LEGACY_SPECIAL_KEY)));
}

export async function setSpecialDays(list: SpecialDay[]): Promise<void> {
  await setJSON('shop-config', SPECIAL_KEY, list);
}

/** Všechna platná pravidla: pevná z konfigurace + z administrace (platí společně: zavřeno má přednost, okna se protínají). */
export async function getSpecialDays(): Promise<SpecialDay[]> {
  return [...parseSpecialDays(orderConfig.specialDays), ...(await getStoredSpecialDays())];
}
