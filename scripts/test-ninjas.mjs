// 新しい4人の忍者のテスト（点数・仲間になる条件・術のぶつかり）: node scripts/test-ninjas.mjs
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) };
// 前からいる子の保存データ（online がない・かくれ忍者は 20人）
store['hayauchi.save'] = JSON.stringify({ v: 1, profile: { name: 'はやて', ninja: 'kaze' }, ninjas: ['kaze'], midare: { best: { count: 20, miss: 1 } } });

const save = await import('../src/progress/save.js');
const { NINJAS, ninjaJutsuPoints } = await import('../src/data/ninjas.js');
const { scoresOf, isMankaiMiss } = await import('../src/online/room.js');
const { RomajiMatcher, chunkCandidates, toRomaji } = await import('../src/logic/romaji.js');
const { readFileSync } = await import('node:fs');
const { effectiveActs, resolveHits } = await import('../src/logic/clash.js');

let fail = 0;
const eq = (name, got, want) => {
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g !== w) {
    fail++;
    console.log(`NG ${name}: ${g} ≠ ${w}`);
  }
};

eq('忍者は13人・IDも術もかぶらない', [NINJAS.length, new Set(NINJAS.map((n) => n.id)).size, new Set(NINJAS.map((n) => n.jutsu)).size], [13, 13, 13]);
eq('IDは20文字まで（Firebase のルール）', NINJAS.every((n) => n.id.length <= 20 && n.jutsu.length <= 20), true);

// 点数
const pts = (mine, miss, others = []) => {
  const p = ninjaJutsuPoints(new Set(mine), new Set(others), miss);
  return [p.pts, p.gift]; // [取った人, ほかの人]
};
eq('点数', [pts([], 0), pts(['bageki'], 2), pts(['ryujin'], 0), pts([undefined], 0, [undefined])], [[1, 0], [2, 0], [2, 0], [1, 0]]);
eq('満開：ミスなし・ミスあり・取られた', [pts(['mankai'], 0), pts(['mankai'], 1), pts([], 3, ['mankai'])], [[3, 0], [1, 1], [2, 0]]);
eq('満開：倍撃に取られても2点・満開どうし', [pts(['bageki'], 0, ['mankai']), pts(['mankai'], 0, ['mankai']), pts(['mankai'], 2, ['mankai'])], [[2, 0], [3, 0], [2, 1]]);

// みんなでたいせんの点の合計（満開のミスは、ほかの人ぜんいんに1点。鉄壁は0点のまま）
const members = { A: { joinedAt: 1 }, B: { joinedAt: 2 }, C: { joinedAt: 3 } };
const total = (...ws) => scoresOf({ members, rounds: Object.fromEntries(ws.map((w, i) => [`r${i + 1}`, { winner: w }])) });
eq('満開のミスの合計', total({ uid: 'A', pts: 1, wall: 'A' }, { uid: 'B', pts: 2 }), { A: 1, B: 3, C: 1 });
eq('鉄壁の合計', total({ uid: 'A', pts: 0, wall: 'B' }, { skip: true }), { A: 0, B: 0, C: 0 });
eq('満開のしるし', [isMankaiMiss({ uid: 'A', wall: 'A' }), isMankaiMiss({ uid: 'A', wall: 'B' }), isMankaiMiss({ skip: true }), isMankaiMiss(null)], [true, false, false, false]);

