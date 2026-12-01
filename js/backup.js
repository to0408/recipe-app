// データの書き出し/読み込み(バックアップ)用の形の決まりとチェック
export const BACKUP_APP = 'recipe-app';
export const BACKUP_VERSION = 1;

/** 書き出すデータの形を作る(写真も含む) */
export function buildBackup({ recipes, ingredients, settings }, now = new Date()) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    recipes,
    ingredients,
    settings: settings.filter((s) => s.key !== 'seeded'), // 内部の印は書き出さない
  };
}

/** 書き出しファイルの名前(例: recipe-app-backup-20261201.json) */
export function backupFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `recipe-app-backup-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}.json`;
}

/**
 * 読み込んだファイルの中身を確かめる。
 * 問題なければ { ok: true, data }、だめなら { ok: false, error: '理由' } を返す。
 */
export function validateBackup(obj) {
  const fail = (error) => ({ ok: false, error });
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('このアプリの書き出しファイルではありません。');
  if (obj.app !== BACKUP_APP) return fail('このアプリの書き出しファイルではありません。');
  if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION) {
    return fail('新しい版のアプリで書き出したファイルです。アプリを更新してから読み込んでください。');
  }
  if (!Array.isArray(obj.recipes) || !Array.isArray(obj.ingredients)) return fail('ファイルの中身が壊れています(レシピか材料がありません)。');

  const ingIds = new Set();
  for (const ing of obj.ingredients) {
    if (!ing || typeof ing.id !== 'string' || typeof ing.name !== 'string' || !ing.name) {
      return fail('ファイルの中身が壊れています(材料の形が正しくありません)。');
    }
    ingIds.add(ing.id);
  }
  for (const r of obj.recipes) {
    if (!r || typeof r.id !== 'string' || typeof r.name !== 'string' || !Array.isArray(r.ingredients)) {
      return fail('ファイルの中身が壊れています(レシピの形が正しくありません)。');
    }
    const lost = r.ingredients.find((it) => !ingIds.has(it.ingredientId));
    if (lost) return fail(`ファイルの中身が壊れています(レシピ「${r.name}」の材料が材料マスタにありません)。`);
  }
  const settings = Array.isArray(obj.settings) ? obj.settings.filter((s) => s && typeof s.key === 'string' && s.key !== 'seeded') : [];
  return { ok: true, data: { recipes: obj.recipes, ingredients: obj.ingredients, settings } };
}
