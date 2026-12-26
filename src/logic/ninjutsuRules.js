// 忍術（自分でセットする術）の決まりごと。画面に依存しない。
// 術どうしがぶつかったときの判定は clash.js。
import { PUBLIC_NINJAS } from '../data/ninjas.js';
import { getNinjutsu } from '../data/ninjutsu.js';
import { canUseJutsu } from './jutsu.js';

export const NJ_RULES = {
  shunsokuKeys: 3, // 瞬足：最初の3文字（ローマ字）を自動で打つ
  todomeKeys: 2, // とどめ：のこりがこの文字数になったら、自動で打ち切る
  iaiMs: 1000, // 居合：開いてからこの時間のうちに1文字目を打てたら
  iaiKeys: 3, // 居合：つづきのこの文字数を自動で打つ
  smokeMs: 1500, // 煙玉
  wobbleMs: 2000, // 揺らし
  fakeMs: 500, // 分身
  flipMs: 1000, // 逆さ
  makibishiMs: 500, // まきびし：最初のミスで止まる時間
  kagenuiMs: 1000, // 影縫い：1位の人だけおそく見える
  inazumaMs: 700, // 稲妻：相手ぜんいんが、最初の0.7秒 しびれて打てない
  akebonoMs: 4000, // あけぼの：相手ぜんいんの ことばが 2秒かけて白くかすみ、4秒でもどる（白くなる速さは style.css の akebono）
  kakurenboMs: 4000, // かくれんぼ：相手ぜんいんの ことばが 4秒間 出たり かくれたり（出かくれの間かくは style.css の @keyframes kakurenbo）
  nekoMs: 2600, // 忍びネコ：ネコが横切り終わるまで（動きは style.css の nekoWalk）
  nozokiMs: 3000, // のぞき穴：つぎに打つ2文字しか見えない時間
  ooiwaKeys: 4, // 大岩：こわすまでに たたく回数（どのキーでもよい）。2026-12-26 ゆぐ：iPad でためして 8回→4回
  aunKeys: 'un', // 阿吽：門をあけることば（「うん」）
  gateGraceMs: 600, // 大岩・阿吽：あいたすぐあとは、いきおいで打ちすぎたキーを ミスにしない
  aunExtraMs: 250, // 阿吽：「unn」と打つ子もいるので、あいてからこの時間の n は1回だけ すてる
  gateLateMs: 1500, // 大岩・阿吽：おくれて届いたとき、開いてからこの時間をすぎていたら かけない
  shuraPts: 3, // 修羅：取れたときの点
  nagamakiPts: 2, // 長巻物：取った人の点
  nagamakiMaxKana: 7, // 長巻物：つなげることばは、この文字数まで
  aiuchiRate: 0.5, // 相打ち：これだけ打てていたら、取った人の点を0にする
  nidanGraceMs: 3000, // 二段構え：だれかが取ったあと、打ち切るのを待つ時間
};

// 使える発動型の忍術（6-3 で全部そろった）
export const NJ_READY = new Set([
  'shunsoku', 'suketto', 'yokoku', 'shoryaku', 'nidan', 'kakushidama', 'todome', 'iai', 'shura',
  'kekkai', 'kagami', 'aiuchi',
  'kemuridama', 'makibishi', 'yurashi', 'bunshin', 'sakasa', 'shuriken', 'kagenui', 'gozaru', 'jousha', 'inazuma', 'akebono', 'kakurenbo', 'shinobineko', 'nozokiana', 'ooiwa', 'aun',
  'abekobe', 'nagamaki', 'enchou', 'doumei',
  'konoha', 'undameshi', 'shinobiashi', 'fuin', 'utsushimi', 'katanagari',
]);

// 常時型（セットしておくだけ）
export const NJ_PASSIVE = new Set(['tatsujin', 'migawari', 'kaeriuchi', 'shingan', 'nintai', 'kishikaisei', 'rengeki', 'manekineko', 'tamago']);

// 常時型の数
export const PASSIVE_RULES = {
  tatsujinWins: 3, // 達人：ノーミスで3問取るたびに +1点
  nintaiLosses: 3, // 忍耐：3問つづけて取られたら、つぎの問題が2秒早く見える
  rengekiWins: 3, // 連撃：3問つづけて取ったら、つぎの問題が1文字少ない
  tamagoGames: 3, // 口寄せのたまご：セットして この回数だけ試合を終えると、かえる
  tamagoEvery: 3, // かえった動物は、この問題数ごとに手伝う（3問目・6問目…）
  tamagoInuKeys: 2, // 犬：最初のこの文字数を打ってくれる
};

/** 忍者の術を1試合に何回使えるか（二刀流なら2回） */
export function ninjaJutsuLimit(ninjutsuId) {
  return ninjutsuId === 'nitoryu' ? 2 : 1;
}

const SMALL = new Set([...'ぁぃぅぇぉゃゅょゎ']);
/** 起死回生の術：問題が少し短くなる（うしろを4分の1ほど） */
export function kishikaiseiKana(kana) {
  const n = kana.length;
  if (n <= 3) return { kana, cut: '' };
  let keep = n - Math.max(1, Math.floor(n / 4));
  while (keep < n && SMALL.has(kana[keep])) keep++;
  if (keep < n && kana[keep - 1] === 'っ') keep++;
  if (keep >= n) return { kana, cut: '' };
  return { kana: kana.slice(0, keep), cut: kana.slice(keep) };
}

