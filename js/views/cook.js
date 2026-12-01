// 作れる(ホーム)画面: 「今作れる」と「あと少し」
import { getAll, getSetting } from '../db.js';
import { judgeRecipes } from '../judge.js';
import { esc, stars, categoryChips } from '../util.js';

let selectedCategory = 'すべて'; // 画面を移っても絞り込みを覚えておく

export async function cookView({ main, setTitle }) {
  setTitle('作れる');
  const [recipes, ingredients, maxMissing] = await Promise.all([
    getAll('recipes'), getAll('ingredients'), getSetting('maxMissing'),
  ]);

  function draw() {
    const filtered = selectedCategory === 'すべて' ? recipes : recipes.filter((r) => r.category === selectedCategory);
    const { canMake, almost } = judgeRecipes(filtered, ingredients, maxMissing);
    const item = (r, extra = '') => `
      <a class="card${r.photos && r.photos.length ? ' has-photo' : ''}" href="#/recipe/${encodeURIComponent(r.id)}">
        ${r.photos && r.photos.length ? `<img class="card-photo" src="${esc(r.photos[0])}" alt="" loading="lazy">` : ''}
        <div class="card-title">${esc(r.name)}</div>
        <div class="card-meta"><span class="badge">${esc(r.category)}</span>${stars(r.rating)}</div>
        ${extra}
      </a>`;

    main.innerHTML = `
      ${categoryChips(selectedCategory)}
      ${recipes.length === 0 ? `
        <div class="empty">まだレシピがありません。<br><a href="#/recipe/new" class="btn">レシピを登録する</a></div>` : ''}
      <section>
        <h2>今作れる <span class="count">${canMake.length}</span></h2>
        ${canMake.length ? canMake.map((r) => item(r)).join('') : '<p class="muted">ありません</p>'}
      </section>
      <section>
        <h2>あと少し <span class="count">${almost.length}</span></h2>
        ${almost.length ? almost.map(({ recipe, missing }) => item(recipe,
          `<div class="missing">あと${missing.length}つ: ${missing.map((m) => esc(m.name)).join('、')}</div>`)).join('')
          : `<p class="muted">ありません(足りない材料が${maxMissing}つまでのレシピを表示します)</p>`}
      </section>`;
  }

  main.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    selectedCategory = chip.dataset.cat;
    draw();
  });
  draw();
}
