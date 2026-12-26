// 術どうしがぶつかったときの判定（6-3）。画面に依存しない。
// 決まり：**先に押した（先に発動した）ほうが優先**。
//
// act（その問題で使われた術1つ）＝ { uid, id, at, target? }
//   uid … 使った人、id … 効き目の術ID（運試し・写し身は出た術／まねした術のID）、at … 押した時刻、target … 封印の相手
//
// - 刀狩り：使った人より「あと」に押された、ほかの人の術は全部効かない。ほかの人の常時型もその問題は効かない
// - 封印：使った人より「あと」に押された、封印された人の術は効かない（つぎの問題からは使えない）
// - 結界：自分より「あと」に押された、自分へのじゃま術は効かない
// - 鏡：自分より「あと」に押された、自分へのじゃま術は、使った人にはね返る
// - 心眼（常時）：見えなくする術はずっと効かない
// - 身代わり（常時）：最初に受けたじゃま術を1回だけ無効
// - 返り討ち（常時）：最初に受けたじゃま術を1回だけ、使った人にそのまま返す（もう返したかは、どの端末でも記録から同じに計算する）
// - はね返ってきた術は、もう一度は はね返せない（結界・心眼・身代わりではふせげる）

// じゃま術（相手にかかる術）
export const JAMA = new Set([
  'mekuramashi', 'koorase', 'kakuremi', 'bakashi', 'oonami', // 忍者の術
  'kemuridama', 'makibishi', 'yurashi', 'bunshin', 'sakasa', 'gozaru', 'kagenui', 'shuriken', 'jousha', 'inazuma', 'akebono', 'kakurenbo', 'shinobineko', 'nozokiana', 'ooiwa', 'aun', // 忍術
]);
// 見えなくする術（心眼で効かない）
export const BLIND = new Set(['mekuramashi', 'kakuremi', 'bakashi', 'kemuridama', 'bunshin', 'sakasa', 'akebono', 'kakurenbo', 'shinobineko', 'nozokiana']);

/**
 * 効いている術だけを残す（刀狩り・封印で消えたものを取りのぞく）
 * @param {object[]} acts この問題の術
 * @param {Set<string>} sealedBefore 前の問題までに封印された人
 * @returns {{eff: object[], sealed: Set<string>}} sealed＝この問題のあとで封印されている人
 */
export function effectiveActs(acts, sealedBefore = new Set()) {
  const sorted = [...acts].sort((a, b) => a.at - b.at);
  const eff = [];
  const guards = []; // 効いている刀狩り
  const sealed = new Set(sealedBefore);
  for (const a of sorted) {
    if (sealed.has(a.uid)) continue; // 封印されている
    if (guards.some((k) => k.uid !== a.uid)) continue; // 先に刀狩りされている
    eff.push(a);
    if (a.id === 'katanagari') guards.push(a);
    if (a.id === 'fuin' && a.target) sealed.add(a.target);
  }
  return { eff, sealed };
}

// ---------- 部屋の記録（rounds）から、どの端末でも同じに計算する ----------
/** 問題を r1, r2, … の順に [番号, 記録] でならべる */
export const roundsOf = (room) =>
  Object.entries(room?.rounds || {})
    .map(([k, v]) => [+k.slice(1), v])
    .sort((a, b) => a[0] - b[0]);

/** その問題で使われた術（運試し・写し身は、出た術／まねした術として） */
export function actsOfRound(rr) {
  const acts = [];
  for (const [uid, j] of Object.entries(rr?.jutsu || {})) acts.push({ uid, id: j.id, at: j.at });
  for (const [uid, n] of Object.entries(rr?.nj || {})) acts.push({ uid, id: n.sub || n.id, raw: n.id, at: n.at, target: n.target || null });
  return acts;
}

/** 問題ごとの、効いている術 [{n, rr, eff}]（封印は前の問題から引きつぐ） */
export function effByRound(room) {
  let sealed = new Set();
  return roundsOf(room).map(([n, rr]) => {
    const r = effectiveActs(actsOfRound(rr), sealed);
    sealed = r.sealed;
    return { n, rr, eff: r.eff };
  });
}

/** 勝ちに必要な点：部屋の「N点先取」＋ 効いた延長の術の数 */
export function goalOf(room) {
  const more = effByRound(room).reduce((s, { eff }) => s + eff.filter((a) => a.id === 'enchou').length, 0);
  return (room?.meta?.target || 0) + more;
}

/** 同盟の術：uid が取ったとき、いっしょに1点もらえる人 */
export function doumeiMates(eff, uid) {
  const mates = new Set();
  for (const a of eff) {
    if (a.id !== 'doumei' || !a.target) continue;
    if (a.uid === uid) mates.add(a.target);
    else if (a.target === uid) mates.add(a.uid);
  }
  return [...mates];
}