// 式神の術：うしろから1文字ずつ打つ。前から打った分と出会ったら終わり
{
  const m = new RomajiMatcher('さくら');
  eq('式神はうしろから', [m.typeTail(), m.typeTail(), m.typeTail()], ['a', 'r', 'u']);
  eq('とちゅう', [m.rest, m.tailText, m.kanaTail, m.done], ['sak', 'ura', 1, false]);
  eq('自分は前から', [...'sak'].map((c) => m.input(c)), [true, true, true]);
  eq('出会ったら終わり', [m.done, m.typed + m.tailText, m.input('u'), m.typeTail()], [true, 'sakura', false, '']);
  const all = new RomajiMatcher('ほし');
  let n = 0;
  while (!all.done && n < 20) all.typeTail(), n++;
  eq('式神だけでも打ち切れる', [n, all.tailText], [5, 'hoshi'].map((v, i) => (i ? toRomaji('ほし') : toRomaji('ほし').length)));
}
// ことばぜんぶで、式神が何文字打っても こわれない（つづりのちがう打ち方・ん・っ も）
const words = JSON.parse(readFileSync(new URL('../public/words.json', import.meta.url), 'utf8'));
const kanas = [...new Set([...JSON.stringify(words).matchAll(/"([ぁ-ゔー]{2,})"/g)].map((x) => x[1])), 'しんぶん', 'きって', 'まっちゃ', 'ちゃわん', 'じゅんび', 'こんにちは'];
let bad = 0;
for (const k of kanas) {
  const len = toRomaji(k).length;
  for (let t = 1; t < len; t++) {
    for (const alt of [0, 1, 2]) {
      const m = new RomajiMatcher(k);
      for (let i = 0; i < t; i++) m.typeTail();
      let guard = 0;
      while (!m.done && guard++ < 60) {
        // お手本と、その音のべつの打ち方を まぜて打つ
        const c = chunkCandidates(k, m.pos)[0];
        const keys = m.buf ? '' : c.romas[alt % c.romas.length];
        if (keys) for (const ch of keys) { if (m.done) break; if (!m.input(ch)) { bad++; break; } }
        else if (!m.input(m.rest[0])) { bad++; break; }
      }
      if (!m.done || m.rest !== '') bad++;
    }
  }
}
eq(`式神とことばぜんぶ（${kanas.length}こ）`, [bad, kanas.length > 300], [0, true]);

// 仲間になる条件
const claim = () => save.claimNinjas().map((n) => n.id);
eq('前からの記録で きつねが仲間に', claim(), ['kitsune']);
eq('2回目は出ない', claim(), []);
save.recordInazumaDuel(2, true);
save.recordInazumaDuel(3, false);
eq('Lv2の勝ち・Lv3の負けでは まだ', claim(), []);
save.recordInazumaDuel(3, true);
eq('Lv3に勝つと水', claim(), ['mizu']);
save.recordMakura(90000, 3);
eq('枕草子を打ち切ると桜', claim(), ['sakura']);
save.recordOnlineMatch(2);
save.recordInazumaRoom(1);
save.recordMidareRoom(3);
save.recordOnlineMatch(4);
eq('4回では まだ', claim(), []);
save.recordOnlineMatch(1);
eq('5回で紙', claim(), ['kami']);
eq('保存されている', JSON.parse(store['hayauchi.save']).ninjas, ['kaze', 'honoo', 'kaminari', 'tetsu', 'kitsune', 'mizu', 'sakura', 'kami'].filter((id) => save.hasNinja(id)).sort((a, b) => save.getSave().ninjas.indexOf(a) - save.getSave().ninjas.indexOf(b)));

// 化かし・大波は 相手にだけかかる／心眼は化かしだけ ふせぐ
const all = (a) => ['A', 'B', 'C'].filter((u) => u !== a.uid);
for (const id of ['bakashi', 'oonami']) {
  const { eff } = effectiveActs([{ uid: 'A', id, at: 100 }]);
  const hit = (me, passives = []) => resolveHits(me, eff, { targetsOf: all, myPassives: new Set(passives) }).hits.map((a) => a.id);
  eq(`${id} が相手にかかる`, [hit('B'), hit('A')], [[id], []]);
  eq(`${id} と心眼`, hit('B', ['shingan']), id === 'bakashi' ? [] : [id]);
}

console.log(fail ? `NG ${fail}件` : 'OK（忍者13人・点数・式神・仲間になる条件・化かしと大波）');
process.exit(fail ? 1 : 0);
