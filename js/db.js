// データ保存(ブラウザ内のデータベース IndexedDB)
import { SEED_INGREDIENTS } from './seed.js';
import { uid } from './util.js';
import { normalize, hasKanji } from './search.js';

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

/** 全データを取り出す(書き出し用) */
export async function exportAll() {
  const [recipes, ingredients, settings] = await Promise.all([getAll('recipes'), getAll('ingredients'), getAll('settings')]);
  return { recipes, ingredients, settings };
}

/** 全データを入れ替える(読み込み用)。途中で失敗したら何も変わらない */
export async function replaceAll({ recipes, ingredients, settings }) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['recipes', 'ingredients', 'settings'], 'readwrite');
    const rs = tx.objectStore('recipes');
    const is = tx.objectStore('ingredients');
    const ss = tx.objectStore('settings');
    rs.clear();
    is.clear();
    ss.clear();
    recipes.forEach((r) => rs.put(r));
    ingredients.forEach((i) => is.put(i));
    settings.forEach((s) => ss.put(s));
    ss.put({ key: 'seeded', value: true }); // 初期材料を入れ直さないように
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('読み込みを中止しました'));
  });
}

export const DEFAULT_SETTINGS = { maxMissing: 2, serverUrl: '', serverKey: '', shoppingList: [] };

export async function getSetting(key) {
  const row = await get('settings', key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
export const setSetting = (key, value) => put('settings', { key, value });

/** 初回起動時に、よく使う材料と常備品を登録する */
export async function init() {
  await open();
  if (await get('settings', 'seeded')) {
    await addMissingReadings();
    return;
  }
  for (const s of SEED_INGREDIENTS) {
    await put('ingredients', {
      id: uid(),
      name: s.name,
      kana: s.kana || normalize(s.name),
      aliases: s.aliases || [],
      group: s.group,
      isStaple: !!s.isStaple,
      inStock: !!s.isStaple, // 常備品は最初から「ある」
    });
  }
  await setSetting('seeded', true);
}

/** 「読み」ができる前に登録した材料に、読みを付ける(初期材料は用意した読み、かなだけの名前は名前から) */
async function addMissingReadings() {
  const seedKana = new Map(SEED_INGREDIENTS.map((s) => [s.name, s.kana || normalize(s.name)]));
  for (const ing of await getAll('ingredients')) {
    if (ing.kana) continue;
    const kana = seedKana.get(ing.name) || (hasKanji(ing.name) ? '' : normalize(ing.name));
    if (kana) await put('ingredients', { ...ing, kana });
  }
}
