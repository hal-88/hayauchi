// 口寄せのたまご（忍術）の絵と、忍びネコ。どれも自分で描いた SVG
const BAND = '<path d="M9 21 Q30 13 51 21 V28 Q30 20 9 28z" fill="#3b5a8a"/><rect x="23" y="16.500" width="14" height="8" rx="1.500" fill="#dfe4ec"/>';
const EYES = (y, gap = 9) =>
  `<circle cx="${30 - gap}" cy="${y}" r="3" fill="#1d1d2b"/><circle cx="${30 + gap}" cy="${y}" r="3" fill="#1d1d2b"/><circle cx="${31 - gap}" cy="${y - 1}" r="1" fill="#fff"/><circle cx="${31 + gap}" cy="${y - 1}" r="1" fill="#fff"/>`;

const PETS = {
  inu: `<path d="M10 24 L8 5 L23 13z M50 24 L52 5 L37 13z" fill="#a9713c"/><ellipse cx="30" cy="32" rx="22" ry="21" fill="#c98f55"/>
    <ellipse cx="30" cy="41" rx="12" ry="10" fill="#fbf1de"/>${BAND}${EYES(33)}
    <ellipse cx="30" cy="37.500" rx="3.500" ry="2.500" fill="#1d1d2b"/><path d="M30 40 V43 M24 43 Q27 47 30 43 Q33 47 36 43" fill="none" stroke="#1d1d2b" stroke-width="1.800" stroke-linecap="round"/>`,
  taka: `<path d="M30 8 C46 8 53 22 51 36 C50 47 41 54 30 54 C19 54 10 47 9 36 C7 22 14 8 30 8z" fill="#8a5a34"/>
    <path d="M30 28 C40 26 46 32 45 40 C44 48 38 52 30 52 C22 52 16 48 15 40 C14 32 20 26 30 28z" fill="#fbf1de"/>${BAND}${EYES(34, 10)}
    <path d="M13 28 L25 31 M47 28 L35 31" stroke="#5e3a1e" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M24 37 Q30 32 36 37 Q35 43 30 49 Q29 43 24 37z" fill="#f0b429" stroke="#c78a12" stroke-width="1"/>`,
  gama: `<circle cx="16" cy="15" r="9" fill="#5f9a45"/><circle cx="44" cy="15" r="9" fill="#5f9a45"/><ellipse cx="30" cy="35" rx="27" ry="19" fill="#6fae52"/>
    <ellipse cx="30" cy="43" rx="19" ry="10" fill="#e6efc4"/><path d="M8 27 Q30 19 52 27 V33 Q30 25 8 33z" fill="#3b5a8a"/><rect x="23" y="22.500" width="14" height="8" rx="1.500" fill="#dfe4ec"/>
    <circle cx="16" cy="14" r="5" fill="#fff"/><circle cx="44" cy="14" r="5" fill="#fff"/><circle cx="17" cy="14" r="2.600" fill="#1d1d2b"/><circle cx="43" cy="14" r="2.600" fill="#1d1d2b"/>
    <path d="M12 39 Q30 50 48 39" fill="none" stroke="#1d1d2b" stroke-width="2" stroke-linecap="round"/>`,
};
const CRACKS = ['', '<path d="M22 20 L27 25 L24 30" />', '<path d="M22 20 L27 25 L24 30 M40 17 L35 23 L40 28 L36 34" />'];

/** たまご（n＝終えた試合の数。ふえるとひびが入る）か、生まれた動物の絵 */
export function petSvg(kind, n = 0, cls = '') {
  const body =
    PETS[kind] ||
    `<path d="M30 4 C43 4 52 24 52 36 C52 48 42 56 30 56 C18 56 8 48 8 36 C8 24 17 4 30 4z" fill="#fbf1de" stroke="#d9c49a" stroke-width="2"/>
     <g fill="#8fb7d9"><circle cx="20" cy="40" r="4"/><circle cx="41" cy="44" r="5"/><circle cx="31" cy="13" r="3"/><circle cx="30" cy="49" r="2.500"/></g>
     <g fill="none" stroke="#7a5a30" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${CRACKS[Math.min(n, 2)]}</g>`;
  return `<svg class="pet ${cls}" viewBox="0 0 60 60" aria-hidden="true">${body}</svg>`;
}

/** 忍びネコ：巻物の上を横切る黒ネコ */
export const NEKO_SVG = `<svg viewBox="0 0 220 130" aria-hidden="true">
  <path d="M30 62 C8 58 4 30 20 14" fill="none" stroke="#2f2b3a" stroke-width="13" stroke-linecap="round"/>
  <g fill="#2f2b3a"><rect class="leg a" x="40" y="80" width="17" height="46" rx="8"/><rect class="leg b" x="62" y="80" width="17" height="46" rx="8"/>
  <rect class="leg b" x="122" y="80" width="17" height="46" rx="8"/><rect class="leg a" x="144" y="80" width="17" height="46" rx="8"/>
  <rect x="24" y="44" width="146" height="58" rx="29"/><path d="M146 34 L148 4 L168 20z M206 34 L204 4 L184 20z"/><ellipse cx="176" cy="44" rx="35" ry="31"/></g>
  <path d="M146 62 Q176 86 206 60 L204 72 Q176 94 148 74z" fill="#d6402b"/><path d="M150 70 L128 88 L140 92 L158 78z" fill="#d6402b"/>
  <circle cx="164" cy="42" r="7" fill="#f5d95a"/><circle cx="190" cy="42" r="7" fill="#f5d95a"/><ellipse cx="166" cy="42" rx="2.500" ry="5.500" fill="#1d1d2b"/><ellipse cx="192" cy="42" rx="2.500" ry="5.500" fill="#1d1d2b"/>
  <path d="M174 53 h7 l-3.500 4z" fill="#e79a9a"/><path d="M142 50 l14 3 M142 58 l14 -1 M212 50 l-14 3 M212 58 l-14 -1" stroke="#cfc9dc" stroke-width="1.500" stroke-linecap="round"/>
</svg>`;
