// 設定画面: maxMissing と 材料マスタの編集
import { getAll, getSetting, setSetting } from '../db.js';
import { searchIngredients } from '../search.js';
import { esc, GROUPS, sortIngredients, toast } from '../util.js';

export async function settingsView({ main, setTitle }) {
  setTitle('設定');
  const [maxMissing, ingredients] = await Promise.all([getSetting('maxMissing'), getAll('ingredients')]);
  const sorted = sortIngredients(ingredients);

  main.innerHTML = `
    <section class="form">
      <h2>「あと少し」に出す範囲</h2>
      <label>足りない材料が
        <select id="max">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}"${n === maxMissing ? ' selected' : ''}>${n}</option>`).join('')}</select>
        つまでのレシピを表示</label>
    </section>
    <section>
      <h2>材料マスタ <span class="count">${ingredients.length}</span></h2>
      <div class="toolbar">
        <input type="search" id="q" placeholder="材料を検索" autocomplete="off">
        <a class="btn" href="#/ingredient/new">＋材料</a>
      </div>
      <div id="list"></div>
    </section>
    <p class="muted small">データの書き出し/読み込みと中継サーバーの設定は、次の段階で追加します。</p>`;

  main.querySelector('#max').addEventListener('change', async (e) => {
    await setSetting('maxMissing', Number(e.target.value));
    toast('保存しました');
  });

  const list = main.querySelector('#list');
  function draw(query) {
    const shown = query ? new Set(searchIngredients(sorted, query, Infinity)) : null;
    let html = '';
    for (const g of GROUPS) {
      const items = sorted.filter((i) => i.group === g && (!shown || shown.has(i)));
      if (!items.length) continue;
      html += `<h3>${esc(g)}</h3><div class="master-list">${items.map((i) => `
        <a class="master-row" href="#/ingredient/${encodeURIComponent(i.id)}">
          <span class="name">${esc(i.name)}</span>
          ${i.aliases && i.aliases.length ? `<span class="muted small">${esc(i.aliases.join('・'))}</span>` : ''}
          ${i.isStaple ? '<span class="badge staple">常備品</span>' : ''}
        </a>`).join('')}</div>`;
    }
    list.innerHTML = html || '<p class="muted">見つかりません</p>';
  }
  main.querySelector('#q').addEventListener('input', (e) => draw(e.target.value));
  draw('');
}
