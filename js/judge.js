// 作れる判定ロジック(SPEC.md「作れる判定ルール」)
// 画面やデータベースに依存しない純粋な関数にして、tests/test.html で確かめられるようにする。

/**
 * 1つのレシピについて、足りない「必須」材料を調べる。
 * @param {object} recipe レシピ
 * @param {Map<string, object>} ingredientMap 材料マスタ(id → 材料)
 * @returns {object[]} 足りない必須材料(材料マスタの材料。マスタにないものは名前「(不明な材料)」)
 */
export function missingRequired(recipe, ingredientMap) {
  const missing = [];
  for (const item of recipe.ingredients || []) {
    if (!item.required) continue; // 任意の材料は判定に使わない
    const ing = ingredientMap.get(item.ingredientId);
    if (!ing) {
      missing.push({ id: item.ingredientId, name: '(不明な材料)' });
    } else if (!ing.inStock) {
      missing.push(ing);
    }
  }
  return missing;
}

// 評価の高い順(評価なしは最後)→ 名前順
function compareRating(a, b) {
  const ra = a.rating || 0;
  const rb = b.rating || 0;
  if (ra !== rb) return rb - ra;
  return (a.name || '').localeCompare(b.name || '', 'ja');
}

/**
 * 全レシピを「今作れる」と「あと少し」に分ける。
 * @param {object[]} recipes 全レシピ
 * @param {object[]} ingredients 材料マスタ
 * @param {number} maxMissing 「あと何個」まで表示するか
 * @returns {{canMake: object[], almost: {recipe: object, missing: object[]}[]}}
 */
export function judgeRecipes(recipes, ingredients, maxMissing) {
  const ingredientMap = new Map(ingredients.map((i) => [i.id, i]));
  const canMake = [];
  const almost = [];
  for (const recipe of recipes) {
    const missing = missingRequired(recipe, ingredientMap);
    if (missing.length === 0) {
      canMake.push(recipe);
    } else if (missing.length <= maxMissing) {
      almost.push({ recipe, missing });
    }
    // それより多いものは表示しない
  }
  canMake.sort(compareRating);
  almost.sort((a, b) => a.missing.length - b.missing.length || compareRating(a.recipe, b.recipe));
  return { canMake, almost };
}
