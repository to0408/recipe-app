// 共通の小道具
import { readingOf } from './search.js';

export const CATEGORIES = ['主菜', '副菜', '汁物', '主食', 'その他'];
export const GROUPS = ['肉', '魚', '野菜', '卵・乳製品', 'その他', '調味料'];

/** HTMLに文字を入れるときの安全対策(記号を無害な形にする) */
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function stars(rating) {
  if (!rating) return '<span class="muted">評価なし</span>';
  return `<span class="stars">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</span>`;
}

/** 材料を「材料マスタの並び(グループ順 → 読みの五十音順)」に並べる */
export function sortIngredients(list) {
  return [...list].sort((a, b) =>
    GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)
    || readingOf(a).localeCompare(readingOf(b), 'ja')
    || a.name.localeCompare(b.name, 'ja'));
}

/** ちょっとしたお知らせを画面下に出す */
export function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/** カテゴリーの絞り込みボタン列 */
export function categoryChips(selected) {
  return `<div class="chips">${['すべて', ...CATEGORIES].map((c) =>
    `<button type="button" class="chip${c === selected ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
}
