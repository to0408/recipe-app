// 買い物リスト(設定の「shoppingList」に保存する)
// 1件の形: { id, ingredientId(材料マスタにないものは null), name, checked(買った), addedAt }
import { getSetting, setSetting } from './db.js';
import { uid } from './util.js';
import { findExact } from './search.js';

export const loadList = async () => (await getSetting('shoppingList')) || [];
export const saveList = (list) => setSetting('shoppingList', list);

/**
 * 材料をリストに足す。まだ買っていない同じ材料がすでにあれば足さない。
 * @param {object[]} list 今のリスト
 * @param {{id?: string, name: string}[]} items 足したい材料(材料マスタの材料、または名前だけ)
 * @returns {{list: object[], added: object[]}}
 */
export function addItems(list, items, now = new Date()) {
  const next = [...list];
  const added = [];
  for (const it of items) {
    const name = (it.name || '').trim();
    if (!name) continue;
    const dup = next.find((x) => !x.checked && (it.id ? x.ingredientId === it.id : x.name === name));
    if (dup) continue;
    const item = { id: uid(), ingredientId: it.id || null, name, checked: false, addedAt: now.toISOString() };
    next.push(item);
    added.push(item);
  }
  return { list: next, added };
}

/** 入力した名前を、材料マスタにあれば材料として、なければ名前だけで足す */
export function addByName(list, text, ingredients) {
  const hit = findExact(ingredients, text);
  return addItems(list, [hit ? { id: hit.id, name: hit.name } : { name: text }]);
}

/** まだ買っていないものを、コピー・共有用の文章にする */
export function listToText(list) {
  return list.filter((x) => !x.checked).map((x) => `・${x.name}`).join('\n');
}
