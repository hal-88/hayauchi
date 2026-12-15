// 画面の小さい絵（絵文字のかわり。2026-12-15 ゆぐ「絵文字はAIっぽいから なるべく使わず デザインで勝負して」）
// 色は style.css の 和紙・朱・藍・木 にそろえる
import { SHURIKEN, STAR, BOLT, PETAL } from './effects.js';

const INK = '#241f19';
const SHU = '#d6402b';
const AI = '#2b3a67';
const WOOD = '#7a4a24';
const WASHI = '#f8f1df';
const GOLD = '#d9a93a';

// ---- 音のオン・オフ（色は ボタンの文字色） ----
const SPEAKER = `<path d="M3.5 9h4l5-4.2v14.4l-5-4.2h-4z" fill="currentColor"/>`;
export const SOUND_ON = `<svg viewBox="0 0 24 24" aria-hidden="true">${SPEAKER}<path d="M15.5 8.6a4.6 4.6 0 0 1 0 6.8M18.2 6a8.4 8.4 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
export const SOUND_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true">${SPEAKER}<path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;

// ---- 部屋をつくる・部屋に入る ----
const badge = (inner) => `<circle cx="52" cy="51" r="10" fill="${SHU}" stroke="${WASHI}" stroke-width="2.5"/>${inner}`;
/** 屋しき＋「＋」 */
export const ROOM_CREATE = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="13" y="31" width="38" height="25" fill="${WASHI}" stroke="${INK}" stroke-width="2.2"/>
  <path d="M25 56V40h14v16" fill="${INK}" opacity=".85"/>
  <path d="M32 40v16" stroke="${WASHI}" stroke-width="1.2"/>
  <path d="M3 32 C13 30 22 22 32 11 C42 22 51 30 61 32 L61 35 L3 35 Z" fill="${AI}"/>
  <path d="M27 16h10" stroke="${AI}" stroke-width="3" stroke-linecap="round"/>
  ${badge(`<path d="M52 45.5v11M46.5 51h11" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`)}
</svg>`;
/** 少しあいた障子＋「→」 */
export const ROOM_JOIN = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="9" y="7" width="44" height="50" rx="1.5" fill="#2e2a33" stroke="${WOOD}" stroke-width="3"/>
  <g stroke="${WOOD}" stroke-width="1.4">
    <rect x="27" y="9" width="24" height="46" fill="${WASHI}" stroke-width="2"/>
    <path d="M35 9v46M43 9v46M27 18.5h24M27 28h24M27 37.5h24M27 47h24"/>
  </g>
  <path d="M14 32h8" stroke="${GOLD}" stroke-width="2" stroke-linecap="round" opacity=".7"/>
  ${badge(`<path d="M46.5 51h10M52.5 46.5l4.5 4.5-4.5 4.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`)}
