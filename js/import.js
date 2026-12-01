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

/** 返事の文章から JSON を取り出す。{ ok: true, obj } か { ok: false, error } */
function extractJson(text) {
  const fail = (error) => ({ ok: false, error });
  const src = String(text || '').trim();
  if (!src) return fail('貼り付け欄が空です。Claude の返事をコピーして貼り付けてください。');
  // コードブロック(```json … ```)の中、なければ最初の { から最後の } まで
  const fenced = src.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let body = fenced ? fenced[1] : src;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return fail('データ(JSON)が見つかりません。Claude の返事をそのまま全部貼り付けてください。');
  body = body.slice(start, end + 1).replace(/[“”]/g, '"');
  try {
    const obj = JSON.parse(body);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('データの形が正しくありません。');
    return { ok: true, obj };
  } catch {
    return fail('データの形が崩れていて読めません。Claude に「JSONの形式を守ってもう一度」と頼んでください。');
  }
}

const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/** 材料1つ分(名前・読み・グループ)をそろえる。名前がなければ null */
function cleanItem(it) {
  const name = str(it && (it.name ?? it));
  if (!name) return null;
  const kana = normalize(str(it.kana));
  return { name, kana: kana && !hasKanji(kana) ? kana : '', group: GROUPS.includes(it.group) ? it.group : 'その他' };
}

/** 返事の文章から JSON を取り出して確かめる。{ ok: true, data } か { ok: false, error } */
export function parseReply(text) {
  const fail = (error) => ({ ok: false, error });
  const got = extractJson(text);
  if (!got.ok) return got;
  const obj = got.obj;

  const name = str(obj.name);
  if (!name) return fail('料理名が読み取れていません。');

  const seen = new Set();
  const ingredients = [];
  for (const it of Array.isArray(obj.ingredients) ? obj.ingredients : []) {
    const c = cleanItem(it);
    if (!c || seen.has(normalize(c.name))) continue; // 空や重複は飛ばす
    seen.add(normalize(c.name));
    ingredients.push({ ...c, amount: str(it.amount), required: it.required !== false });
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

// ---- 冷蔵庫の中身(在庫)の読み取り ----

/** 冷蔵庫の写真やレシートから在庫を読み取ってもらう依頼文 */
export function buildStockPrompt(ingredients) {
  const names = [...new Set(ingredients.map((i) => i.name))].join('、');
  return `添付した写真(冷蔵庫の中、買い物袋、レシートなど)に写っている食材を読み取って、下の形式のJSONだけを1つのコードブロックで返してください。説明文は要りません。

{
  "items": [
    { "name": "材料名", "kana": "材料名の読み(ひらがな)", "group": "${GROUPS.join(' / ')} のどれか" }
  ]
}

ルール:
- 材料名は、次の一覧にあるものは一覧と同じ書き方にする: ${names}
- 一覧にない食材は、スーパーで呼ばれる一般的な名前にする(「国産若鶏もも 300g」→「鶏もも肉」のように、産地・量・ブランドは外す)
- 日用品や食材でないもの、お菓子や飲み物はのせない
- 同じ食材は1回だけ
- はっきり読み取れないものは、推測でのせない`;
}

/** 在庫の読み取り結果を確かめる。{ ok: true, items } か { ok: false, error } */
export function parseStockReply(text) {
  const got = extractJson(text);
  if (!got.ok) return got;
  if (!Array.isArray(got.obj.items)) return { ok: false, error: '食材の一覧(items)が見つかりません。' };
  const seen = new Set();
  const items = [];
  for (const it of got.obj.items) {
    const c = cleanItem(it);
    if (!c || seen.has(normalize(c.name))) continue;
    seen.add(normalize(c.name));
    items.push(c);
  }
  if (!items.length) return { ok: false, error: '食材が1つも読み取れていません。' };
  return { ok: true, items };
}

/** 読み取った食材を、材料マスタにあるもの(found)とないもの(fresh)に分ける */
export function matchStock(items, master) {
  const found = [];
  const fresh = [];
  for (const it of items) {
    const hit = findExact(master, it.name);
    if (hit) {
      if (!found.includes(hit)) found.push(hit);
    } else {
      fresh.push(it);
    }
  }
  return { found, fresh };
}
