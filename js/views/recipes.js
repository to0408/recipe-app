// レシピ一覧画面
import { getAll } from '../db.js';
import { normalize } from '../search.js';
import { esc, stars, categoryChips } from '../util.js';

let selectedCategory = 'すべて';

export async function recipesView({ main, setTitle }) {
  setTitle('レシピ');
  const recipes = (await getAll('recipes')).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  let query = '';

  main.innerHTML = `
    <div class="toolbar"><input type="search" id="q" placeholder="料理名で検索" autocomplete="off"></div>
    <div id="chips"></div>
    <div id="list"></div>
    <a class="fab" href="#/recipe/new" aria-label="レシピを登録">＋</a>`;

  function draw() {
    main.querySelector('#chips').innerHTML = categoryChips(selectedCategory);
    const q = normalize(query);
    const shown = recipes.filter((r) =>
      (selectedCategory === 'すべて' || r.category === selectedCategory) && (!q || normalize(r.name).includes(q)));
    main.querySelector('#list').innerHTML = shown.length ? shown.map((r) => `
      <a class="card${r.photos && r.photos.length ? ' has-photo' : ''}" href="#/recipe/${encodeURIComponent(r.id)}">
        ${r.photos && r.photos.length ? `<img class="card-photo" src="${esc(r.photos[0])}" alt="" loading="lazy">` : ''}
        <div class="card-title">${esc(r.name)}</div>
        <div class="card-meta"><span class="badge">${esc(r.category)}</span>${stars(r.rating)}</div>
      </a>`).join('')
      : `<p class="muted">${recipes.length ? '見つかりません' : 'まだレシピがありません。右下の＋から登録できます。'}</p>`;
  }

  main.querySelector('#q').addEventListener('input', (e) => { query = e.target.value; draw(); });
  main.querySelector('#chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    selectedCategory = chip.dataset.cat;
    draw();
  });
  draw();
}
