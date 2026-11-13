// 材料の検索(正式名・別名のどちらでも引け、ひらがな/カタカナの違いを無視する)

/** 比べやすい形にそろえる: 全角/半角をそろえ、カタカナをひらがなに、英字を小文字に */
export function normalize(text) {
  return (text || '')
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .toLowerCase()
    .replace(/\s+/g, '');
}

function namesOf(ing) {
  return [ing.name, ...(ing.aliases || [])].map(normalize);
}

/** 正式名か別名がぴったり一致する材料を返す(なければ null) */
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
    const names = namesOf(ing);
    if (names.some((n) => n.startsWith(q))) starts.push(ing);
    else if (names.some((n) => n.includes(q))) contains.push(ing);
  }
  return [...starts, ...contains].slice(0, limit);
}
