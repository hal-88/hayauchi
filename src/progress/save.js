// 記録はこの端末のブラウザ（localStorage）にだけ保存する
import { NINJAS, STARTER_IDS } from '../data/ninjas.js';
import { CPU_LEVELS } from '../logic/cpu.js';
import { ALL_ITEMS, DEFAULT_ITEMS, itemKey, REWARDS } from '../data/rewards.js';
import { NINJUTSU, GACHA_NINJUTSU, NINJUTSU_STARTERS, SCROLL_RULES, getNinjutsu } from '../data/ninjutsu.js';
import { growTamago, TAMAGO_KINDS } from '../logic/ninjutsuRules.js';

const KEY = 'hayauchi.save';
const listeners = new Set();

function fresh() {
  return {
    v: 1,
    profile: null, // { name, ninja, ninjutsu }
    ninjas: [...STARTER_IDS],
    ninjutsu: [...NINJUTSU_STARTERS], // 覚えた忍術
    scrolls: 0, // 巻物（忍術を覚えるのに使う）
    items: [...DEFAULT_ITEMS],
    equip: { color: 'base', costume: 'none', bg: 'yoru', sound: 'pop', effect: 'spark' },
    cpu: { wins: {}, losses: {} },
    solo: { bestMs: null },
    sixty: { best: null }, // 60秒チャレンジの自己ベスト { words, keys }
    makura: { best: null }, // 枕草子チャレンジの自己ベスト { ms, miss }（ms はミスの +0.5秒こみ）
    midare: { best: null }, // かくれ忍者をうて！の自己ベスト { count, miss }
    online: { played: 0 }, // みんなでたいせんを最後まで遊んだ回数（2026-12-25 から数えている）
    inazuma: { best: null, wins: {} }, // イナズマ決戦：best＝5回の合計の自己ベスト { ms, miss }（ms は +0.5秒こみ）、wins＝CPU決闘で勝った数（Lvごと）
    tamago: { n: 0, kind: null }, // 口寄せのたまご（忍術）：セットして終えた試合の数と、生まれた動物
  };
}

let data = fresh();
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (raw && raw.v === 1) {
    const f = fresh();
    data = {
      ...f,
      ...raw,
      equip: { ...f.equip, ...raw.equip },
      cpu: { wins: { ...raw.cpu?.wins }, losses: { ...raw.cpu?.losses } },
      solo: { ...f.solo, ...raw.solo },
      sixty: { ...f.sixty, ...raw.sixty },
      makura: { ...f.makura, ...raw.makura },
      midare: { ...f.midare, ...raw.midare },
      online: { ...f.online, ...raw.online },
      inazuma: { ...f.inazuma, ...raw.inazuma },
      tamago: { n: Number.isFinite(raw.tamago?.n) ? raw.tamago.n : 0, kind: TAMAGO_KINDS[raw.tamago?.kind] ? raw.tamago.kind : null },
      ninjas: [...new Set([...f.ninjas, ...(raw.ninjas || [])])],
      items: [...new Set([...f.items, ...(raw.items || [])])],
      ninjutsu: [...new Set([...f.ninjutsu, ...(raw.ninjutsu || [])])],
      scrolls: Number.isFinite(raw.scrolls) ? raw.scrolls : 0,
    };
  }
} catch {
  /* こわれていたら最初から */
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 保存できない環境でも遊べる */
  }
  listeners.forEach((fn) => fn(data));
}

/** 保存内容が変わったら呼ばれる（ヘッダーや背景の更新用） */
export function onSaveChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const getSave = () => data;
export const getProfile = () => data.profile;
export const getEquip = () => data.equip;

export function setProfile(name, ninja) {
  data.profile = { ninjutsu: NINJUTSU_STARTERS[0], ...data.profile, name, ninja };
  persist();
}

