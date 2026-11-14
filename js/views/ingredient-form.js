// 材料の追加・編集画面(名前・別名・グループ・常備品)
import { get, getAll, put, remove } from '../db.js';
import { normalize, hasKanji } from '../search.js';
import { esc, uid, GROUPS, toast } from '../util.js';

export async function ingredientFormView({ main, setTitle }, id) {
  const [existing, ingredients, recipes] = await Promise.all([
    id ? get('ingredients', id) : null, getAll('ingredients'), getAll('recipes'),
  ]);
  if (id && !existing) {
    setTitle('材料');
    main.innerHTML = '<p class="muted">材料が見つかりません。</p>';
    return;
  }
  setTitle(existing ? '材料を編集' : '材料を追加');
  const ing = existing || { name: '', aliases: [], group: '野菜', isStaple: false, inStock: false };
  const usedBy = existing ? recipes.filter((r) => (r.ingredients || []).some((x) => x.ingredientId === existing.id)) : [];

  main.innerHTML = `
    <form id="form" class="form" novalidate>
      <label>正式名 <span class="must-mark">必須</span>
        <input name="name" value="${esc(ing.name)}" autocomplete="off" placeholder="例: 玉ねぎ"></label>
      <label>読み <span class="muted small" id="kana-note"></span>
        <input name="kana" value="${esc(ing.kana || '')}" autocomplete="off" placeholder="例: たまねぎ"></label>
      <label>別名 <span class="muted small">「、」で区切って複数入れられます</span>
        <input name="aliases" value="${esc(ing.aliases.join('、'))}" autocomplete="off" placeholder="例: たまねぎ、オニオン"></label>
      <label>グループ
        <select name="group">${GROUPS.map((g) => `<option${g === ing.group ? ' selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="check-label"><input type="checkbox" name="isStaple"${ing.isStaple ? ' checked' : ''}> 常備品(冷蔵庫画面で別枠にまとめる)</label>
      <label class="check-label"><input type="checkbox" name="inStock"${ing.inStock ? ' checked' : ''}> いま家にある</label>
      <p id="error" class="error" hidden></p>
      <div class="actions">
        <button type="button" class="btn" id="cancel">キャンセル</button>
        <button type="submit" class="btn primary">保存</button>
      </div>
      ${existing ? `
        <div class="danger-zone">
          ${usedBy.length
            ? `<p class="muted small">この材料は ${usedBy.length} 件のレシピで使われているため削除できません(${usedBy.slice(0, 3).map((r) => esc(r.name)).join('、')}${usedBy.length > 3 ? ' など' : ''})。</p>`
            : '<button type="button" class="btn danger wide" id="del">この材料を削除</button>'}
        </div>` : ''}
    </form>`;

  // 名前に漢字があるときだけ、読みを必須にする
  const nameInput = main.querySelector('input[name=name]');
  const kanaNote = main.querySelector('#kana-note');
  const updateKanaNote = () => {
    kanaNote.innerHTML = hasKanji(nameInput.value)
      ? '<span class="must-mark">必須</span> 並び順に使います(ひらがな)'
      : '空なら名前から自動で付けます';
  };
  nameInput.addEventListener('input', updateKanaNote);
  updateKanaNote();

  const back = () => history.length > 1 ? history.back() : (location.hash = '#/settings');
  main.querySelector('#cancel').addEventListener('click', back);

  main.querySelector('#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = main.querySelector('#error');
    const name = fd.get('name').trim();
    const aliases = fd.get('aliases').split(/[、,，]/).map((s) => s.trim()).filter(Boolean);
    if (!name) { err.textContent = '正式名を入れてください。'; err.hidden = false; return; }
    const kana = normalize(fd.get('kana')) || (hasKanji(name) ? '' : normalize(name));
    if (!kana) { err.textContent = '漢字を含む名前なので、読みをひらがなで入れてください。'; err.hidden = false; return; }
    if (hasKanji(kana)) { err.textContent = '読みはひらがなで入れてください。'; err.hidden = false; return; }

    // 他の材料と名前・別名がかぶっていないか
    const mine = [name, ...aliases].map(normalize);
    const clash = ingredients.find((o) => o.id !== ing.id && [o.name, ...(o.aliases || [])].map(normalize).some((n) => mine.includes(n)));
    if (clash) { err.textContent = `「${clash.name}」と名前か別名がかぶっています。`; err.hidden = false; return; }

    await put('ingredients', {
      ...ing,
      id: ing.id || uid(),
      name,
      kana,
      aliases,
      group: fd.get('group'),
      isStaple: fd.get('isStaple') === 'on',
      inStock: fd.get('inStock') === 'on',
    });
    toast('保存しました');
    back();
  });

  const del = main.querySelector('#del');
  if (del) {
    del.addEventListener('click', async () => {
      if (!confirm(`「${ing.name}」を削除しますか？`)) return;
      await remove('ingredients', ing.id);
      toast('削除しました');
      back();
    });
  }
}
