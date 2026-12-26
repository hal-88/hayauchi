// 2026-12-26 に足した忍術14個のテスト：node scripts/test-ninjutsu.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { effectiveActs, resolveHits, firstKaeriuchi, kaeriuchiAct, goalOf, doumeiMates } from '../src/logic/clash.js';
import {
  autoAfterHit, abekobeWord, nagamakiWord, wordForAll, winPoints, doumeiMateFor, canUseNinjutsu,
  growTamago, tamagoNote, tamagoHelps, rengekiKana, extendWord, joushaWord, NJ_RULES, NJ_READY, NJ_PASSIVE, TAMAGO_KINDS, isGate, addGate, gateKey,
} from '../src/logic/ninjutsuRules.js';
import { NINJUTSU } from '../src/data/ninjutsu.js';
import { RomajiMatcher, toRomaji } from '../src/logic/romaji.js';
import { parseWordsJson } from '../src/data/words.js';

let fail = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  fail++;
  console.log(`NG ${name}\n   got ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const ids = (l) => l.map((a) => `${a.uid}:${a.id}`);
const all = (a) => ['A', 'B', 'C'].filter((u) => u !== a.uid);
const act = (uid, id, at, more = {}) => ({ uid, id, at, ...more });
const eff = (...acts) => effectiveActs(acts).eff;

// どの術にも、しくみがある
eq('まだ動かない忍術はない', NINJUTSU.filter((j) => !NJ_READY.has(j.id) && !NJ_PASSIVE.has(j.id) && j.type !== 'special').map((j) => j.id), []);
eq('番号（id）がかぶっていない', new Set(NINJUTSU.map((j) => j.id)).size, NINJUTSU.length);

// ---------- 返り討ち（B がセット） ----------
{
  const hit = (me, e, back) => resolveHits(me, e, { targetsOf: all, kaeshiOf: (u) => (u === 'B' ? back : null) });
  const e = eff(act('A', 'kemuridama', 100), act('C', 'makibishi', 200));
  const back = kaeriuchiAct('B', e, all);
  eq('返すのは先に受けた1つ', `${back.uid}:${back.id}`, 'A:kemuridama');
  eq('2つ目はかかる', ids(hit('B', e, back).hits), ['C:makibishi']);
  eq('使った人にかえる（よけいに1つ）', ids(hit('A', e, back).hits), ['C:makibishi', 'A:kemuridama']);
  eq('ほかの人にはふつうにかかる', ids(hit('C', e, back).hits), ['A:kemuridama']);
  eq('刀狩りで止まる', kaeriuchiAct('B', eff(act('C', 'katanagari', 50), act('C', 'yurashi', 60)), all), null);
  eq('結界でふせいだ分は使わない', kaeriuchiAct('B', eff(act('B', 'kekkai', 50), act('A', 'yurashi', 60)), all), null);
  const rounds = [
    { n: 1, eff: [], targetsOf: all },
    { n: 2, eff: eff(act('A', 'yurashi', 10)), targetsOf: all },
    { n: 3, eff: eff(act('C', 'sakasa', 10)), targetsOf: all },
  ];
  const f = firstKaeriuchi('B', rounds);
  eq('1試合に1回だけ（2問目で使う）', [f.n, f.act.id], [2, 'yurashi']);
  eq('じゃまを受けていなければ残っている', firstKaeriuchi('B', rounds.slice(0, 1)), null);
  // かえってきた術は、もう返らない（A も返り討ちをセットしていても、自分の術は返せない）
  const one = eff(act('A', 'yurashi', 10));
  eq('かえってきた術はもう返らない', kaeriuchiAct('A', one, all), null);
}

// ---------- 居合・とどめ ----------
{
  const m = new RomajiMatcher('さくら');
  m.input('s');
  eq('居合：速い1文字目', [autoAfterHit(m, new Set(['iai']), { first: true, ms: NJ_RULES.iaiMs, wave: false }), m.typed.length], ['iai', 1 + NJ_RULES.iaiKeys]);
  const slow = new RomajiMatcher('さくら');
  slow.input('s');
  eq('居合：おそいと出ない', [autoAfterHit(slow, new Set(['iai']), { first: true, ms: NJ_RULES.iaiMs + 1, wave: false }), slow.typed.length], [null, 1]);
  const t = new RomajiMatcher('さくら'); // sakura
  while (t.rest.length > NJ_RULES.todomeKeys + 1) t.input(t.rest[0]);
  eq('とどめ：まだ早い', autoAfterHit(t, new Set(['todome']), { first: false, ms: 9999, wave: false }), null);
  t.input(t.rest[0]);
  eq('とどめ：大波を待つ', autoAfterHit(t, new Set(['todome']), { first: false, ms: 9999, wave: true }), null);
  eq('とどめ：打ち切る', [autoAfterHit(t, new Set(['todome']), { first: false, ms: 9999, wave: false }), t.done], ['todome', true]);
}

// ---------- あべこべ・長巻物：ぜんぶのことばが打ち切れるか ----------
{
  const parsed = parseWordsJson(JSON.parse(readFileSync(new URL('../public/words.json', import.meta.url), 'utf8')));
  const words = parsed.words || parsed;
  eq('ことばを読めた', words.length > 100, true);
  const canType = (kana) => {
    const m = new RomajiMatcher(kana);
    for (const c of toRomaji(kana)) if (!m.input(c)) return false;
    return m.done;
  };
  const kinds = {
    あべこべ: (w) => abekobeWord(w),
    長巻物: (w, n) => nagamakiWord(w, words, n),
    両方: (w, n) => wordForAll(w, [{ id: 'abekobe' }, { id: 'nagamaki' }], words, n),
    'あべこべ＋手裏剣': (w) => extendWord(abekobeWord(w)),
    'あべこべ＋ガマ': (w) => ({ kana: rengekiKana(abekobeWord(w).kana).kana }),
    修羅: (w) => joushaWord(w),
  };
  for (const [name, f] of Object.entries(kinds)) eq(`${name}：打てないことば`, words.filter((w, i) => !canType(f(w, (i % 9) + 1).kana)).map((w) => `${w.kana}→${f(w, 1).kana}`), []);
  eq('あべこべ：字の数は同じ', words.filter((w) => [...abekobeWord(w).kana].sort().join('') !== [...w.kana].sort().join('')).map((w) => w.kana), []);
  eq('あべこべ：例', ['りんご', 'がっこう', 'きゃべつ'].map((kana) => abekobeWord({ kana, text: kana }).kana), ['ごんり', 'うっこが', 'つべきゃ']);
  eq('長巻物：どの端末でも同じ', nagamakiWord(words[3], words, 5).kana, nagamakiWord({ ...words[3] }, [...words], 5).kana);
  eq('長巻物：長くなる', words.every((w, i) => nagamakiWord(w, words, i + 1).kana.length > w.kana.length), true);
}

// ---------- 点 ----------
{
  const none = new Set();
  eq('修羅は3点', winPoints(1, new Set(['shura']), false), 3);
  eq('長巻物は2点', winPoints(1, none, true), 2);
  eq('倍撃の2点は長巻物でも2点', winPoints(2, none, true), 2);
  eq('ふつうは1点', winPoints(1, none, false), 1);
  eq('隠し玉は0〜3点', [0, 0.3, 0.6, 0.99].map((r) => winPoints(1, new Set(['kakushidama']), true, () => r)), [0, 1, 2, 3]);
  eq('同盟の相手：いちばん点が少ない人', doumeiMateFor({ A: 0, B: 3, C: 1 }, 'A', ['A', 'B', 'C']), 'C');
  eq('同盟の相手：同点は先の人・自分は選ばない', doumeiMateFor({ A: 0, B: 1, C: 1 }, 'A', ['A', 'B', 'C']), 'B');
  const e = eff(act('A', 'doumei', 10, { target: 'C' }));
  eq('同盟：どちらが取っても相方', ['A', 'B', 'C'].map((u) => doumeiMates(e, u)), [['C'], [], ['A']]);
  eq('同盟は3人から', [canUseNinjutsu('doumei', 2).ok, canUseNinjutsu('doumei', 3).ok], [false, true]);
  const room = (rounds) => ({ meta: { target: 3 }, rounds });
  eq('延長：1点ふえる', goalOf(room({ r1: {}, r2: { nj: { A: { id: 'enchou', at: 5 } } } })), 4);
  eq('延長：2人なら2点', goalOf(room({ r1: { nj: { A: { id: 'enchou', at: 5 }, B: { id: 'enchou', at: 6 } } } })), 5);
  eq('延長：先に刀狩りされたらふえない', goalOf(room({ r1: { nj: { A: { id: 'enchou', at: 5 }, B: { id: 'katanagari', at: 1 } } } })), 3);
  eq('延長：運試しで出ても効く', goalOf(room({ r1: { nj: { A: { id: 'undameshi', sub: 'enchou', at: 5 } } } })), 4);
}

// ---------- 口寄せのたまご ----------
{
  let t = { n: 0, kind: null };
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(tamagoNote(t));
    t = growTamago(t, () => (i === 2 ? 0.5 : 0));
  }
  eq('3試合でかえって、そのあとは変わらない', [seen, t], [['あと3試合でかえる', 'あと2試合でかえる', 'あと1試合でかえる', 'タカがいっしょ'], { n: 4, kind: 'taka' }]);
  eq('どの動物も生まれる', [0, 0.4, 0.99].map((r) => growTamago({ n: 2, kind: null }, () => r).kind), Object.keys(TAMAGO_KINDS));
  eq('手伝うのは3問に1回', [1, 2, 3, 4, 5, 6].filter(tamagoHelps), [3, 6]);
}

// ---------- 部屋の点数（同盟・相打ち） ----------
{
  globalThis.location ??= { search: '?local', href: 'http://localhost/?local' };
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.sessionStorage ??= globalThis.localStorage;
  const { scoresOf } = await import('../src/online/room.js');
  const members = { A: { joinedAt: 1 }, B: { joinedAt: 2 }, C: { joinedAt: 3 } };
  const nj = { A: { id: 'doumei', at: 5, target: 'C' } };
  const s = (rounds) => scoresOf({ members, meta: { target: 3 }, rounds });
  eq('同盟：自分が取ると相方も1点', s({ r1: { nj, winner: { uid: 'A', pts: 1 } } }), { A: 1, B: 0, C: 1 });
  eq('同盟：相方が取ると自分も1点', s({ r1: { nj, winner: { uid: 'C', pts: 1 } } }), { A: 1, B: 0, C: 1 });
  eq('同盟：ほかの人が取ったら何もなし', s({ r1: { nj, winner: { uid: 'B', pts: 1 } } }), { A: 0, B: 1, C: 0 });
  eq('同盟：0点のときは相方も0点', s({ r1: { nj, winner: { uid: 'C', pts: 0 } } }), { A: 0, B: 0, C: 0 });
  eq('同盟：つぎの問題にはのこらない', s({ r1: { nj }, r2: { winner: { uid: 'A', pts: 1 } } }), { A: 1, B: 0, C: 0 });
}

// ---------- 大岩・阿吽（あけるまで打てない） ----------
{
  const keys = (gates, s) => [...s].map((c) => gateKey(gates, c));
  let g = addGate([], 'ooiwa');
  eq('大岩：どのキーでも8回でこわれる', [keys(g, 'aaZ-qkk').join(), gateKey(g, 'a'), g.length], ['hit,hit,hit,hit,hit,hit,hit', 'open', 0]);
  g = addGate([], 'aun');
  eq('阿吽：ちがうキーでは進まない', [keys(g, 'naux').join(), g[0].typed], ['miss,miss,hit,miss', 'u']);
  eq('阿吽：つづきから打てばあく', [gateKey(g, 'N'), g.length], ['open', 0]); // 大文字でもよい
  g = addGate(addGate([], 'aun'), 'ooiwa');
  eq('2つ重なったら大岩が先', g.map((x) => x.id), ['ooiwa', 'aun']);
  eq('岩をこわしてから門', [keys(g, 'uuuuuuuu').at(-1), g[0].id, g[0].typed, keys(g, 'un').join()], ['open', 'aun', '', 'hit,open']);
  g = addGate([], 'aun');
  gateKey(g, 'u');
  eq('門のとちゅうに岩がおくれて来ても、打てた分はのこる', addGate(g, 'ooiwa').map((x) => x.typed ?? x.left), [8, 'u']);
  eq('じゃま物は2つだけ', NINJUTSU.filter((j) => isGate(j.id)).map((j) => j.id), ['ooiwa', 'aun']);
  for (const id of ['ooiwa', 'aun']) {
    const e = eff(act('A', id, 100));
    const hit = (me, ev, passives = [], back = null) =>
      resolveHits(me, ev, { targetsOf: all, myPassives: new Set(passives), migawariLeft: true, kaeshiOf: (u) => (u === 'B' ? back : null) });
    eq(`${id}：相手ぜんいんにかかる・自分にはかからない`, [ids(hit('B', e).hits), ids(hit('C', e).hits), ids(hit('A', e).hits)], [[`A:${id}`], [`A:${id}`], []]);
    eq(`${id}：身代わりで消せる`, ids(hit('B', e, ['migawari']).hits), []);
    eq(`${id}：心眼はきかない（見えなくする術ではないから）`, ids(hit('B', e, ['shingan']).hits), [`A:${id}`]);
    eq(`${id}：結界でふせげる`, ids(hit('B', eff(act('B', 'kekkai', 50), act('A', id, 100))).hits), []);
    eq(`${id}：鏡で使った人にかえる`, ids(hit('A', eff(act('B', 'kagami', 50), act('A', id, 100))).hits), [`A:${id}`]);
    eq(`${id}：返り討ちで使った人にかえる`, ids(hit('A', e, [], kaeriuchiAct('B', e, all)).hits), [`A:${id}`]);
  }
  eq('じゃま術は16個（えらぶ画面の8マス×2段）', NINJUTSU.filter((j) => j.cat === 'jama').length, 16);
}

// 画面のコードが呼んでいる音が、ぜんぶ sfx.js にあるか（ない名前を呼ぶと、その場で打てなくなる）
{
  const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  const body = read('audio/sfx.js').split('export const sfx = {')[1];
  const has = new Set([...body.matchAll(/^  (\w+)\(/gm)].map((m) => m[1]));
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map((p) => p.replace(/\\/g, '/')).filter((p) => p.endsWith('.js'));
  const missing = files.flatMap((p) => [...read(p).matchAll(/\bsfx\.(\w+)\(/g)].filter((m) => !has.has(m[1])).map((m) => `${p}:${m[1]}`));
  eq('ない音を呼んでいない', [has.size > 10, missing], [true, []]);
}

console.log(fail === 0 ? `OK（忍術${NINJUTSU.length}個・追加した14個のルール）` : `${fail} 件 NG`);
process.exit(fail ? 1 : 0);