// ---------- 忍術と巻物 ----------
export const hasNinjutsu = (id) => data.ninjutsu.includes(id);
export const getScrolls = () => data.scrolls;
/** セットしている忍術のID */
export const getMyNinjutsu = () => (data.profile?.ninjutsu && hasNinjutsu(data.profile.ninjutsu) ? data.profile.ninjutsu : NINJUTSU_STARTERS[0]);

/** 口寄せのたまご { n, kind }（kind は生まれるまで null） */
export const getTamago = () => data.tamago;
/** たまごをセットして試合を終えた：1つ育つ（保存は呼んだ側で） */
function raiseTamago() {
  if (getMyNinjutsu() === 'tamago') data.tamago = growTamago(data.tamago);
}

/** 特別な忍術を授かる（もう覚えていたら何もしない）。新しく覚えたら true */
export function grantNinjutsu(id) {
  if (!getNinjutsu(id) || hasNinjutsu(id)) return false;
  data.ninjutsu.push(id);
  persist();
  return true;
}

export function setNinjutsu(id) {
  if (!data.profile || !hasNinjutsu(id)) return;
  data.profile.ninjutsu = id;
  persist();
}

function addScrolls(n) {
  data.scrolls = Math.max(0, data.scrolls + n);
}

/**
 * 忍術を覚える（ガチャ）。巻物5本を使う。★60%・★★30%・★★★10%。覚えていた術なら巻物2本もどる
 * @returns {null | {id, rank, dup:boolean}} 巻物が足りなければ null
 */
export function learnNinjutsu(rng = Math.random) {
  if (data.scrolls < SCROLL_RULES.learnCost) return null;
  addScrolls(-SCROLL_RULES.learnCost);
  const r = rng();
  const [p1, p2] = SCROLL_RULES.rates;
  const rank = r < p1 ? 1 : r < p1 + p2 ? 2 : 3;
  const pool = GACHA_NINJUTSU.filter((j) => j.rank === rank);
  const pick = pool[Math.floor(rng() * pool.length)];
  const dup = hasNinjutsu(pick.id);
  if (dup) addScrolls(SCROLL_RULES.dupRefund);
  else data.ninjutsu.push(pick.id);
  persist();
  return { id: pick.id, rank, dup };
}

/** 10連：巻物50本で10回。★★以上が1つ確定（10回とも★なら、最後を★★にする）。もどり値は1回ずつの結果の配列 */
export function learnNinjutsu10(rng = Math.random) {
  const { learn10Cost: cost, learn10Count: n, learn10Min: min, rates, dupRefund } = SCROLL_RULES;
  if (data.scrolls < cost) return null;
  addScrolls(-cost);
  const [p1, p2] = rates;
  const ranks = Array.from({ length: n }, () => {
    const r = rng();
    return r < p1 ? 1 : r < p1 + p2 ? 2 : 3;
  });
  if (Math.max(...ranks) < min) ranks[n - 1] = min;
  const out = ranks.map((rank) => {
    const pool = GACHA_NINJUTSU.filter((j) => j.rank === rank);
    const pick = pool[Math.floor(rng() * pool.length)];
    const dup = hasNinjutsu(pick.id);
    if (dup) addScrolls(dupRefund);
    else data.ninjutsu.push(pick.id);
    return { id: pick.id, rank, dup };
  });
  persist();
  return out;
}

/** みんなで対戦の巻物（参加＋1位ボーナス＋招き猫） */
export function recordOnlineMatch(rank) {
  let n = SCROLL_RULES.join;
  if (rank === 1) {
    n += SCROLL_RULES.onlineWin;
    if (getMyNinjutsu() === 'manekineko') n += SCROLL_RULES.manekiWin;
  }
  addScrolls(n);
  data.online.played++; // 紙の忍の条件（イナズマ決戦・かくれ忍者の部屋でも数える）
  raiseTamago();
  persist();
  return n;
}

