// レシピ登録・編集画面
import { get, getAll, put } from '../db.js';
import { searchIngredients, findExact, normalize, hasKanji } from '../search.js';
import { esc, uid, CATEGORIES, GROUPS, toast } from '../util.js';
import { shrinkPhoto, openViewer, MAX_PHOTOS } from '../photo.js';
import { buildPrompt, parseReply, matchIngredients } from '../import.js';

export async function recipeFormView({ main, setTitle }, id) {
  const [existing, ingredients] = await Promise.all([id ? get('recipes', id) : null, getAll('ingredients')]);
  if (id && !existing) {
    setTitle('レシピ');
    main.innerHTML = '<p class="muted">レシピが見つかりません。</p>';
    return;
  }
  setTitle(existing ? 'レシピを編集' : 'レシピを登録');
  const map = new Map(ingredients.map((i) => [i.id, i]));
  const r = existing || { category: '主菜', ingredients: [], steps: [] };

  // 材料の行(画面の入力と1対1)
  const rows = (r.ingredients.length ? r.ingredients : [{ required: true }]).map((it) => ({
    ingredientId: it.ingredientId || null,
    text: it.ingredientId ? (map.get(it.ingredientId)?.name || '(不明な材料)') : '',
    amountText: it.amountText || '',
    required: it.required !== false,
    newKana: '',
    newGroup: '',
  }));

  main.innerHTML = `
    <details class="import-box"${existing ? '' : ' open'}>
      <summary>Claudeで読み取って入力する</summary>
      <ol class="import-steps">
        <li><button type="button" class="btn small" id="copy-prompt">依頼文をコピー</button></li>
        <li>Claude アプリを開き、依頼文を貼り付けて、レシピの写真(またはURL)と一緒に送る</li>
        <li>返事の右上のコピーボタンでコピーし、下に貼り付けて「取り込む」</li>
      </ol>
      <textarea id="reply" rows="4" placeholder="Claude の返事をここに貼り付け"></textarea>
      <button type="button" class="btn primary wide" id="do-import">取り込む</button>
      <p class="muted small">取り込んだ内容は下のフォームに入ります。確認・修正してから保存してください。</p>
    </details>

    <form id="form" class="form" novalidate>
      <label>料理名 <span class="must-mark">必須</span>
        <input name="name" required value="${esc(r.name || '')}" autocomplete="off"></label>
      <div class="two">
        <label>カテゴリー
          <select name="category">${CATEGORIES.map((c) => `<option${c === r.category ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>何人分
          <input name="servings" type="number" min="1" inputmode="numeric" value="${esc(r.servings ?? '')}"></label>
      </div>

      <fieldset>
        <legend>材料 <span class="muted small">必須の材料だけが「作れる」判定に使われます</span></legend>
        <div id="rows"></div>
        <button type="button" class="btn wide" id="add-row">＋材料を追加</button>
      </fieldset>

      <fieldset>
        <legend>写真 <span class="muted small">本のページや完成写真(${MAX_PHOTOS}枚まで)</span></legend>
        <div id="photos" class="photo-grid"></div>
        <label class="btn wide photo-add" id="photo-add">＋写真を追加
          <input type="file" id="photo-input" accept="image/*" multiple hidden></label>
      </fieldset>

      <label>手順 <span class="muted small">1行に1手順</span>
        <textarea name="steps" rows="6">${esc((r.steps || []).join('\n'))}</textarea></label>
      <label>元のサイトのURL
        <input name="sourceUrl" type="url" inputmode="url" placeholder="https://..." value="${esc(r.sourceUrl || '')}"></label>
      <label>評価
        <select name="rating">
          <option value="">なし</option>
          ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}"${n === r.rating ? ' selected' : ''}>${'★'.repeat(n)}${'☆'.repeat(5 - n)}</option>`).join('')}
        </select></label>
      <label>メモ
        <textarea name="memo" rows="3" placeholder="アレンジや家族の反応">${esc(r.memo || '')}</textarea></label>
      <p id="error" class="error" hidden></p>
      <div class="actions">
        <a class="btn" href="${existing ? `#/recipe/${encodeURIComponent(existing.id)}` : '#/recipes'}">キャンセル</a>
        <button type="submit" class="btn primary">保存</button>
      </div>
    </form>`;

  const form = main.querySelector('#form');
  const rowsEl = main.querySelector('#rows');

  // 写真(縮小済みの data URL の並び)
  const photos = [...(r.photos || [])];
  const photosEl = main.querySelector('#photos');
  const photoInput = main.querySelector('#photo-input');
  function drawPhotos() {
    photosEl.innerHTML = photos.map((src, i) => `
      <div class="photo-thumb">
        <img src="${esc(src)}" alt="写真 ${i + 1}" data-i="${i}">
        <button type="button" class="photo-remove" data-i="${i}" aria-label="この写真を削除">×</button>
      </div>`).join('');
    main.querySelector('#photo-add').hidden = photos.length >= MAX_PHOTOS;
  }
  photosEl.addEventListener('click', (e) => {
    const rm = e.target.closest('.photo-remove');
    if (rm) {
      if (!confirm('この写真を削除しますか？')) return;
      photos.splice(Number(rm.dataset.i), 1);
      drawPhotos();
      return;
    }
    const img = e.target.closest('img');
    if (img) openViewer(photos, Number(img.dataset.i));
  });
  photoInput.addEventListener('change', async () => {
    const files = [...photoInput.files];
    photoInput.value = '';
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) toast(`写真は${MAX_PHOTOS}枚までです。先頭の${room}枚を追加します`);
    for (const file of files.slice(0, room)) {
      try {
        photos.push(await shrinkPhoto(file));
        drawPhotos();
      } catch (err) {
        console.error(err);
        toast('この写真は読み込めませんでした');
      }
    }
  });
  drawPhotos();

  function rowHtml(row, i) {
    return `
      <div class="ing-row" data-i="${i}">
        <div class="ing-main">
          <input class="ing-name${row.ingredientId ? ' ok' : ''}" placeholder="材料名" value="${esc(row.text)}" autocomplete="off">
          <input class="ing-amount" placeholder="分量" value="${esc(row.amountText)}" autocomplete="off">
        </div>
        <div class="ing-opts">
          <button type="button" class="req-toggle ${row.required ? 'must' : 'opt'}">${row.required ? '必須' : '任意'}</button>
          <button type="button" class="link ing-remove">この行を削除</button>
        </div>
        <div class="suggest"></div>
      </div>`;
  }
  function drawRows() {
    rowsEl.innerHTML = rows.map(rowHtml).join('');
    // 取り込んだ材料でマスタにないものは、最初から「新しい材料として追加」を出しておく
    rows.forEach((row, i) => {
      if (row.text && !row.ingredientId) showSuggest(rowsEl.children[i], row);
    });
  }

  function showSuggest(rowEl, row) {
    const box = rowEl.querySelector('.suggest');
    const text = row.text.trim();
    if (!text || row.ingredientId) { box.innerHTML = ''; return; }
    const hits = searchIngredients(ingredients, text);
    box.innerHTML = `
      ${hits.map((h) => `<button type="button" class="pick" data-id="${esc(h.id)}">${esc(h.name)}${
        h.aliases && h.aliases.length ? ` <span class="muted small">${esc(h.aliases.join('・'))}</span>` : ''}</button>`).join('')}
      <div class="new-ing">
        <span>「${esc(text)}」を新しい材料として追加:</span>
        ${hasKanji(text) ? `<input class="new-kana" placeholder="読み(ひらがな)" autocomplete="off" value="${esc(row.newKana || '')}">` : ''}
        <select class="new-group">${GROUPS.map((g) => `<option${g === row.newGroup ? ' selected' : ''}>${g}</option>`).join('')}</select>
        <button type="button" class="btn small new-add">追加</button>
      </div>`;
  }

  function choose(rowEl, row, ing) {
    row.ingredientId = ing.id;
    row.text = ing.name;
    const input = rowEl.querySelector('.ing-name');
    input.value = ing.name;
    input.classList.add('ok');
    rowEl.querySelector('.suggest').innerHTML = '';
  }

  rowsEl.addEventListener('input', (e) => {
    const rowEl = e.target.closest('.ing-row');
    const row = rows[rowEl.dataset.i];
    if (e.target.classList.contains('ing-amount')) { row.amountText = e.target.value; return; }
    if (!e.target.classList.contains('ing-name')) return;
    row.text = e.target.value;
    // 正式名か別名にぴったり合えば自動で選ぶ。合わなければ候補を出す
    const exact = findExact(ingredients, row.text);
    row.ingredientId = exact ? exact.id : null;
    e.target.classList.toggle('ok', !!exact);
    showSuggest(rowEl, { ...row, ingredientId: null });
    if (exact && searchIngredients(ingredients, row.text).length === 1) rowEl.querySelector('.suggest').innerHTML = '';
  });

  rowsEl.addEventListener('click', async (e) => {
    const rowEl = e.target.closest('.ing-row');
    if (!rowEl) return;
    const i = Number(rowEl.dataset.i);
    const row = rows[i];
    if (e.target.closest('.req-toggle')) {
      row.required = !row.required;
      const b = e.target.closest('.req-toggle');
      b.className = `req-toggle ${row.required ? 'must' : 'opt'}`;
      b.textContent = row.required ? '必須' : '任意';
    } else if (e.target.closest('.ing-remove')) {
      rows.splice(i, 1);
      drawRows();
    } else if (e.target.closest('.pick')) {
      choose(rowEl, row, map.get(e.target.closest('.pick').dataset.id));
    } else if (e.target.closest('.new-add')) {
      const name = row.text.trim();
      const dup = findExact(ingredients, name);
      if (dup) { choose(rowEl, row, dup); return; }
      const kanaInput = rowEl.querySelector('.new-kana');
      const kana = kanaInput ? normalize(kanaInput.value) : normalize(name);
      if (!kana || hasKanji(kana)) {
        toast('読みをひらがなで入れてください');
        kanaInput.focus();
        return;
      }
      const ing = {
        id: uid(), name, kana, aliases: [], group: rowEl.querySelector('.new-group').value, isStaple: false, inStock: false,
      };
      await put('ingredients', ing);
      ingredients.push(ing);
      map.set(ing.id, ing);
      choose(rowEl, row, ing);
      toast(`「${name}」を材料に追加しました`);
    }
  });

  main.querySelector('#add-row').addEventListener('click', () => {
    rows.push({ ingredientId: null, text: '', amountText: '', required: true, newKana: '', newGroup: '' });
    drawRows();
    rowsEl.querySelector('.ing-row:last-child .ing-name').focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = main.querySelector('#error');
    const fail = (msg) => { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
    const fd = new FormData(form);
    const name = fd.get('name').trim();
    if (!name) return fail('料理名を入れてください。');

    const used = rows.filter((row) => row.text.trim() || row.ingredientId);
    const unpicked = used.find((row) => !row.ingredientId);
    if (unpicked) return fail(`材料「${unpicked.text}」を候補から選ぶか、新しい材料として追加してください。`);

    const sourceUrl = fd.get('sourceUrl').trim();
    if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) return fail('URLは http:// か https:// で始まる形で入れてください。');

    if (!used.some((row) => row.required)
      && !confirm('必須の材料がありません。このままだと、いつでも「今作れる」に表示されます。保存しますか？')) return;

    const now = new Date().toISOString();
    const servings = Number(fd.get('servings'));
    const recipe = {
      ...(existing || {}),
      id: existing ? existing.id : uid(),
      name,
      category: fd.get('category'),
      servings: servings > 0 ? servings : null,
      ingredients: used.map((row) => ({
        ingredientId: row.ingredientId, amountText: row.amountText.trim(), required: row.required,
      })),
      steps: fd.get('steps').split('\n').map((s) => s.trim()).filter(Boolean),
      sourceUrl,
      photos,
      rating: fd.get('rating') ? Number(fd.get('rating')) : null,
      memo: fd.get('memo').trim(),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    await put('recipes', recipe);
    toast('保存しました');
    location.hash = `#/recipe/${encodeURIComponent(recipe.id)}`;
  });

  // ---- Claude で読み取った内容の取り込み ----
  main.querySelector('#copy-prompt').addEventListener('click', async () => {
    const text = buildPrompt(ingredients);
    try {
      await navigator.clipboard.writeText(text);
      toast('依頼文をコピーしました');
    } catch {
      // コピーが使えないときは、選択した状態で見せる
      const ta = main.querySelector('#reply');
      ta.value = text;
      ta.select();
      toast('コピーできませんでした。表示した文を手でコピーしてください');
    }
  });

  main.querySelector('#do-import').addEventListener('click', () => {
    const replyEl = main.querySelector('#reply');
    const res = parseReply(replyEl.value);
    if (!res.ok) { alert(res.error); return; }
    const d = res.data;
    const hasInput = form.elements.name.value.trim() || rows.some((row) => row.text.trim());
    if (hasInput && !confirm('入力済みの料理名・材料・手順を、読み取った内容で置き換えます。よろしいですか？')) return;

    form.elements.name.value = d.name;
    form.elements.category.value = d.category;
    form.elements.servings.value = d.servings ?? '';
    form.elements.steps.value = d.steps.join('\n');
    if (d.sourceUrl && !form.elements.sourceUrl.value.trim()) form.elements.sourceUrl.value = d.sourceUrl;
    rows.splice(0, rows.length, ...matchIngredients(d.ingredients, ingredients));
    if (!rows.length) rows.push({ ingredientId: null, text: '', amountText: '', required: true, newKana: '', newGroup: '' });
    drawRows();

    replyEl.value = '';
    main.querySelector('.import-box').open = false;
    const fresh = rows.filter((row) => !row.ingredientId).length;
    toast(fresh ? `取り込みました。新しい材料が${fresh}つあります` : '取り込みました');
    form.scrollIntoView({ behavior: 'smooth' });
  });

  drawRows();
}