/** 連撃の術：問題が1文字少なくなる */
export function rengekiKana(kana) {
  if (kana.length <= 2) return { kana, cut: '' };
  const keep = kana.length - 1;
  if (kana[keep - 1] === 'っ') return { kana, cut: '' }; // 「っ」で終わってしまうときはそのまま
  return { kana: kana.slice(0, keep), cut: kana.slice(keep) };
}

// 相手の画面・打ち方にかかる忍術（じゃま）
export const NJ_ATTACK = new Set(['kemuridama', 'makibishi', 'yurashi', 'bunshin', 'sakasa', 'gozaru', 'inazuma', 'akebono', 'kakurenbo', 'shinobineko', 'nozokiana', 'ooiwa', 'aun']);

// ---------- 大岩・阿吽：巻物をふさぐ「じゃま物」。あけるまで問題を打てない ----------
const GATES = ['ooiwa', 'aun']; // 2つ重なったら、この順にかたづける（大岩が手前）
export const isGate = (id) => GATES.includes(id);

/** じゃま物を1つ足した、新しい列を返す */
export function addGate(gates, id) {
  const g = id === 'ooiwa' ? { id, left: NJ_RULES.ooiwaKeys } : { id, typed: '' };
  return [...gates, g].sort((a, b) => GATES.indexOf(a.id) - GATES.indexOf(b.id));
}

/**
 * いちばん手前のじゃま物に、キーを1つ打つ（あいたら列から取りのぞく）
 * @returns {'hit'|'open'|'miss'} hit＝進んだ／open＝あいた／miss＝ちがうキー（何も進まない）
 */
export function gateKey(gates, char) {
  const g = gates[0];
  if (g.id === 'ooiwa') g.left--;
  else if (char.toLowerCase() === NJ_RULES.aunKeys[g.typed.length]) g.typed += char.toLowerCase();
  else return 'miss';
  if (g.id === 'ooiwa' ? g.left > 0 : g.typed.length < NJ_RULES.aunKeys.length) return 'hit';
  gates.shift();
  return 'open';
}

/**
 * いまその忍術を発動できるか
 * @param {number} [players] 対戦している人数（同盟は3人以上）
 * @returns {{ok:boolean, why?:string}}
 */
export function canUseNinjutsu(id, players = 9) {
  const j = getNinjutsu(id);
  if (!j) return { ok: false, why: '' };
  if (j.type === 'passive') return { ok: false, why: 'セットしておくだけで効く術' };
  if (j.type === 'special') return { ok: false, why: '忍者の術を2回使える' };
  if (!NJ_READY.has(id)) return { ok: false, why: 'じゅんび中' };
  if (id === 'doumei' && players < 3) return { ok: false, why: '3人以上の対戦で使える術' };
  return { ok: true };
}

/**
 * 居合・とどめの術：正しく打てたすぐあとに、つづきを自動で打つ
 * @param {Set<string>} ids 自分に効いている術
 * @param {{first:boolean, ms:number, wave:boolean}} o
 *   first＝この問題で自分が打った最初の1文字、ms＝開いてからの時間、wave＝大波がまだ来ていない（先に流されるので、とどめは待つ）
 * @returns {'iai'|'todome'|null} 出た術
 */
export function autoAfterHit(matcher, ids, { first, ms, wave }) {
  if (ids.has('iai') && first && ms <= NJ_RULES.iaiMs && matcher.autoType(NJ_RULES.iaiKeys)) return 'iai';
  if (ids.has('todome') && !wave && matcher.rest.length <= NJ_RULES.todomeKeys && matcher.autoType(NJ_RULES.todomeKeys)) return 'todome';
  return null;
}

/** 省略の術：「っ」と「ー」を打たなくていい */
export function shoryakuKana(kana) {
  const out = kana.replace(/[っー]/g, '');
  return out.length ? out : kana;
}

/** 盛者必衰の術：ことばを2回つづけて打つ */
export function joushaWord(word) {
  return { ...word, text: `${word.text}　${word.text}`, kana: `${word.kana}${word.kana}` };
}

/**
 * あべこべの術：ことばを後ろから打つ（漢字はそのまま、読みだけひっくり返す）
 * 小さい字と「ー」は前の字、「っ」は次の字とくっつけたまま動かす（きゃべつ→つべきゃ、らっぱ→っぱら）
 */
export function abekobeWord(word) {
  const units = [];
  let head = ''; // 「っ」は次の字の前につけておく
  for (const c of word.kana) {
    if (c === 'っ') head += c;
    else if (units.length && !head && (SMALL.has(c) || c === 'ー')) units[units.length - 1] += c;
    else {
      units.push(head + c);
      head = '';
    }
  }
  if (head) units.push(head);
  return { ...word, kana: units.reverse().join(''), note: `${word.note ? `${word.note}　` : ''}あべこべ！後ろから打とう` };
}

