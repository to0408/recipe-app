// 材料の検索(正式名・別名のどちらでも引け、ひらがな/カタカナの違いを無視する)

/** 比べやすい形にそろえる: 全角/半角をそろえ、カタカナをひらがなに、英字を小文字に */
export function normalize(text) {
  return (text || '')
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .toLowerCase()
    .replace(/\s+/g, '');
}

/** 漢字を含むか(含むなら読みの入力が必要) */
export function hasKanji(text) {
  return /[㐀-鿿豈-﫿々〆]/.test(text || '');
}

/** 材料の読み(ひらがな)。読みが未設定でかなだけの名前なら名前から作る */
export function readingOf(ing) {
  return ing.kana || normalize(ing.name);
}

function namesOf(ing) {
  return [ing.name, ...(ing.aliases || [])].map(normalize);
}

/** 正式名か別名がぴったり一致する材料を返す(なければ null)。
 *  読みは「鮭」と「酒」のように重なることがあるので、ここでは使わない */
export function findExact(ingredients, text) {
  const q = normalize(text);
  if (!q) return null;
  return ingredients.find((ing) => namesOf(ing).includes(q)) || null;
}

/** 入力に合う材料の候補を返す(前方一致を先に、次に部分一致) */
export function searchIngredients(ingredients, text, limit = 8) {
  const q = normalize(text);
  if (!q) return [];
  const starts = [];
  const contains = [];
  for (const ing of ingredients) {
    const names = [...namesOf(ing), readingOf(ing)]; // 候補は読みでも引ける
    if (names.some((n) => n.startsWith(q))) starts.push(ing);
    else if (names.some((n) => n.includes(q))) contains.push(ing);
  }
  return [...starts, ...contains].slice(0, limit);
}