/** イナズマ決戦の部屋の決闘の巻物（参加1本＋1位で2本） */
export function recordInazumaRoom(rank) {
  const n = SCROLL_RULES.inazumaJoin + (rank === 1 ? SCROLL_RULES.inazumaRoomWin : 0);
  addScrolls(n);
  data.online.played++;
  persist();
  return n;
}

export const hasNinja = (id) => data.ninjas.includes(id);

// CPU戦いがいで仲間になる忍者の条件（ninjas.js の unlock）
const MET = {
  makura: () => !!data.makura.best,
  midare: (n) => (data.midare.best?.count || 0) >= n,
  inazuma: (lv) => inazumaWins(lv) > 0,
  online: (n) => data.online.played >= n,
};
/** 条件をみたした忍者を仲間にして、新しく仲間になった忍者を返す */
export function claimNinjas() {
  const joined = NINJAS.filter((n) => n.unlock && !hasNinja(n.id) && MET[n.unlock.by](n.unlock.n));
  if (joined.length) {
    data.ninjas.push(...joined.map((n) => n.id));
    persist();
  }
  return joined;
}
export const hasItem = (kind, id) => data.items.includes(itemKey(kind, id));

export function equip(kind, id) {
  if (!hasItem(kind, id)) return;
  data.equip[kind] = id;
  persist();
}

export function cpuWins(level) {
  return data.cpu.wins[level] || 0;
}

/** そのLvを CPU戦でえらべるか（かくしレベルは、手前のLvに勝つと出てくる） */
export function levelOpen(level) {
  const L = CPU_LEVELS[level - 1];
  if (!L) return false;
  // 手前のLvに勝った記録があるか、そのLvの忍者がもう仲間なら出す
  return !L.after || cpuWins(L.after) > 0 || NINJAS.some((n) => n.unlockLevel === L.after && hasNinja(n.id));
}

/** 画面に出していい忍者（かくし忍者は、出てくるLvがえらべるようになるか、仲間になるまで出さない） */
export function visibleNinjas() {
  return NINJAS.filter((n) => !n.secret || hasNinja(n.id) || levelOpen(n.unlockLevel));
}

/**
 * CPU戦の結果を記録して、巻物とごほうびを決める。
 * 巻物：参加で2本、勝つと＋Lvの数（招き猫の術ならさらに＋2）。
 * ごほうび：Lv2〜7にはじめて勝つ→その忍者が仲間に。それ以外の勝ち→持っていない見た目のごほうびをランダムで1つ。
 * @returns {{scrolls:number, reward: null | {type:'ninja', id} | {type:'item', kind, id} | {type:'complete'}}}
 */
export function recordCpuMatch(level, win, rng = Math.random) {
  const box = win ? data.cpu.wins : data.cpu.losses;
  const before = box[level] || 0;
  box[level] = before + 1;
  let scrolls = SCROLL_RULES.join;
  if (win) scrolls += level + (getMyNinjutsu() === 'manekineko' ? SCROLL_RULES.manekiWin : 0);
  addScrolls(scrolls);
  raiseTamago();
  let reward = null;
  if (win) {
    const n = NINJAS.find((x) => x.unlockLevel === level);
    if (n && !hasNinja(n.id)) { // まだ仲間でなければ、勝ったときに仲間になる
      data.ninjas.push(n.id);
      reward = { type: 'ninja', id: n.id };
    } else {
      const left = ALL_ITEMS.filter((x) => !hasItem(x.kind, x.id));
      if (left.length) {
        const pick = left[Math.floor(rng() * left.length)];
        data.items.push(itemKey(pick.kind, pick.id));
        reward = { type: 'item', kind: pick.kind, id: pick.id };
      } else {
        reward = { type: 'complete' };
      }
    }
  }
  persist();
  return { scrolls, reward };
}

/** 1人でしゅぎょうの自己ベスト。更新したら true */
/** 60秒チャレンジの記録。自己ベストならtrue */
export function recordSixty(words, keys) {
  const b = data.sixty.best;
  const isBest = !b || words > b.words || (words === b.words && keys > b.keys);
  if (isBest) data.sixty.best = { words, keys };
  persist();
  return isBest;
}

