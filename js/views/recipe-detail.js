// レシピ詳細画面
import { get, getAll, remove } from '../db.js';
import { esc, stars, toast } from '../util.js';
import { openViewer } from '../photo.js';

export async function recipeDetailView({ main, setTitle }, id) {
  const [recipe, ingredients] = await Promise.all([get('recipes', id), getAll('ingredients')]);
  if (!recipe) {
    setTitle('レシピ');
    main.innerHTML = '<p class="muted">レシピが見つかりません。</p><a class="btn" href="#/recipes">一覧へ戻る</a>';
    return;
  }
  setTitle(recipe.name);
  const map = new Map(ingredients.map((i) => [i.id, i]));

  const ingRows = (recipe.ingredients || []).map((item) => {
    const ing = map.get(item.ingredientId);
    const have = ing && ing.inStock;
    return `
      <li class="ing-line">
        <span class="have ${have ? 'yes' : 'no'}">${have ? 'ある' : 'ない'}</span>
        <span class="name">${esc(ing ? ing.name : '(不明な材料)')}</span>
        <span class="amount">${esc(item.amountText || '')}</span>
        <span class="req ${item.required ? 'must' : 'opt'}">${item.required ? '必須' : '任意'}</span>
      </li>`;
  }).join('');

  main.innerHTML = `
    <div class="detail">
      <div class="card-meta"><span class="badge">${esc(recipe.category)}</span>${stars(recipe.rating)}
        ${recipe.servings ? `<span>${esc(recipe.servings)}人分</span>` : ''}</div>
      ${recipe.photos && recipe.photos.length ? `<div class="photo-strip">${recipe.photos.map((src, i) =>
        `<img src="${esc(src)}" alt="写真 ${i + 1}" data-i="${i}">`).join('')}</div>` : ''}
      <h2>材料</h2>
      ${ingRows ? `<ul class="ing-lines">${ingRows}</ul>` : '<p class="muted">材料が登録されていません</p>'}
      ${recipe.steps && recipe.steps.length ? `<h2>手順</h2><ol class="steps">${recipe.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${recipe.memo ? `<h2>メモ</h2><p class="memo">${esc(recipe.memo)}</p>` : ''}
      ${/^https?:\/\//i.test(recipe.sourceUrl || '') ? `<a class="btn wide" href="${esc(recipe.sourceUrl)}" target="_blank" rel="noopener">元のサイトを開く ↗</a>` : ''}
      <p class="muted small">登録 ${new Date(recipe.createdAt).toLocaleDateString('ja-JP')} ・ 更新 ${new Date(recipe.updatedAt).toLocaleDateString('ja-JP')}</p>
      <div class="actions">
        <button type="button" class="btn danger" id="del">削除</button>
        <a class="btn primary" href="#/recipe/${encodeURIComponent(recipe.id)}/edit">編集</a>
      </div>
    </div>`;

  const strip = main.querySelector('.photo-strip');
  if (strip) {
    strip.addEventListener('click', (e) => {
      const img = e.target.closest('img');
      if (img) openViewer(recipe.photos, Number(img.dataset.i));
    });
  }

  main.querySelector('#del').addEventListener('click', async () => {
    if (!confirm(`「${recipe.name}」を削除しますか？元に戻せません。`)) return;
    await remove('recipes', recipe.id);
    toast('削除しました');
    location.hash = '#/recipes';
  });

  // 料理中に見るので、詳細を開いている間は画面を消さない(対応しているブラウザのみ)
  let lock = null;
  let active = true;
  async function keepAwake() {
    try {
      if (active && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        lock = await navigator.wakeLock.request('screen');
      }
    } catch { /* 対応していない・許可されない場合は何もしない */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  keepAwake();
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', keepAwake);
    if (lock) lock.release().catch(() => {});
  };
}
