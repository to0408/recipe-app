// 画面の切り替え(URLの # 以降で、どの画面を出すか決める)
import { init } from './db.js';
import { cookView } from './views/cook.js';
import { fridgeView } from './views/fridge.js';
import { recipesView } from './views/recipes.js';
import { recipeDetailView } from './views/recipe-detail.js';
import { recipeFormView } from './views/recipe-form.js';
import { settingsView } from './views/settings.js';
import { ingredientFormView } from './views/ingredient-form.js';
import { shoppingView } from './views/shopping.js';

// [URLの形, 画面, 下のタブのどれを光らせるか]
const routes = [
  [/^#\/cook$/, cookView, 'cook'],
  [/^#\/fridge$/, fridgeView, 'fridge'],
  [/^#\/recipes$/, recipesView, 'recipes'],
  [/^#\/recipe\/new$/, recipeFormView, 'recipes'],
  [/^#\/recipe\/([^/]+)\/edit$/, recipeFormView, 'recipes'],
  [/^#\/recipe\/([^/]+)$/, recipeDetailView, 'recipes'],
  [/^#\/shopping$/, shoppingView, 'shopping'],
  [/^#\/settings$/, settingsView, 'settings'],
  [/^#\/ingredient\/new$/, ingredientFormView, 'settings'],
  [/^#\/ingredient\/([^/]+)$/, ingredientFormView, 'settings'],
];

let main = document.getElementById('main');
const title = document.getElementById('title');
let cleanup = null;

async function render() {
  if (!location.hash || location.hash === '#/') {
    location.replace('#/cook'); // 起動時は「作れる」
    return;
  }
  const route = routes.find(([re]) => re.test(location.hash)) || routes[0];
  const [re, view, tab] = route;
  const params = (location.hash.match(re) || []).slice(1).map(decodeURIComponent);

  if (cleanup) { cleanup(); cleanup = null; }
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  // 前の画面の操作(クリックなど)が残らないよう、中身の入れ物ごと新しくする
  const fresh = main.cloneNode(false);
  main.replaceWith(fresh);
  main = fresh;
  window.scrollTo(0, 0);
  const ctx = { main, setTitle: (t) => { title.textContent = t; document.title = `${t} | 献立アプリ`; } };
  try {
    cleanup = (await view(ctx, ...params)) || null;
  } catch (e) {
    console.error(e);
    main.innerHTML = `<p class="error">エラーが起きました: ${String(e.message || e)}</p>`;
  }
}

window.addEventListener('hashchange', render);
init().then(render);

// オフラインでも開けるようにする(http(s) で開いたときだけ動く)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service Worker の登録に失敗', e));
}

// 写真や書き出しデータが勝手に消されないよう、ブラウザに「保存を続けて」と頼んでおく
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then((done) => { if (!done) navigator.storage.persist(); }).catch(() => {});
}
