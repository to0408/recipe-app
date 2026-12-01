// 設定画面: maxMissing、材料マスタの編集、データの書き出し/読み込み
import { getAll, getSetting, setSetting, exportAll, replaceAll } from '../db.js';
import { buildBackup, backupFileName, validateBackup } from '../backup.js';
import { searchIngredients } from '../search.js';
import { esc, GROUPS, sortIngredients, toast } from '../util.js';

export async function settingsView({ main, setTitle }) {
  setTitle('設定');
  const [maxMissing, ingredients, lastExportAt] = await Promise.all([
    getSetting('maxMissing'), getAll('ingredients'), getSetting('lastExportAt'),
  ]);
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
    <section class="form">
      <h2>データの書き出し/読み込み</h2>
      <p class="muted small">データはこのスマホ(ブラウザ)の中にだけ保存されています。機種変更やブラウザのデータ削除に備えて、ときどき書き出して Google ドライブなどに置いてください。</p>
      <p class="small">前回の書き出し: ${lastExportAt ? esc(new Date(lastExportAt).toLocaleString('ja-JP')) : '<span class="warn-text">まだありません</span>'}</p>
      <div class="backup">
        <button type="button" class="btn primary" id="export">書き出す(ファイルに保存)</button>
        <label class="btn" id="import-label">読み込む(今のデータと入れ替え)
          <input type="file" id="import" accept=".json,application/json" hidden></label>
      </div>
    </section>
    <p class="muted small">中継サーバー(写真の読み取り)の設定は、段階4で追加します。</p>`;

  main.querySelector('#max').addEventListener('change', async (e) => {
    await setSetting('maxMissing', Number(e.target.value));
    toast('保存しました');
  });

  main.querySelector('#export').addEventListener('click', async () => {
    const now = new Date();
    const data = buildBackup(await exportAll(), now);
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = backupFileName(now);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    await setSetting('lastExportAt', now.toISOString());
    toast(`書き出しました(レシピ${data.recipes.length}件)`);
    settingsView({ main, setTitle });
  });

  main.querySelector('#import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      alert('ファイルを読めませんでした。書き出したファイル(.json)を選んでください。');
      return;
    }
    const check = validateBackup(parsed);
    if (!check.ok) { alert(check.error); return; }
    const { recipes, ingredients: ings } = check.data;
    const when = parsed.exportedAt ? `(${new Date(parsed.exportedAt).toLocaleString('ja-JP')} に書き出し)` : '';
    if (!confirm(`レシピ${recipes.length}件・材料${ings.length}件のデータ${when}を読み込みます。\n今このアプリにあるデータはすべて消えて、ファイルの内容に入れ替わります。よろしいですか？`)) return;
    try {
      await replaceAll(check.data);
    } catch (err) {
      console.error(err);
      alert('読み込みに失敗しました。データは変わっていません。');
      return;
    }
    toast('読み込みました');
    location.hash = '#/cook';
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
