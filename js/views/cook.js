// 作れる(ホーム)画面: 「今作れる」と「あと少し」、食材から探す
import { getAll, getSetting } from '../db.js';
import { judgeRecipes, recipesUsing } from '../judge.js';
import { searchIngredients } from '../search.js';
import { esc, stars, categoryChips, toast } from '../util.js';
import { loadList, saveList, addItems } from '../shopping.js';

let selectedCategory = 'すべて'; // 画面を移っても絞り込みを覚えておく
let pickedIds = []; // 「食材から探す」で選んだ材料(画面を移っても覚えておく)

export async function cookView({ main, setTitle }) {
  setTitle('作れる');
  const [recipes, ingredients, maxMissing] = await Promise.all([
    getAll('recipes'), getAll('ingredients'), getSetting('maxMissing'),
  ]);
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  pickedIds = pickedIds.filter((id) => byId.has(id)); // 削除された材料は外す

  // 検索欄は1回だけ作り、入力中に消えないよう結果だけを描き直す
  main.innerHTML = `
    <div class="ing-search">
      <input type="search" id="ing-q" placeholder="食材から探す(例: 鶏もも肉)" autocomplete="off" enterkeyhint="search">
      <div class="suggest" id="ing-sug"></div>
      <div class="picked" id="picked"></div>
    </div>
    <div id="results"></div>`;
  const q = main.querySelector('#ing-q');
  const sug = main.querySelector('#ing-sug');
  const pickedEl = main.querySelector('#picked');
  const results = main.querySelector('#results');

  const card = (r, extra = '') => `
    <a class="card${r.photos && r.photos.length ? ' has-photo' : ''}" href="#/recipe/${encodeURIComponent(r.id)}">
      ${r.photos && r.photos.length ? `<img class="card-photo" src="${esc(r.photos[0])}" alt="" loading="lazy">` : ''}
      <div class="card-title">${esc(r.name)}</div>
      <div class="card-meta"><span class="badge">${esc(r.category)}</span>${stars(r.rating)}</div>
      ${extra}
    </a>`;

  // 足りない材料があるカードには、買い物リストへ送るボタンを付ける
  const withListBtn = (html, missing) => {
    const known = missing.filter((m) => byId.has(m.id));
    if (!known.length) return html;
    return `<div class="card-wrap">${html}
      <button type="button" class="to-list-mini" data-ids="${esc(known.map((m) => m.id).join(','))}">🛒 足りない材料を買い物リストへ</button></div>`;
  };

  function drawSuggest() {
    const hits = searchIngredients(ingredients.filter((i) => !pickedIds.includes(i.id)), q.value);
    sug.innerHTML = hits.map((ing) => `
      <button type="button" class="pick" data-id="${esc(ing.id)}">${esc(ing.name)}
        <span class="muted small">${ing.inStock ? 'ある' : 'ない'}</span></button>`).join('');
  }

  function drawPicked() {
    pickedEl.innerHTML = pickedIds.length ? `
      ${pickedIds.map((id) => `<button type="button" class="picked-chip" data-id="${esc(id)}" aria-label="${esc(byId.get(id).name)}を外す">
        ${esc(byId.get(id).name)} <span aria-hidden="true">×</span></button>`).join('')}
      <button type="button" class="link-btn" id="clear-picked">クリア</button>` : '';
  }

  function drawResults() {
    const filtered = selectedCategory === 'すべて' ? recipes : recipes.filter((r) => r.category === selectedCategory);
    let body;
    if (pickedIds.length) {
      // 食材から探す: 選んだ材料をすべて使うレシピを、作れるかどうかに関係なく全部出す
      const names = pickedIds.map((id) => `「${esc(byId.get(id).name)}」`).join('');
      const hits = recipesUsing(filtered, ingredients, pickedIds);
      body = `
        <section>
          <h2>${names}を使うレシピ <span class="count">${hits.length}</span></h2>
          ${hits.length ? hits.map(({ recipe, missing, optionalOnly }) => withListBtn(card(recipe, `
            <div class="${missing.length ? 'missing' : 'ready'}">${missing.length
              ? `${missing.length <= maxMissing ? 'あと' : '足りない: '}${missing.length}つ(${missing.map((m) => esc(m.name)).join('、')})`
              : '今作れる'}</div>
            ${optionalOnly.length ? `<div class="muted small">${optionalOnly.map((id) => esc(byId.get(id).name)).join('、')}は任意の材料</div>` : ''}`), missing)).join('')
            : `<p class="muted">${selectedCategory === 'すべて' ? '' : `「${esc(selectedCategory)}」の中に、`}この材料を使うレシピはありません</p>`}
        </section>`;
    } else {
      const { canMake, almost } = judgeRecipes(filtered, ingredients, maxMissing);
      body = `
        ${recipes.length === 0 ? `
          <div class="empty">まだレシピがありません。<br><a href="#/recipe/new" class="btn">レシピを登録する</a></div>` : ''}
        <section>
          <h2>今作れる <span class="count">${canMake.length}</span></h2>
          ${canMake.length ? canMake.map((r) => card(r)).join('') : '<p class="muted">ありません</p>'}
        </section>
        <section>
          <h2>あと少し <span class="count">${almost.length}</span></h2>
          ${almost.length ? almost.map(({ recipe, missing }) => withListBtn(card(recipe,
            `<div class="missing">あと${missing.length}つ: ${missing.map((m) => esc(m.name)).join('、')}</div>`), missing)).join('')
            : `<p class="muted">ありません(足りない材料が${maxMissing}つまでのレシピを表示します)</p>`}
        </section>`;
    }
    results.innerHTML = `${categoryChips(selectedCategory)}${body}`;
  }

  function pick(id) {
    if (!pickedIds.includes(id)) pickedIds.push(id);
    q.value = '';
    drawSuggest();
    drawPicked();
    drawResults();
  }

  q.addEventListener('input', drawSuggest);
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const first = sug.querySelector('.pick');
    if (first) pick(first.dataset.id);
  });
  sug.addEventListener('click', (e) => {
    const b = e.target.closest('.pick');
    if (b) pick(b.dataset.id);
  });
  pickedEl.addEventListener('click', (e) => {
    if (e.target.closest('#clear-picked')) pickedIds = [];
    else {
      const chip = e.target.closest('.picked-chip');
      if (!chip) return;
      pickedIds = pickedIds.filter((id) => id !== chip.dataset.id);
    }
    drawSuggest();
    drawPicked();
    drawResults();
  });
  results.addEventListener('click', async (e) => {
    const toList = e.target.closest('.to-list-mini');
    if (toList) {
      const items = toList.dataset.ids.split(',').map((id) => byId.get(id)).filter(Boolean);
      const { list, added } = addItems(await loadList(), items);
      await saveList(list);
      toast(added.length ? `買い物リストに${added.length}品入れました` : 'もう買い物リストに入っています');
      return;
    }
    const chip = e.target.closest('.chip');
    if (!chip) return;
    selectedCategory = chip.dataset.cat;
    drawResults();
  });

  drawPicked();
  drawResults();
}
