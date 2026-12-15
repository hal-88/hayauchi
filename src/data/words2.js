// かくれ忍者をうて！用：ひらがな2文字のことば（先生が足したり消したりできる。ひらがな2文字・「ん」と小さい字なし）
import { chunkCandidates } from '../logic/romaji.js';

const LIST = `
あめ あさ あし あき あお あか あな あり あじ
いぬ いす いし いけ いえ いと いろ いか いも
うみ うし うま うた うで えき えだ えび おに おと おか おび
かさ かに かお かぎ かぜ かみ かめ かわ かべ かば
きた きく きり きず くも くつ くち くさ くり くま くし くに
こめ こま こえ こい こと
さる さら さけ さめ さか しお しか しま しろ した
すし すな すみ すず せみ せき そら そと そば
たこ たね たき たに たま たけ たて ちず ちち
つき つめ つる つの つち つえ てら てつ とり とら とし とげ
なつ なし なみ なべ なす にじ にく にわ ぬの ねこ ねつ ねぎ のり のど
はな はし はる はこ はね はた ひと ひる ひも ひげ
ふね ふゆ ふえ ふた ふく へや へび ほし ほね
まち まど まめ まつ みず みみ みち みせ むし むら むね もり もち もも
やま やね やぎ ゆき ゆめ ゆび よる よこ
りす りか わに わし わた
がけ ごま ぞう どろ ばら ぶた べに ぼう
`;

/** そのことばの「最初に打てるキー」ぜんぶ（か＝k,c／し＝s,c／ふ＝h,f など） */
export function firstKeys(kana) {
  const set = new Set();
  for (const c of chunkCandidates(kana, 0)) for (const r of c.romas) set.add(r[0]);
  return set;
}

export const WORDS2 = [...new Set(LIST.split(/\s+/).filter(Boolean))].map((kana) => ({ kana, keys: firstKeys(kana) }));

// ---------- みんなで対戦用 ----------
// 4つの場所に「最初のキーがぜったいにかぶらない」4つのグループをわりあてる。
// こうすると、だれが いつ たおしても、場所ごとの ことばの順番が 合図の数（seed）だけで決まる
// → ホストが敵を出さなくても、全員の画面に同じ敵が出る（ホストの通信がきれても止まらない）
const GROUPS = ['aiueoyw', 'kstcq', 'nhf', 'mrgzjdbp']; // い＝i,y・う＝u,w でも打てるので、や行・わ行は あ行と同じグループ

function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 場所ごとの ことばの順番（4本）。同じ seed なら、どの端末でも同じ */
export function roomSequences(seed) {
  const rng = rngOf(seed);
  const pools = GROUPS.map((g) => WORDS2.filter((w) => [...w.keys].every((k) => g.includes(k))));
  return shuffle(pools, rng).map((p) => shuffle(p.slice(), rng));
}

/**
 * つぎに出すことばを1つえらぶ。
 * 画面にいる ことば（onScreen）と「最初のキー」がかぶらないものだけ（どの敵をねらったかが1キー目で決まるように）。
 * recent＝さいきん出たことば（つづけて同じのが出ないように）
 */
export function pickWord2(onScreen, recent = [], rng = Math.random) {
  const used = new Set();
  for (const w of onScreen) for (const k of w.keys) used.add(k);
  const free = (w) => ![...w.keys].some((k) => used.has(k));
  let pool = WORDS2.filter((w) => free(w) && !recent.includes(w.kana));
  if (!pool.length) pool = WORDS2.filter(free);
  return pool[Math.floor(rng() * pool.length)];
}
