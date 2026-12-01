// Claude(チャット)で読み取ったレシピを取り込むための、依頼文とその返事の読み取り
import { CATEGORIES, GROUPS } from './util.js';
import { findExact, normalize, hasKanji } from './search.js';

/** Claude に送る依頼文。材料マスタの名前を入れて、名前をそろえてもらう */
export function buildPrompt(ingredients) {
  const names = [...new Set(ingredients.map((i) => i.name))].join('、');
  return `添付した写真(またはURL)のレシピを読み取って、下の形式のJSONだけを1つのコードブロックで返してください。説明文は要りません。

{
  "name": "料理名",
  "category": "${CATEGORIES.join(' / ')} のどれか",
  "servings": 何人分(数字。分からなければ null),
  "ingredients": [
    { "name": "材料名", "amount": "分量(例: 200g、大さじ1、1/2個)", "required": true, "kana": "材料名の読み(ひらがな)", "group": "${GROUPS.join(' / ')} のどれか" }
  ],
  "steps": ["手順1", "手順2"],
  "sourceUrl": "URLから読み取ったときはそのURL。写真なら空文字"
}

ルール:
- 材料名は、次の一覧にあるものは一覧と同じ書き方にする: ${names}
- 一覧にない材料は、スーパーで呼ばれる一般的な名前にする(ブランド名や「A」「合わせ調味料」のようなまとめ方はせず、1つずつに分ける)
- 「塩・こしょう」のように並んでいるものは別々の材料にする
- 「お好みで」「あれば」「飾り用」「付け合わせ」の材料と、水は required を false にする。それ以外は true
- 手順は1つの文字列に1手順。元の番号や記号は付けない
- 読み取れない部分は推測で埋めず、分かる範囲だけにする`;
}

/** 返事の文章から JSON を取り出して確かめる。{ ok: true, data } か { ok: false, error } */
export function parseReply(text) {
  const fail = (error) => ({ ok: false, error });
  const src = String(text || '').trim();
  if (!src) return fail('貼り付け欄が空です。Claude の返事をコピーして貼り付けてください。');

  // コードブロック(```json … ```)の中、なければ最初の { から最後の } まで
  const fenced = src.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let body = fenced ? fenced[1] : src;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return fail('レシピのデータ(JSON)が見つかりません。Claude の返事をそのまま全部貼り付けてください。');
  body = body.slice(start, end + 1).replace(/[“”]/g, '"');

  let obj;
  try {
    obj = JSON.parse(body);
  } catch {
    return fail('データの形が崩れていて読めません。Claude に「JSONの形式を守ってもう一度」と頼んでください。');
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('レシピのデータではありません。');

  const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
  const name = str(obj.name);
  if (!name) return fail('料理名が読み取れていません。');

  const seen = new Set();
  const ingredients = [];
  for (const it of Array.isArray(obj.ingredients) ? obj.ingredients : []) {
    const ingName = str(it && (it.name ?? it));
    if (!ingName || seen.has(normalize(ingName))) continue; // 空や重複は飛ばす
    seen.add(normalize(ingName));
    const kana = normalize(str(it.kana));
    ingredients.push({
      name: ingName,
      amount: str(it.amount),
      required: it.required !== false,
      kana: kana && !hasKanji(kana) ? kana : '',
      group: GROUPS.includes(it.group) ? it.group : 'その他',
    });
  }

  const servings = Number(obj.servings);
  const sourceUrl = str(obj.sourceUrl);
  return {
    ok: true,
    data: {
      name,
      category: CATEGORIES.includes(obj.category) ? obj.category : 'その他',
      servings: Number.isFinite(servings) && servings > 0 ? Math.round(servings) : null,
      ingredients,
      steps: (Array.isArray(obj.steps) ? obj.steps : []).map(str).filter(Boolean),
      sourceUrl: /^https?:\/\//i.test(sourceUrl) ? sourceUrl : '',
    },
  };
}

/** 読み取った材料を材料マスタに合わせる。合わないものは ingredientId なしで返す(新規追加の候補) */
export function matchIngredients(items, master) {
  return items.map((it) => {
    const hit = findExact(master, it.name);
    return {
      ingredientId: hit ? hit.id : null,
      text: hit ? hit.name : it.name,
      amountText: it.amount,
      required: it.required,
      newKana: hit ? '' : it.kana,
      newGroup: hit ? '' : it.group,
    };
  });
}