</svg>`;

// ---- ごほうびの蔵：タイピング音とエフェクトの見本 ----
const svg48 = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
const SAKURA = `<svg viewBox="-12 -12 24 24" aria-hidden="true">${[0, 72, 144, 216, 288]
  .map((r) => `<path d="M0-1.5 C3.4-4 3.6-8.6 1.2-11 L0-9.6 L-1.2-11 C-3.6-8.6-3.4-4 0-1.5z" fill="#f7a8c4" stroke="#e48aab" stroke-width=".5" transform="rotate(${r})"/>`)
  .join('')}<circle r="1.8" fill="${GOLD}"/></svg>`;

export const THUMB = {
  sound: {
    // ぽん：8分音符
    pop: svg48(`<path d="M18 35V13l18-5v22" fill="none" stroke="${AI}" stroke-width="3" stroke-linejoin="round"/><path d="M18 13l18-5v5l-18 5z" fill="${AI}"/><ellipse cx="13.5" cy="35.5" rx="5.5" ry="4.3" fill="${AI}" transform="rotate(-18 13.5 35.5)"/><ellipse cx="31.5" cy="30.5" rx="5.5" ry="4.3" fill="${AI}" transform="rotate(-18 31.5 30.5)"/>`),
    // 太鼓：たる型の胴＋ばち
    taiko: svg48(`<path d="M38 4L26 15M10 4l12 11" stroke="${WOOD}" stroke-width="3" stroke-linecap="round"/><path d="M10 19 Q7.5 29 10 39 Q24 45 38 39 Q40.5 29 38 19 Z" fill="${SHU}"/><path d="M8.8 29 Q24 34 39.2 29" fill="none" stroke="${GOLD}" stroke-width="2"/><ellipse cx="24" cy="19" rx="14" ry="5" fill="${WASHI}" stroke="${WOOD}" stroke-width="2"/><g fill="${INK}"><circle cx="12" cy="24" r="1"/><circle cx="18" cy="25.6" r="1"/><circle cx="24" cy="26.2" r="1"/><circle cx="30" cy="25.6" r="1"/><circle cx="36" cy="24" r="1"/></g>`),
    // 鈴：まるい金の鈴＋朱のひも
    suzu: svg48(`<path d="M24 12V5" stroke="${SHU}" stroke-width="3" stroke-linecap="round"/><path d="M24 7c-5-4-9-1-7 2M24 7c5-4 9-1 7 2" fill="none" stroke="${SHU}" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="27" r="14" fill="${GOLD}" stroke="#a87a1c" stroke-width="2"/><path d="M11 27h26" stroke="#a87a1c" stroke-width="2"/><path d="M24 30v6" stroke="#5a3d0c" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="31" r="2.2" fill="#5a3d0c"/><ellipse cx="18.5" cy="20.5" rx="3.5" ry="2" fill="#fff3c4" opacity=".8" transform="rotate(-30 18.5 20.5)"/>`),
    shuriken: SHURIKEN,
    // 木琴：長さのちがう板
    mokkin: svg48(`<path d="M5 15 L43 21 M5 37 L43 31" stroke="${WOOD}" stroke-width="2.4" stroke-linecap="round"/>${[0, 1, 2, 3, 4]
      .map((i) => {
        const x = 7 + i * 7.5;
        const h = 28 - i * 3.6;
        const y = 26 - h / 2;
        return `<rect x="${x}" y="${y}" width="5.6" height="${h}" rx="1.4" fill="${['#d9a05a', '#c88a45', '#d9a05a', '#c88a45', '#d9a05a'][i]}" stroke="${WOOD}" stroke-width="1"/>`;
      })
      .join('')}<path d="M36 44l8-10" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/><circle cx="44.5" cy="33.5" r="2.6" fill="${SHU}"/>`),
    // 拍子木：2本の木を ひもで つなぐ
    hyoushigi: svg48(`<path d="M9 13 C3 20 4 30 10 34" fill="none" stroke="${SHU}" stroke-width="2" stroke-linecap="round"/><g stroke="${WOOD}" stroke-width="1.6"><rect x="8" y="9" width="32" height="8" rx="2" fill="#c99359" transform="rotate(-10 24 13)"/><rect x="8" y="31" width="32" height="8" rx="2" fill="#b98049" transform="rotate(8 24 35)"/></g><path d="M41 22l4-2M42 26h4.5M41 30l4 2" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`),
  },
  effect: {
    // きらきら：金の光
    spark: svg48(`<g stroke="${GOLD}" stroke-width="3" stroke-linecap="round"><path d="M24 5v9M24 34v9M5 24h9M34 24h9"/><path d="M11.5 11.5l5 5M31.5 31.5l5 5M36.5 11.5l-5 5M16.5 31.5l-5 5" stroke-width="2.2"/></g><path d="M24 17 L26 22 L31 24 L26 26 L24 31 L22 26 L17 24 L22 22Z" fill="#ffd34d" stroke="${GOLD}" stroke-width="1"/>`),
    shuriken: SHURIKEN,
    petal: SAKURA,
    // けむり：ドロン
    smoke: svg48(`<g fill="#d3cdc2" stroke="#9c958a" stroke-width="1.4"><circle cx="15" cy="30" r="8"/><circle cx="33" cy="31" r="7"/><circle cx="24" cy="22" r="10"/></g><path d="M20 22c2-3 6-3 7 0s-2 4-3 2" fill="none" stroke="#9c958a" stroke-width="1.6" stroke-linecap="round"/><path d="M8 40h32" stroke="#9c958a" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="3 4"/>`),
    bolt: BOLT,
    star: STAR,
  },
};
