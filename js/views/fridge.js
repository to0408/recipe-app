// 冷蔵庫画面: 材料のある/ないを切り替える
import { getAll, put } from '../db.js';
import { searchIngredients, hasKanji, normalize } from '../search.js';
import { esc, uid, toast, GROUPS, sortIngredients } from '../util.js';
import { buildStockPrompt, parseStockReply, matchStock } from '../import.js';

export async function fridgeView({ main, setTitle }) {
  setTitle('冷蔵庫');
  let ingredients = sortIngredients(await getAll('ingredients'));
  let query = '';
  const openGroups = new Set(); // この画面にいる間だけ、開いたグループを覚えておく

  main.innerHTML = `
    <details class="import-box" id="stock-box">
      <summary>写真から在庫を入力(Claudeで読み取り)</summary>
      <ol class="import-steps">
        <li><button type="button" class="btn small" id="copy-stock-prompt">依頼文をコピー</button></li>
        <li>Claude アプリに貼り付けて、冷蔵庫の中・買い物袋・レシートの写真と一緒に送る</li>
        <li>返事をコピーして下に貼り付け、「読み取る」</li>
      </ol>
      <textarea id="stock-reply" rows="4" placeholder="Claude の返事をここに貼り付け"></textarea>
      <button type="button" class="btn primary wide" id="read-stock">読み取る</button>
      <div id="stock-check"></div>
    </details>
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

  // ---- 写真から在庫を入力 ----
  const box = main.querySelector('#stock-box');
  const checkEl = main.querySelector('#stock-check');
  let pending = null; // 読み取った結果 { found, fresh }

  main.querySelector('#copy-stock-prompt').addEventListener('click', async () => {
    const text = buildStockPrompt(ingredients);
    try {
      await navigator.clipboard.writeText(text);
      toast('依頼文をコピーしました');
    } catch {
      const ta = main.querySelector('#stock-reply');
      ta.value = text;
      ta.select();
      toast('コピーできませんでした。表示した文を手でコピーしてください');
    }
  });

  main.querySelector('#read-stock').addEventListener('click', () => {
    const res = parseStockReply(main.querySelector('#stock-reply').value);
    if (!res.ok) { alert(res.error); return; }
    pending = matchStock(res.items, ingredients);
    const { found, fresh } = pending;
    checkEl.innerHTML = `
      <p class="small"><b>「ある」にする材料を確認してください</b>(チェックを外したものは変えません)</p>
      <div class="check-list">
        ${found.map((ing, i) => `
          <label class="check-item"><input type="checkbox" data-found="${i}" checked>
            <span>${esc(ing.name)}</span>${ing.inStock ? '<span class="muted small">もうある</span>' : ''}</label>`).join('')}
        ${fresh.length ? `<p class="small muted">材料マスタにないもの(チェックすると新しい材料として追加して「ある」にします)</p>` : ''}
        ${fresh.map((it, i) => `
          <div class="check-item fresh">
            <label><input type="checkbox" data-fresh="${i}" checked> <span>${esc(it.name)}</span></label>
            ${hasKanji(it.name) ? `<input class="fresh-kana" data-i="${i}" placeholder="読み(ひらがな)" value="${esc(it.kana)}">` : ''}
            <select class="fresh-group" data-i="${i}">${GROUPS.map((g) => `<option${g === it.group ? ' selected' : ''}>${g}</option>`).join('')}</select>
          </div>`).join('')}
      </div>
      <div class="two-btns">
        <button type="button" class="btn" id="stock-cancel">やめる</button>
        <button type="button" class="btn primary" id="stock-apply">冷蔵庫に入れる</button>
      </div>`;
    checkEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  checkEl.addEventListener('click', async (e) => {
    if (e.target.closest('#stock-cancel')) { checkEl.innerHTML = ''; pending = null; return; }
    if (!e.target.closest('#stock-apply') || !pending) return;
    const { found, fresh } = pending;
    const toAdd = [];
    for (const [i, it] of fresh.entries()) {
      if (!checkEl.querySelector(`[data-fresh="${i}"]`).checked) continue;
      const kanaInput = checkEl.querySelector(`.fresh-kana[data-i="${i}"]`);
      const kana = kanaInput ? normalize(kanaInput.value) : normalize(it.name);
      if (!kana || hasKanji(kana)) {
        alert(`「${it.name}」の読みをひらがなで入れてください。`);
        if (kanaInput) kanaInput.focus();
        return;
      }
      toAdd.push({
        id: uid(), name: it.name, kana, aliases: [],
        group: checkEl.querySelector(`.fresh-group[data-i="${i}"]`).value, isStaple: false, inStock: true,
      });
    }
    let changed = 0;
    for (const [i, ing] of found.entries()) {
      if (!checkEl.querySelector(`[data-found="${i}"]`).checked || ing.inStock) continue;
      ing.inStock = true;
      await put('ingredients', ing);
      changed += 1;
    }
    for (const ing of toAdd) await put('ingredients', ing);
    ingredients = sortIngredients([...ingredients, ...toAdd]);
    pending = null;
    checkEl.innerHTML = '';
    main.querySelector('#stock-reply').value = '';
    box.open = false;
    toast(`${changed + toAdd.length}品を「ある」にしました${toAdd.length ? `(新しい材料${toAdd.length}品)` : ''}`);
    draw();
  });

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
