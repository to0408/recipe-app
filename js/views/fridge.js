// 冷蔵庫画面: 材料のある/ないを切り替える
import { getAll, put } from '../db.js';
import { searchIngredients } from '../search.js';
import { esc, GROUPS, sortIngredients } from '../util.js';

export async function fridgeView({ main, setTitle }) {
  setTitle('冷蔵庫');
  const ingredients = sortIngredients(await getAll('ingredients'));
  let query = '';

  main.innerHTML = `
    <div class="toolbar">
      <input type="search" id="q" placeholder="材料を検索" autocomplete="off">
      <a class="btn" href="#/ingredient/new">＋材料</a>
    </div>
    <div id="list"></div>`;
  const list = main.querySelector('#list');

  const row = (ing) => `
    <button type="button" class="stock-row${ing.inStock ? ' on' : ''}" data-id="${esc(ing.id)}" aria-pressed="${ing.inStock}">
      <span class="check">${ing.inStock ? '✔' : ''}</span>
      <span class="name">${esc(ing.name)}</span>
      <span class="state">${ing.inStock ? 'ある' : 'ない'}</span>
    </button>`;

  function draw() {
    const shown = query ? new Set(searchIngredients(ingredients, query, Infinity)) : null;
    const visible = ingredients.filter((i) => !shown || shown.has(i));
    const normal = visible.filter((i) => !i.isStaple);
    const staples = visible.filter((i) => i.isStaple);
    const outStaples = staples.filter((i) => !i.inStock).length;

    let html = '';
    for (const g of GROUPS) {
      const items = normal.filter((i) => i.group === g);
      if (items.length) html += `<h2>${esc(g)}</h2><div class="stock-list">${items.map(row).join('')}</div>`;
    }
    if (staples.length) {
      html += `
        <details class="staples"${query || outStaples ? ' open' : ''}>
          <summary>常備品 ${staples.length}品${outStaples ? `<span class="warn">(${outStaples}品切れ)</span>` : ''}
            <span class="muted small">切らしたときだけ「ない」にします</span></summary>
          <div class="stock-list">${staples.map(row).join('')}</div>
        </details>`;
    }
    if (!visible.length) html = '<p class="muted">見つかりません。「＋材料」から追加できます。</p>';
    list.innerHTML = html;
  }

  main.querySelector('#q').addEventListener('input', (e) => { query = e.target.value; draw(); });
  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('.stock-row');
    if (!btn) return;
    const ing = ingredients.find((i) => i.id === btn.dataset.id);
    ing.inStock = !ing.inStock;
    await put('ingredients', ing);
    btn.outerHTML = row(ing);
    // 常備品の「品切れ」数を更新するため、常備品のときは全体を描き直す
    if (ing.isStaple) draw();
  });
  draw();
}