/**
 * 長巻物の術：もう1つことばをつなげる。
 * どの端末でも同じことばになるように、問題の番号とことばから計算で決める
 */
export function nagamakiWord(word, words, n) {
  const pool = words.filter((w) => w.kana !== word.kana && w.kana.length <= NJ_RULES.nagamakiMaxKana);
  if (!pool.length) return word;
  let h = 7 + n * 131;
  for (const c of word.kana) h = (h * 31 + c.codePointAt(0)) % 1000003;
  const add = pool[h % pool.length];
  return { ...word, text: `${word.text}　${add.text}`, kana: `${word.kana}${add.kana}`, note: `長巻物！取ったら${NJ_RULES.nagamakiPts}点` };
}

/** 全員のことばが変わる術（長巻物・あべこべ）をかける。eff＝この問題で効いている術 */
export function wordForAll(word, eff, words, n) {
  let w = word;
  if (eff.some((a) => a.id === 'nagamaki')) w = nagamakiWord(w, words, n);
  if (eff.some((a) => a.id === 'abekobe')) w = abekobeWord(w);
  return w;
}

/**
 * その問題を取ったときの点（鉄壁・相打ちで0になる前）
 * @param {number} base 忍者の術で決まった点（倍撃・満開など。なければ1）
 * @param {Set<string>} ids 取った人に効いている術
 * @param {boolean} nagamaki 長巻物が出ている
 */
export function winPoints(base, ids, nagamaki, rng = Math.random) {
  if (ids.has('kakushidama')) return kakushidamaPoints(rng);
  if (ids.has('shura')) return Math.max(base, NJ_RULES.shuraPts);
  return nagamaki && base === 1 ? NJ_RULES.nagamakiPts : base;
}

/** 同盟の術：手を組む相手（自分いがいで、いちばん点が少ない人。同点なら先にならんでいる人） */
export function doumeiMateFor(scores, userId, order) {
  let mate = null;
  for (const id of order) {
    if (id === userId) continue;
    if (mate === null || (scores[id] || 0) < (scores[mate] || 0)) mate = id;
  }
  return mate;
}

/** 口寄せのたまごから生まれる動物 */
export const TAMAGO_KINDS = {
  inu: { name: '忍犬', help: '最初の2文字を打ってくれる' },
  taka: { name: 'タカ', help: '1文字目を先に教えてくれる' },
  gama: { name: 'ガマ', help: 'ことばを1文字へらしてくれる' },
};
/** たまごの育ち具合を短い文で（t＝{ n:終えた試合の数, kind:生まれた動物 }） */
export const tamagoNote = (t) => (t.kind ? `${TAMAGO_KINDS[t.kind].name}がいっしょ` : `あと${PASSIVE_RULES.tamagoGames - t.n}試合でかえる`);
/** 試合を1つ終えたあとの、たまごのようす。3試合で犬・タカ・ガマのどれかが生まれる */
export function growTamago(t, rng = Math.random) {
  const n = t.n + 1;
  const kinds = Object.keys(TAMAGO_KINDS);
  return { n, kind: t.kind || (n >= PASSIVE_RULES.tamagoGames ? kinds[Math.floor(rng() * kinds.length)] : null) };
}
/** 動物が手伝う問題か（3問目・6問目…） */
export const tamagoHelps = (n) => n > 0 && n % PASSIVE_RULES.tamagoEvery === 0;

/** ござるの術：問題の最後に「ござる」がつく */
export function gozaruWord(word) {
  return { ...word, text: `${word.text}ござる`, kana: `${word.kana}ござる` };
}

const EXTRA = [...'あいうえお'];
/** 手裏剣の術：問題が1文字増える */
export function extendWord(word, rng = Math.random) {
  const c = EXTRA[Math.floor(rng() * EXTRA.length)];
  return { ...word, text: `${word.text}${c}`, kana: `${word.kana}${c}` };
}

/** 隠し玉の術：取ったときの得点 0〜3 */
export function kakushidamaPoints(rng = Math.random) {
  return Math.floor(rng() * 4);
}

/** 運試しの術：忍者みんなの術からランダム（逆転の術は負けているときだけ候補。かくし忍者の術は出ない） */
export function undameshiPick(myScore, bestOther, rng = Math.random) {
  const ids = PUBLIC_NINJAS.map((n) => n.jutsu).filter((id) => canUseJutsu(id, myScore, bestOther).ok);
  return ids[Math.floor(rng() * ids.length)];
}

/** 影縫い・盛者必衰の術がかかる人：使った人以外で、いちばん点が多い人（同点なら全員） */
export function kagenuiTargets(scores, userId, order) {
  const others = order.filter((id) => id !== userId);
  if (!others.length) return [];
  const max = Math.max(...others.map((id) => scores[id] || 0));
  return others.filter((id) => (scores[id] || 0) === max);
}

/** 分身の術で見せるニセの問題 */
export function fakeWordFor(word, words, rng = Math.random) {
  const pool = words.filter((w) => w.kana !== word.kana);
  return pool[Math.floor(rng() * pool.length)] || word;
}
