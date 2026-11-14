// 冷蔵庫画面: 材料のある/ないを切り替える
import { getAll, put } from '../db.js';
import { searchIngredients } from '../search.js';
import { esc, GROUPS, sortIngredients } from '../util.js';

export async function fridgeView({ main, setTitle }) {
  setTitle('冷蔵庫');
  const ingredients = sortIngredients(await getAll('ingredients'));
  let query = '';
  const openGroups = new Set(); // この画面にいる間だけ、開いたグループを覚えておく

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
      if (!items.length) continue;
      const have = items.filter((i) => i.inStock).length;
      // 開いた画面では全部閉じている。検索中は該当するグループを開く
      const open = query || openGroups.has(g);
      html += `
        <details class="group" data-group="${esc(g)}"${open ? ' open' : ''}>
          <summary><span class="group-name">${esc(g)}</span>
            <span class="muted small">${have ? `${have}品ある` : ''}</span></summary>
          <div class="stock-list">${items.map(row).join('')}</div>
        </details>`;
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
  // グループを開いた/閉じたことを覚える(検索中の自動オープンは覚えない)
  list.addEventListener('toggle', (e) => {
    const g = e.target.dataset && e.target.dataset.group;
    if (!g || query) return;
    if (e.target.open) openGroups.add(g); else openGroups.delete(g);
  }, true);
  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('.stock-row');
    if (!btn) return;
    const ing = ingredients.find((i) => i.id === btn.dataset.id);
    ing.inStock = !ing.inStock;
    await put('ingredients', ing);
    draw(); // 「○品ある」「○品切れ」の数も更新する
  });
  draw();
}
