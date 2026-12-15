// 60秒チャレンジのランキング（クラスみんなで競う）。Firebase の ranking/sixty に1人1つ、いちばんよい記録だけ置く。
// 同じ iPad を何人かで使っても分かれるように、キーは「この端末のID＋ニックネーム」。
import { getDb } from './room.js';

const PATH = 'ranking/sixty';
const WAIT_MS = 8000; // つながらないときは あきらめる

/** ニックネームを短い文字に（Firebase のキーに使えない文字があるため） */
function nameCode(name) {
  let h = 5381;
  for (const c of String(name)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}

const withTimeout = (p) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('時間切れ')), WAIT_MS))]);

/** よい記録か：ことばの数が多いほう、同じなら正しく打ったキーが多いほう */
export const better = (a, b) => !b || a.words > b.words || (a.words === b.words && a.keys > b.keys);

/** ランキングを、よい順に。{ key, name, ninja, color, costume, words, keys, mine } の配列（mine＝今のニックネームの自分） */
export async function loadSixty(myName) {
  const db = await withTimeout(getDb());
  const all = (await withTimeout(db.get(PATH))) || {};
  const myKey = `${db.uid}_${nameCode(myName)}`;
  return Object.entries(all)
    .map(([key, v]) => ({ key, ...v, mine: key === myKey }))
    .filter((v) => Number.isFinite(v.words) && v.name)
    .sort((a, b) => b.words - a.words || b.keys - a.keys || a.at - b.at);
}

/** 記録を送る（前の記録よりよいときだけ書きかえる）。もどり値は { key, saved } */
export async function submitSixty(profile, equip, rec) {
  const db = await withTimeout(getDb());
  const key = `${db.uid}_${nameCode(profile.name)}`;
  const cur = await withTimeout(db.get(`${PATH}/${key}`));
  if (!better(rec, cur)) return { key, saved: false };
  await withTimeout(
    db.set(`${PATH}/${key}`, {
      name: profile.name,
      ninja: profile.ninja,
      color: equip.color,
      costume: equip.costume,
      words: rec.words,
      keys: rec.keys,
      miss: rec.miss,
      at: db.now(),
    })
  );
  return { key, saved: true };
}

// ---------- 枕草子チャレンジ（ranking/makura）：タイムが短いほどよい ----------
const JG_PATH = 'ranking/makura';

/** よい記録か：タイム（ミスの +0.5秒こみ）が短いほう */
export const betterMakura = (a, b) => !b || a.ms < b.ms;

/** 枕草子のランキングを、速い順に。{ key, name, ninja, color, costume, ms, miss, mine } の配列 */
export async function loadMakura(myName) {
  const db = await withTimeout(getDb());
  const all = (await withTimeout(db.get(JG_PATH))) || {};
  const myKey = `${db.uid}_${nameCode(myName)}`;
  return Object.entries(all)
    .map(([key, v]) => ({ key, ...v, mine: key === myKey }))
    .filter((v) => Number.isFinite(v.ms) && v.name)
    .sort((a, b) => a.ms - b.ms || a.at - b.at);
}

/** 枕草子の記録を送る（前より速いときだけ書きかえる）。もどり値は { key, saved } */
export async function submitMakura(profile, equip, rec) {
  const db = await withTimeout(getDb());
  const key = `${db.uid}_${nameCode(profile.name)}`;
  const cur = await withTimeout(db.get(`${JG_PATH}/${key}`));
  if (!betterMakura(rec, cur)) return { key, saved: false };
  await withTimeout(
    db.set(`${JG_PATH}/${key}`, {
      name: profile.name,
      ninja: profile.ninja,
      color: equip.color,
      costume: equip.costume,
      ms: rec.ms,
      miss: rec.miss,
      at: db.now(),
    })
  );
  return { key, saved: true };
}

// ---------- イナズマ決戦（ranking/inazuma）：5回の合計タイムが短いほどよい ----------
const IZ_PATH = 'ranking/inazuma';

/** よい記録か：合計タイム（おてつき・ちがうキーの +0.5秒こみ）が短いほう */
export const betterInazuma = (a, b) => !b || a.ms < b.ms;

/** イナズマ決戦のランキングを、速い順に。{ key, name, ninja, color, costume, ms, best, miss, mine } の配列 */
export async function loadInazuma(myName) {
  const db = await withTimeout(getDb());
  const all = (await withTimeout(db.get(IZ_PATH))) || {};
  const myKey = `${db.uid}_${nameCode(myName)}`;
  return Object.entries(all)
    .map(([key, v]) => ({ key, ...v, mine: key === myKey }))
    .filter((v) => Number.isFinite(v.ms) && v.name)
    .sort((a, b) => a.ms - b.ms || a.at - b.at);
}

/** イナズマ決戦の記録を送る（前より速いときだけ書きかえる）。rec は { ms＝合計, best＝いちばん速い回, miss }。もどり値は { key, saved } */
export async function submitInazuma(profile, equip, rec) {
  const db = await withTimeout(getDb());
  const key = `${db.uid}_${nameCode(profile.name)}`;
  const cur = await withTimeout(db.get(`${IZ_PATH}/${key}`));
  if (!betterInazuma(rec, cur)) return { key, saved: false };
  await withTimeout(
    db.set(`${IZ_PATH}/${key}`, {
      name: profile.name,
      ninja: profile.ninja,
      color: equip.color,
      costume: equip.costume,
      ms: rec.ms,
      best: rec.best,
      miss: rec.miss,
      at: db.now(),
    })
  );
  return { key, saved: true };
}

// ---------- かくれ忍者をうて！（ranking/midare）：たおした人数が多いほどよい ----------
const MD_PATH = 'ranking/midare';

/** よい記録か：たおした人数が多いほう、同じならミスが少ないほう */
export const betterMidare = (a, b) => !b || a.count > b.count || (a.count === b.count && a.miss < b.miss);

/** かくれ忍者のランキングを、多い順に。{ key, name, ninja, color, costume, count, miss, mine } の配列 */
export async function loadMidare(myName) {
  const db = await withTimeout(getDb());
  const all = (await withTimeout(db.get(MD_PATH))) || {};
  const myKey = `${db.uid}_${nameCode(myName)}`;
  return Object.entries(all)
    .map(([key, v]) => ({ key, ...v, mine: key === myKey }))
    .filter((v) => Number.isFinite(v.count) && v.name)
    .sort((a, b) => b.count - a.count || a.miss - b.miss || a.at - b.at);
}

/** かくれ忍者の記録を送る（前よりよいときだけ書きかえる）。もどり値は { key, saved } */
export async function submitMidare(profile, equip, rec) {
  const db = await withTimeout(getDb());
  const key = `${db.uid}_${nameCode(profile.name)}`;
  const cur = await withTimeout(db.get(`${MD_PATH}/${key}`));
  if (!betterMidare(rec, cur)) return { key, saved: false };
  await withTimeout(
    db.set(`${MD_PATH}/${key}`, {
      name: profile.name,
      ninja: profile.ninja,
      color: equip.color,
      costume: equip.costume,
      count: rec.count,
      miss: rec.miss,
      at: db.now(),
    })
  );
  return { key, saved: true };
}
