// データ保存(ブラウザ内のデータベース IndexedDB)
import { SEED_INGREDIENTS } from './seed.js';
import { uid } from './util.js';

const DB_NAME = 'recipe-app';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('recipes', { keyPath: 'id' });
      db.createObjectStore('ingredients', { keyPath: 'id' });
      db.createObjectStore('settings', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const result = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const get = (store, id) => run(store, 'readonly', (s) => s.get(id));
export const put = (store, obj) => run(store, 'readwrite', (s) => s.put(obj));
export const remove = (store, id) => run(store, 'readwrite', (s) => s.delete(id));

export const DEFAULT_SETTINGS = { maxMissing: 2, serverUrl: '', serverKey: '' };

export async function getSetting(key) {
  const row = await get('settings', key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
export const setSetting = (key, value) => put('settings', { key, value });

/** 初回起動時に、よく使う材料と常備品を登録する */
export async function init() {
  await open();
  if (await get('settings', 'seeded')) return;
  for (const s of SEED_INGREDIENTS) {
    await put('ingredients', {
      id: uid(),
      name: s.name,
      aliases: s.aliases || [],
      group: s.group,
      isStaple: !!s.isStaple,
      inStock: !!s.isStaple, // 常備品は最初から「ある」
    });
  }
  await setSetting('seeded', true);
}
