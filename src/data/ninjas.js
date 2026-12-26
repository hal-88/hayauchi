// 忍者14人。starter＝最初から使える、unlockLevel＝CPU戦でそのLvにはじめて勝つと仲間になる
// unlock＝ほかの遊びで仲間になる（by＝条件の種類。判定は src/progress/save.js の MET、text＝画面に出す条件）
// body＝着物の色（なければ color）
// secret＝かくし忍者。出てくるLv（unlockLevel）がえらべるようになるまで、どの画面にも出さない
// jutsu＝忍者の術のID（src/logic/jutsu.js で効果を決める）、jutsuInfo＝表示用の名前と説明
export const NINJAS = [
  {
    id: 'kaze', name: '風の忍', color: '#2f8f5b', accent: '#9fe0b0', eye: 'round', symbol: 'wind', starter: true,
    jutsu: 'sakiyomi', jutsuInfo: { name: '先読みの術', desc: 'その問題が2秒早く見える' },
  },
  {
    id: 'kaminari', name: '雷の忍', color: '#d49a00', accent: '#fff07a', eye: 'sharp', symbol: 'bolt', starter: true,
    jutsu: 'tanshuku', jutsuInfo: { name: '短縮の術', desc: 'その問題の文字数が半分になる' },
  },
  {
    id: 'honoo', name: '炎の忍', color: '#cf3b27', accent: '#ffb259', eye: 'fierce', symbol: 'fire', starter: true,
    jutsu: 'bageki', jutsuInfo: { name: '倍撃の術', desc: 'その問題を取ったら2点' },
  },
  {
    id: 'tetsu', name: '鉄の忍', color: '#5f6b7a', accent: '#c9d3df', eye: 'flat', symbol: 'iron', starter: true,
    jutsu: 'teppeki', jutsuInfo: { name: '鉄壁の術', desc: 'その問題を相手に取られても、相手に点が入らない' },
  },
  {
    id: 'kage', name: '影の忍', color: '#2a2838', accent: '#8f7bd6', eye: 'narrow', symbol: 'shadow', unlockLevel: 2,
    jutsu: 'mekuramashi', jutsuInfo: { name: '目くらましの術', desc: 'その問題の間、相手の画面が1秒ぼやける' },
  },
  {
    id: 'koori', name: '氷の忍', color: '#3d9bd1', accent: '#d8f3ff', eye: 'round', symbol: 'ice', unlockLevel: 3,
    jutsu: 'koorase', jutsuInfo: { name: 'こおらせの術', desc: 'その問題の最初の1秒、相手が打てなくなる' },
  },
  {
    id: 'kiri', name: '霧の忍', color: '#8793a6', accent: '#eef2f7', eye: 'sleepy', symbol: 'mist', unlockLevel: 4,
    jutsu: 'kakuremi', jutsuInfo: { name: 'かくれみの術', desc: 'その問題の間、相手の画面からふりがなが消える' },
  },
  {
    id: 'tsuki', name: '月の忍', color: '#3f3577', accent: '#f2cf5b', eye: 'calm', symbol: 'moon', unlockLevel: 5,
    jutsu: 'gyakuten', jutsuInfo: { name: '逆転の術', desc: '負けているときだけ使える。その問題を取ったら1位の人から1点うばう' },
  },
  {
    // 2026-11-27 ゆぐ：CPU Lv6（でんせつ）に勝つと仲間になる忍者
    id: 'ryu', name: '龍の忍', color: '#8c1f2a', accent: '#f2c14e', eye: 'sharp', symbol: 'dragon', unlockLevel: 6,
    jutsu: 'ryujin', jutsuInfo: { name: '龍神の術', desc: 'その問題を取ったら2点。相手に取られても、相手に点が入らない' },
  },
  // 2026-12-25 ゆぐ「忍者を4体増やそう」。名前・術・条件は Claude の案
  {
    id: 'sakura', name: '桜の忍', color: '#d65c8a', accent: '#ffdbe7', eye: 'lash', symbol: 'sakura', deco: 'sakura',
    unlock: { by: 'makura', text: '枕草子チャレンジを打ち切る' },
    jutsu: 'mankai', jutsuInfo: { name: '満開の術', desc: 'ミスなしで取ったら3点。ミスして取ると相手にも1点、取られると相手に2点' },
  },
  {
    id: 'kitsune', name: 'きつねの忍', color: '#d9701f', accent: '#fff0d4', eye: 'fox', symbol: 'fox', deco: 'fox',
    unlock: { by: 'midare', n: 15, text: 'かくれ忍者をうて！で15人たおす' },
    jutsu: 'bakashi', jutsuInfo: { name: '化かしの術', desc: 'その問題の最初の3秒、相手のローマ字が木の葉に化ける' },
  },
  {
    id: 'mizu', name: '水の忍', color: '#1f56a8', accent: '#9adcf5', eye: 'cool', symbol: 'wave', deco: 'wave',
    unlock: { by: 'inazuma', n: 3, text: 'イナズマ決戦でCPU Lv3に勝つ' },
    jutsu: 'oonami', jutsuInfo: { name: '大波の術', desc: '相手は3文字打ったところで波に流されて、最初から打ち直し' },
  },
  {
    id: 'kami', name: '紙の忍', color: '#b5382c', body: '#f3eddf', accent: '#c8402f', eye: 'dot', symbol: 'paper', deco: 'paper',
    unlock: { by: 'online', n: 5, text: 'みんなでたいせんで5回遊ぶ' },
    jutsu: 'shikigami', jutsuInfo: { name: '式神の術', desc: 'その問題の間、紙の式神がうしろの文字から打ってくれる' },
  },
  {
    // 2026-12-26 ゆぐ：CPU Lv7（かみ）に勝つと仲間になる。Lv6（でんせつ）に勝つまでは かくす
    // 術は Claude の案：龍神＝炎＋鉄 なので、神速＝風＋雷（先読み＋短縮）。IDは shin（kami は紙の忍）
    id: 'shin', name: '神の忍', color: '#b98a12', body: '#fbf6e6', accent: '#e9b92e', eye: 'god', symbol: 'torii', deco: 'god',
    unlockLevel: 7, secret: true,
    jutsu: 'shinsoku', jutsuInfo: { name: '神速の術', desc: 'その問題が2秒早く見えて、文字数も半分になる' },
  },
];

