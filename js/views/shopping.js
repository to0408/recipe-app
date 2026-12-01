// 買い物リスト画面
import { getAll, put } from '../db.js';
import { loadList, saveList, addByName, listToText } from '../shopping.js';
import { searchIngredients } from '../search.js';
import { esc, toast } from '../util.js';

export async function shoppingView({ main, setTitle }) {
  setTitle('買い物リスト');
  const ingredients = await getAll('ingredients');
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  let list = await loadList();

  main.innerHTML = `
    <div class="toolbar">
      <input type="search" id="add-q" placeholder="追加する(例: 牛乳)" autocomplete="off" enterkeyhint="done">
      <button type="button" class="btn" id="add-btn">追加</button>
    </div>
    <div class="suggest" id="add-sug"></div>
    <div id="items"></div>`;
  const q = main.querySelector('#add-q');
  const sug = main.querySelector('#add-sug');
  const itemsEl = main.querySelector('#items');

  async function save() { await saveList(list); draw(); }

  function draw() {
    const todo = list.filter((x) => !x.checked);
    const done = list.filter((x) => x.checked);
    const row = (x) => `
      <div class="shop-row${x.checked ? ' done' : ''}">
        <button type="button" class="shop-check" data-id="${esc(x.id)}" aria-pressed="${x.checked}">
          <span class="check">${x.checked ? '✔' : ''}</span><span class="name">${esc(x.name)}</span></button>
        <button type="button" class="shop-del" data-id="${esc(x.id)}" aria-label="${esc(x.name)}を消す">×</button>
      </div>`;
    itemsEl.innerHTML = list.length ? `
      <section>
        <h2>買うもの <span class="count">${todo.length}</span></h2>
        ${todo.length ? `<div class="shop-list">${todo.map(row).join('')}</div>` : '<p class="muted">ありません</p>'}
        ${todo.length ? '<button type="button" class="btn wide" id="share">リストを送る・コピー</button>' : ''}
      </section>
      ${done.length ? `
      <section>
        <h2>買った <span class="count">${done.length}</span></h2>
        <div class="shop-list">${done.map(row).join('')}</div>
        <button type="button" class="btn primary wide" id="stock-in">買ったものを冷蔵庫に入れる</button>
        <p class="muted small">材料マスタにある材料は冷蔵庫で「ある」になり、リストから消えます。</p>
      </section>` : ''}` : `
      <div class="empty">買い物リストは空です。<br>レシピの「足りない材料を買い物リストへ」か、上の欄から追加できます。</div>`;
  }

  function drawSuggest() {
    sug.innerHTML = searchIngredients(ingredients, q.value).map((ing) =>
      `<button type="button" class="pick" data-name="${esc(ing.name)}">${esc(ing.name)}</button>`).join('');
  }
  async function add(text) {
    if (!text.trim()) return;
    const res = addByName(list, text.trim(), ingredients);
    if (!res.added.length) toast('もうリストに入っています');
    list = res.list;
    q.value = '';
    sug.innerHTML = '';
    await save();
  }

  q.addEventListener('input', drawSuggest);
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(q.value); } });
  main.querySelector('#add-btn').addEventListener('click', () => add(q.value));
  sug.addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (b) add(b.dataset.name); });

  itemsEl.addEventListener('click', async (e) => {
    const check = e.target.closest('.shop-check');
    if (check) {
      list = list.map((x) => (x.id === check.dataset.id ? { ...x, checked: !x.checked } : x));
      await save();
      return;
    }
    const del = e.target.closest('.shop-del');
    if (del) {
      list = list.filter((x) => x.id !== del.dataset.id);
      await save();
      return;
    }
    if (e.target.closest('#share')) {
      const text = listToText(list);
      try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); toast('コピーしました'); }
      } catch (err) {
        if (err && err.name === 'AbortError') return; // 送るのをやめたとき
        try { await navigator.clipboard.writeText(text); toast('コピーしました'); } catch { alert(text); }
      }
      return;
    }
    if (e.target.closest('#stock-in')) {
      const done = list.filter((x) => x.checked);
      let n = 0;
      for (const x of done) {
        const ing = x.ingredientId && byId.get(x.ingredientId);
        if (ing && !ing.inStock) { ing.inStock = true; await put('ingredients', ing); n += 1; }
      }
      list = list.filter((x) => !x.checked);
      await save();
      toast(n ? `${n}品を冷蔵庫で「ある」にしました` : 'リストから消しました');
    }
  });

  draw();
}
