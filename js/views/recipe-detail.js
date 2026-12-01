// レシピ詳細画面
import { get, getAll, put, remove } from '../db.js';
import { esc, stars, toast } from '../util.js';
import { openViewer } from '../photo.js';
import { missingRequired } from '../judge.js';
import { loadList, saveList, addItems } from '../shopping.js';

/** 今日の日付(YYYY-MM-DD、スマホの時刻で) */
function today(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
const shortDate = (ymd) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

export async function recipeDetailView({ main, setTitle }, id) {
  const [recipe, ingredients] = await Promise.all([get('recipes', id), getAll('ingredients')]);
  if (!recipe) {
    setTitle('レシピ');
    main.innerHTML = '<p class="muted">レシピが見つかりません。</p><a class="btn" href="#/recipes">一覧へ戻る</a>';
    return;
  }
  setTitle(recipe.name);
  const map = new Map(ingredients.map((i) => [i.id, i]));
  const missing = missingRequired(recipe, map).filter((m) => map.has(m.id));
  const cooked = recipe.cookedDates || [];
  // 「作った」で「ない」にできる材料 = このレシピの材料のうち、今「ある」もの
  const usable = (recipe.ingredients || []).map((it) => map.get(it.ingredientId)).filter((ing) => ing && ing.inStock);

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
        ${recipe.servings ? `<span>${esc(recipe.servings)}人分</span>` : ''}
        <span class="muted">${cooked.length ? `作った回数 ${cooked.length}回(最後 ${shortDate(cooked[cooked.length - 1])})` : 'まだ作っていない'}</span></div>
      ${recipe.photos && recipe.photos.length ? `<div class="photo-strip">${recipe.photos.map((src, i) =>
        `<img src="${esc(src)}" alt="写真 ${i + 1}" data-i="${i}">`).join('')}</div>` : ''}
      <h2>材料</h2>
      ${ingRows ? `<ul class="ing-lines">${ingRows}</ul>` : '<p class="muted">材料が登録されていません</p>'}
      ${missing.length ? `<button type="button" class="btn wide" id="to-list">🛒 足りない材料(${missing.map((m) => esc(m.name)).join('、')})を買い物リストへ</button>` : ''}
      ${recipe.steps && recipe.steps.length ? `<h2>手順</h2><ol class="steps">${recipe.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${recipe.memo ? `<h2>メモ</h2><p class="memo">${esc(recipe.memo)}</p>` : ''}
      ${/^https?:\/\//i.test(recipe.sourceUrl || '') ? `<a class="btn wide" href="${esc(recipe.sourceUrl)}" target="_blank" rel="noopener">元のサイトを開く ↗</a>` : ''}
      <p class="muted small">登録 ${new Date(recipe.createdAt).toLocaleDateString('ja-JP')} ・ 更新 ${new Date(recipe.updatedAt).toLocaleDateString('ja-JP')}</p>
      <div id="cooked-panel"></div>
      <div class="actions">
        <button type="button" class="btn danger" id="del">削除</button>
        <a class="btn" href="#/recipe/${encodeURIComponent(recipe.id)}/edit">編集</a>
        <button type="button" class="btn primary" id="cooked">作った</button>
      </div>
    </div>`;

  const strip = main.querySelector('.photo-strip');
  if (strip) {
    strip.addEventListener('click', (e) => {
      const img = e.target.closest('img');
      if (img) openViewer(recipe.photos, Number(img.dataset.i));
    });
  }

  const toList = main.querySelector('#to-list');
  if (toList) {
    toList.addEventListener('click', async () => {
      const { list, added } = addItems(await loadList(), missing);
      await saveList(list);
      toast(added.length ? `買い物リストに${added.length}品入れました` : 'もう買い物リストに入っています');
    });
  }

  // ---- 作った: 作った日を記録し、使い切った材料を「ない」にする ----
  const panel = main.querySelector('#cooked-panel');
  main.querySelector('#cooked').addEventListener('click', () => {
    panel.innerHTML = `
      <section class="cooked-box">
        <h2>作った</h2>
        ${usable.length ? `
          <p class="small">使い切った材料にチェックすると、冷蔵庫で「ない」になります。</p>
          <div class="check-list">${usable.map((ing) => `
            <label class="check-item"><input type="checkbox" value="${esc(ing.id)}">
              <span>${esc(ing.name)}</span>${ing.isStaple ? '<span class="badge staple">常備品</span>' : ''}</label>`).join('')}
          </div>` : '<p class="small muted">「ない」にできる材料はありません。作った日だけ記録します。</p>'}
        <div class="two-btns">
          <button type="button" class="btn" id="cooked-cancel">やめる</button>
          <button type="button" class="btn primary" id="cooked-save">記録する</button>
        </div>
      </section>`;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  panel.addEventListener('click', async (e) => {
    if (e.target.closest('#cooked-cancel')) { panel.innerHTML = ''; return; }
    if (!e.target.closest('#cooked-save')) return;
    const used = [...panel.querySelectorAll('input:checked')].map((c) => map.get(c.value));
    for (const ing of used) await put('ingredients', { ...ing, inStock: false });
    await put('recipes', { ...recipe, cookedDates: [...cooked, today()] });
    toast(used.length ? `記録しました。${used.length}品を「ない」にしました` : '記録しました');
    window.dispatchEvent(new HashChangeEvent('hashchange')); // 画面を描き直して表示を最新にする
  });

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