/** かくし忍者をのぞいた13人（かくれ忍者をうて！の敵・運試しの術の候補。部屋のみんなで同じならびにするため、人によって変えない） */
export const PUBLIC_NINJAS = NINJAS.filter((n) => !n.secret);

/** 仲間になる条件の文（まだ仲間でない忍者のカードと説明に出す） */
export function unlockText(n) {
  return n.unlock ? n.unlock.text : `CPU Lv${n.unlockLevel}に勝つ`;
}

/** 取ったら2点になる術（倍撃・龍神）と、取られても相手に点が入らない術（鉄壁・龍神） */
export const DOUBLE_JUTSU = new Set(['bageki', 'ryujin']);
export const WALL_JUTSU = new Set(['teppeki', 'ryujin']);
/** 2秒早く見える術（先読み・神速）と、文字数が半分になる術（短縮・神速） */
export const PREVIEW_JUTSU = new Set(['sakiyomi', 'shinsoku']);
export const SHORTEN_JUTSU = new Set(['tanshuku', 'shinsoku']);

/**
 * 忍者の術で決まる点。mine＝取った人に効いている術、others＝ほかの人に効いている術、miss＝取った人のその問題のミスの数
 * 満開の術：ミスなしで取ったら3点／ミスして取ったら1点で、ほかの人にも1点（gift）／取られたら、取った人は2点
 * pts＝取った人の点、gift＝ほかの人ぜんいんに入る点
 */
export function ninjaJutsuPoints(mine, others, miss) {
  const mankai = mine.has('mankai');
  let pts = [...DOUBLE_JUTSU].some((id) => mine.has(id)) ? 2 : 1;
  if (others.has('mankai')) pts = 2; // 倍撃と重なっても2点のまま
  if (mankai && miss === 0) pts = 3;
  return { pts, gift: mankai && miss > 0 ? 1 : 0 };
}

export const STARTER_IDS = NINJAS.filter((n) => n.starter).map((n) => n.id);

export function getNinja(id) {
  return NINJAS.find((n) => n.id === id) || NINJAS[0];
}

/** CPU戦の相手。Lv2〜7は、勝つと仲間になる忍者（Lv6は龍の忍・Lv7は神の忍）。Lv1は最初の4人からランダム */
export function cpuNinjaFor(level, rng = Math.random) {
  const n = NINJAS.find((x) => x.unlockLevel === level);
  if (n) return n;
  const starters = NINJAS.filter((x) => x.starter);
  return starters[Math.floor(rng() * starters.length)];
}