/** かくれ忍者をうて！の部屋の取り合いの巻物（参加1本＋1位で2本） */
export function recordMidareRoom(rank) {
  const n = SCROLL_RULES.midareJoin + (rank === 1 ? SCROLL_RULES.midareRoomWin : 0);
  addScrolls(n);
  data.online.played++;
  persist();
  return n;
}

/** かくれ忍者をうて！の記録（たおした人数。同じ人数ならミスが少ないほう）。自己ベストなら true */
export function recordMidare(count, miss) {
  const b = data.midare.best;
  const isBest = count > 0 && (!b || count > b.count || (count === b.count && miss < b.miss));
  if (isBest) data.midare.best = { count, miss };
  persist();
  return isBest;
}

/** 60秒チャレンジの巻物：ことば10こごとに1本（4本まで）＋自己ベストなら2本。もらった本数を返す */
export function awardSixty(words, isBest) {
  const n = Math.min(SCROLL_RULES.sixtyMax, Math.floor(words / SCROLL_RULES.sixtyPer)) + (isBest && words > 0 ? SCROLL_RULES.bestBonus : 0);
  if (n > 0) addScrolls(n);
  persist();
  return n;
}

/** 枕草子チャレンジの巻物：打ち切ったら2本＋自己ベストなら2本。もらった本数を返す */
export function awardMakura(isBest) {
  const n = SCROLL_RULES.makuraClear + (isBest ? SCROLL_RULES.bestBonus : 0);
  addScrolls(n);
  persist();
  return n;
}

/** 枕草子チャレンジの記録。自己ベストなら true */
export function recordMakura(ms, miss) {
  const b = data.makura.best;
  const isBest = !b || ms < b.ms;
  if (isBest) data.makura.best = { ms, miss };
  persist();
  return isBest;
}

/** イナズマ決戦の巻物：5回やりきったら1本＋自己ベストなら2本。もらった本数を返す */
export function awardInazuma(isBest) {
  const n = SCROLL_RULES.inazumaClear + (isBest ? SCROLL_RULES.bestBonus : 0);
  addScrolls(n);
  persist();
  return n;
}

/** イナズマ決戦（5回の合計）の記録。自己ベストなら true */
export function recordInazuma(ms, miss) {
  const b = data.inazuma.best;
  const isBest = !b || ms < b.ms;
  if (isBest) data.inazuma.best = { ms, miss };
  persist();
  return isBest;
}

/** イナズマ決戦のCPU決闘で、そのLvに勝った数 */
export function inazumaWins(level) {
  return data.inazuma.wins?.[level] || 0;
}

/** イナズマ決戦のCPU決闘の結果を記録。巻物：勝つと1本、そのLvにはじめて勝つと さらに2本。もらった本数を返す */
export function recordInazumaDuel(level, win) {
  if (!win) return 0;
  const first = inazumaWins(level) === 0;
  data.inazuma.wins = { ...data.inazuma.wins, [level]: inazumaWins(level) + 1 };
  const n = SCROLL_RULES.inazumaWin + (first ? SCROLL_RULES.inazumaFirstWin : 0);
  addScrolls(n);
  persist();
  return n;
}

export function recordSolo(totalMs) {
  const best = data.solo.bestMs;
  const isBest = best === null || totalMs < best;
  if (isBest) data.solo.bestMs = totalMs;
  persist();
  return isBest;
}

export function collectionCount() {
  const total = Object.values(REWARDS).reduce((a, l) => a + l.length, 0) + visibleNinjas().length;
  return { have: data.items.length + data.ninjas.length, total };
}

export function ninjutsuCount() {
  return { have: data.ninjutsu.filter((id) => getNinjutsu(id)).length, total: NINJUTSU.length };
}