/** その人の常時型が、この問題で効くか（ほかの人の刀狩りが効いていたらダメ） */
export function passivesOn(eff, uid) {
  return !eff.some((a) => a.id === 'katanagari' && a.uid !== uid);
}

const sameAct = (a, b) => !!a && !!b && a.uid === b.uid && a.id === b.id && a.at === b.at;

/** 返り討ち：uid がこの問題で返すじゃま術（最初に受けた1つ。結界・鏡で先にふせいだ分はのぞく）。なければ null */
export function kaeriuchiAct(uid, eff, targetsOf) {
  if (!passivesOn(eff, uid)) return null;
  const guarded = (a) => eff.some((x) => x.uid === uid && (x.id === 'kekkai' || x.id === 'kagami') && x.at < a.at);
  return eff.find((a) => a.uid !== uid && JAMA.has(a.id) && targetsOf(a).includes(uid) && !guarded(a)) || null;
}

/**
 * 返り討ち（1試合1回）：uid が試合の中で最初に返したじゃま術をさがす
 * @param {{n:number, eff:object[], targetsOf:Function, shuriken?:{from:string,to:string}|null}[]} rounds 問題の順。shuriken＝その問題のおわりに投げた手裏剣
 * @returns {{n:number, act:object}|null}
 */
export function firstKaeriuchi(uid, rounds) {
  for (const { n, eff, targetsOf, shuriken } of rounds) {
    const act = kaeriuchiAct(uid, eff, targetsOf) || (shuriken?.to === uid ? kaeriuchiAct(uid, eff, (a) => (a.id === 'shuriken' && a.uid === shuriken.from ? [uid] : [])) : null);
    if (act) return { n, act };
  }
  return null;
}

/**
 * 自分（me）にかかるじゃま術を決める
 * @param {object} o
 * @param {(a:object)=>string[]} o.targetsOf じゃま術 a がだれにかかるか
 * @param {Set<string>} o.myPassives 自分の常時型（この問題で効くものだけ）
 * @param {boolean} o.migawariLeft 身代わりがまだ残っている
 * @param {(uid:string)=>object|null} o.kaeshiOf その人が返り討ちで返すじゃま術（この問題の分。なければ null）
 * @returns {{hits:object[], blocked:object[], reflected:object[], migawari:object|null}}
 *   hits＝かかる術、blocked＝ふせいだ術、reflected＝はね返した術（使った人にかかる）、migawari＝身代わりで消した術
 *   はね返した術・返ってきた術（reflectedBack）には by（'kagami'＝鏡 / 'kaeriuchi'＝返り討ち）がつく
 */
export function resolveHits(me, eff, { targetsOf, myPassives = new Set(), migawariLeft = false, kaeshiOf = () => null }) {
  const myKekkai = eff.find((a) => a.uid === me && a.id === 'kekkai');
  // t が a を はね返すか（返すなら、何の術で）
  const backBy = (t, a) => {
    const k = eff.find((x) => x.uid === t && x.id === 'kagami');
    if (k && k.at < a.at) return 'kagami';
    return sameAct(kaeshiOf(t), a) ? 'kaeriuchi' : null;
  };
  const out = { hits: [], blocked: [], reflected: [], migawari: null };
  let migawari = migawariLeft;

  const take = (a) => {
    if (myKekkai && myKekkai.at < a.at) return out.blocked.push(a);
    if (myPassives.has('shingan') && BLIND.has(a.id)) return out.blocked.push(a);
    if (migawari && myPassives.has('migawari')) {
      migawari = false;
      out.migawari = a;
      return;
    }
    out.hits.push(a);
  };

  // ほかの人から自分へのじゃま術
  for (const a of eff) {
    if (a.uid === me || !JAMA.has(a.id) || !targetsOf(a).includes(me)) continue;
    const by = backBy(me, a);
    if (by) {
      out.reflected.push({ ...a, by }); // 使った人にはね返す
      continue;
    }
    take(a);
  }
  // 自分が使ったじゃま術が、相手の鏡・返り討ちではね返ってきた
  for (const a of eff) {
    if (a.uid !== me || !JAMA.has(a.id)) continue;
    const by = targetsOf(a).filter((t) => t !== me).map((t) => backBy(t, a)).find(Boolean);
    if (by) take({ ...a, reflectedBack: true, by });
  }
  return out;
}

/** 写し身の術でまねする術：自分以外が最後に使った術（効き目の術ID）。なければ null */
export function lastOthersAct(allActs, me) {
  let last = null;
  for (const a of allActs) {
    if (a.uid === me) continue;
    if (!last || a.at > last.at) last = a;
  }
  return last?.id || null;
}
