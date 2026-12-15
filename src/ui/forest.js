// かくれ忍者をうて！の舞台：夜の森（オリジナルの絵）。
// 奥から「背景（遠くの木・月あかり・地面・灯ろう・ほたる）→ 葉っぱ → 敵 → みき・しげみ」の順に重ねる

const tuft = (x, y, s = 1, c = '#3f9a57') =>
  `<path d="M${x} ${y} l${-6 * s} ${-14 * s} l${5 * s} ${9 * s} l${3 * s} ${-18 * s} l${3 * s} ${18 * s} l${5 * s} ${-9 * s} l${-6 * s} ${14 * s}z" fill="${c}"/>`;

/** 背景。舞台いっぱいに広げる（はみ出す分は切る） */
export function forestBg(fit = 'xMidYMax slice') {
  const far = [[40, 18], [112, 12], [188, 22], [300, 14], [372, 10], [452, 20], [540, 12], [612, 18], [702, 10], [772, 22], [882, 14], [952, 16]];
  const mid = [[78, 26], [246, 30], [498, 28], [664, 32], [832, 26]];
  const flies = [[90, 150], [210, 250], [330, 120], [420, 300], [560, 190], [640, 330], [760, 140], [870, 260], [950, 180], [500, 400]];
  return `
  <svg class="md-bg" viewBox="0 0 1000 470" preserveAspectRatio="${fit}" aria-hidden="true">
    <defs>
      <linearGradient id="mdSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0e1a38"/><stop offset="0.5" stop-color="#15343c"/><stop offset="1" stop-color="#1b4a3a"/>
      </linearGradient>
      <linearGradient id="mdGround" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2f6f47"/><stop offset="0.45" stop-color="#1f5236"/><stop offset="1" stop-color="#123021"/>
      </linearGradient>
      <linearGradient id="mdShaft" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#cfe8ff" stop-opacity="0.2"/><stop offset="1" stop-color="#cfe8ff" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="mdGlow">
        <stop offset="0" stop-color="#ffe9a6" stop-opacity="0.85"/><stop offset="1" stop-color="#ffe9a6" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1000" height="470" fill="url(#mdSky)"/>
    ${far.map(([x, w]) => `<rect x="${x}" y="0" width="${w}" height="190" fill="#0d2030"/>`).join('')}
    ${[100, 330, 560, 800].map((x) => `<ellipse cx="${x}" cy="6" rx="150" ry="44" fill="#0f2a33"/>`).join('')}
    ${mid.map(([x, w]) => `<path d="M${x} 0 h${w} l4 196 h${-w - 8}z" fill="#152f39"/>`).join('')}
    <polygon points="610,0 700,0 560,470 430,470" fill="url(#mdShaft)"/>
    <polygon points="240,0 300,0 210,470 120,470" fill="url(#mdShaft)"/>
    <polygon points="860,0 905,0 850,470 780,470" fill="url(#mdShaft)" opacity="0.7"/>
    <ellipse cx="300" cy="186" rx="380" ry="22" fill="#cfe8e0" opacity="0.09"/>
    <ellipse cx="770" cy="176" rx="330" ry="18" fill="#cfe8e0" opacity="0.07"/>
    <path d="M0 184 C150 170 300 192 500 180 C700 168 850 190 1000 176 L1000 470 L0 470Z" fill="url(#mdGround)"/>
    <path d="M0 300 C180 282 360 310 560 294 C760 280 900 302 1000 290 L1000 470 L0 470Z" fill="#17402b" opacity="0.6"/>
    <path d="M0 404 C220 386 400 414 620 398 C800 386 920 404 1000 394 L1000 470 L0 470Z" fill="#0d2619" opacity="0.6"/>
    <path d="M410 470 C440 420 505 392 488 344 C476 310 500 282 520 250 L548 250 C530 284 512 312 528 346 C552 396 600 424 622 470Z" fill="#8fa46a" opacity="0.2"/>
    ${[[30, 188], [150, 182], [270, 190], [430, 186], [590, 182], [720, 186], [880, 188], [975, 180]].map(([x, y]) => tuft(x, y, 0.8, '#2f7d4a')).join('')}
    ${[[110, 310], [300, 300], [690, 298], [860, 306], [200, 420], [780, 414], [470, 436]].map(([x, y]) => tuft(x, y, 1.2)).join('')}
    <ellipse cx="930" cy="330" rx="30" ry="15" fill="#4c5761"/><ellipse cx="921" cy="324" rx="14" ry="5" fill="#7a8791" opacity="0.6"/>
    <ellipse cx="962" cy="338" rx="16" ry="9" fill="#3f4952"/>
    <ellipse cx="250" cy="440" rx="22" ry="10" fill="#3f4952"/><ellipse cx="244" cy="436" rx="10" ry="4" fill="#6b7782" opacity="0.6"/>
    <g>
      <circle class="md-lamp-glow" cx="52" cy="306" r="70" fill="url(#mdGlow)"/>
      <rect x="34" y="356" width="36" height="9" rx="2" fill="#5d6771"/>
      <rect x="46" y="326" width="12" height="30" fill="#6b7580"/>
      <rect x="36" y="318" width="32" height="8" rx="2" fill="#5d6771"/>
      <rect x="40" y="294" width="24" height="24" fill="#4f5861"/>
      <rect x="46" y="298" width="12" height="16" rx="1" fill="#ffd97a"/>
      <path d="M28 295 Q52 268 76 295 Z" fill="#454d55"/>
      <circle cx="52" cy="276" r="4" fill="#454d55"/>
    </g>
    ${flies.map(([x, y], i) => `<circle class="md-ff" cx="${x}" cy="${y}" r="2.6" fill="#e9ff9a" style="animation-delay:${(-i * 0.7).toFixed(1)}s"/>`).join('')}
  </svg>`;
}

/** 木の葉っぱ（敵のうしろ） */
export function treeLeaf() {
  const c = (list, fill, extra = '') => list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${extra}/>`).join('');
  return `
  <svg class="md-leaf" viewBox="0 0 300 190" aria-hidden="true">
    ${c([[58, 92, 56], [120, 72, 70], [190, 80, 66], [246, 102, 50], [150, 122, 60], [94, 126, 48], [212, 132, 46]], '#184a31')}
    ${c([[68, 82, 44], [124, 58, 54], [190, 66, 50], [240, 94, 38], [150, 106, 46], [98, 116, 34]], '#256b40')}
    ${c([[84, 62, 26], [134, 42, 32], [196, 50, 28], [238, 82, 20], [160, 90, 24], [70, 98, 18]], '#3a9154')}
    <ellipse cx="120" cy="32" rx="18" ry="9" fill="#86d28b" opacity="0.6"/>
    <ellipse cx="184" cy="40" rx="15" ry="8" fill="#86d28b" opacity="0.55"/>
    <ellipse cx="78" cy="52" rx="12" ry="6" fill="#86d28b" opacity="0.5"/>
    <ellipse cx="232" cy="72" rx="10" ry="5" fill="#86d28b" opacity="0.45"/>
  </svg>`;
}

/**
 * 木のみき（敵の手前）。variant 0＝しめなわの ご神木／1＝うろ から ふくろうが のぞく木
 * みきは x=34〜86、下は根っこが広がる。たてには のびちぢみする
 */
export function treeTrunk(variant = 0) {
  const rope = `
    <path d="M30 150 Q60 166 90 150 L90 162 Q60 178 30 162 Z" fill="#e6d6a2" stroke="#a88f52" stroke-width="1.5"/>
    ${[38, 48, 58, 68, 78].map((x) => `<path d="M${x} ${154 + (x > 50 && x < 70 ? 5 : 2)} l5 9" stroke="#a88f52" stroke-width="1.5"/>`).join('')}
    ${[44, 60, 76].map((x, i) => `<path d="M${x} ${166 + (i === 1 ? 4 : 0)} l-5 9 l8 0 l-6 10 l9 0 l-3 -10 l-5 0 l4 -9z" fill="#fff" stroke="#d8d2c0" stroke-width="0.8"/>`).join('')}`;
  const owl = `
    <ellipse cx="60" cy="150" rx="15" ry="19" fill="#1d1109"/>
    <ellipse cx="60" cy="150" rx="15" ry="19" fill="none" stroke="#3a2413" stroke-width="3"/>
    <g class="md-owl"><circle cx="54" cy="148" r="4.2" fill="#ffd34d"/><circle cx="66" cy="148" r="4.2" fill="#ffd34d"/><circle cx="54" cy="148" r="1.8" fill="#1d1109"/><circle cx="66" cy="148" r="1.8" fill="#1d1109"/></g>`;
  return `
  <svg class="md-tree" viewBox="0 0 120 260" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="mdBark${variant}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#3a2413"/><stop offset="0.3" stop-color="#7c5530"/><stop offset="0.55" stop-color="#6a4626"/><stop offset="1" stop-color="#2e1c0e"/>
      </linearGradient>
    </defs>
    <path d="M34 0 L86 0 C84 90 84 170 90 214 C95 238 108 250 120 260 L0 260 C12 250 25 238 30 214 C36 170 36 90 34 0 Z" fill="url(#mdBark${variant})"/>
    <path d="M38 0 C40 90 40 170 35 214 L41 214 C45 170 45 90 44 0 Z" fill="#b98a4e" opacity="0.45"/>
    <g fill="none" stroke="#2a190c" stroke-width="2" stroke-linecap="round" opacity="0.55">
      <path d="M50 8 C48 60 52 110 49 138"/><path d="M63 0 C65 40 61 90 64 132"/><path d="M75 16 C77 70 73 120 77 168"/>
      <path d="M48 176 C47 200 44 222 34 242"/><path d="M62 180 C62 206 64 228 60 252"/><path d="M76 184 C78 208 86 230 98 246"/>
      <path d="M56 60 q4 8 0 18"/><path d="M70 96 q-4 8 0 16"/>
    </g>
    ${variant === 0 ? rope : owl}
    <ellipse cx="22" cy="252" rx="22" ry="7" fill="#3f9a57" opacity="0.75"/>
    <ellipse cx="96" cy="254" rx="20" ry="6" fill="#3f9a57" opacity="0.7"/>
    <path d="M100 250 q9 -14 18 0z" fill="#d6402b"/><rect x="107" y="250" width="4" height="7" fill="#f3e6c8"/>
    <circle cx="106" cy="246" r="1.4" fill="#fff"/><circle cx="112" cy="247" r="1.1" fill="#fff"/>
  </svg>`;
}

/** しげみ（敵の手前） */
export function bush(variant = 0) {
  const e = (list, fill, extra = '') => list.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${extra}/>`).join('');
  const berry = variant % 2 ? '#f6f1d8' : '#e2483a';
  return `
  <svg class="md-bush" viewBox="0 0 180 64" preserveAspectRatio="none" aria-hidden="true">
    <rect x="6" y="40" width="168" height="24" rx="12" fill="#184a31"/>
    ${e([[30, 44, 30, 22], [70, 34, 34, 28], [112, 36, 34, 27], [150, 44, 30, 21]], '#184a31')}
    ${e([[36, 46, 24, 17], [74, 40, 27, 21], [114, 41, 27, 20], [148, 48, 23, 15]], '#256b40')}
    ${e([[60, 30, 14, 8], [104, 31, 13, 8], [140, 41, 10, 6], [28, 40, 10, 6]], '#4aa862', ' opacity="0.9"')}
    ${[[52, 50], [90, 54], [126, 49], [152, 56], [24, 54]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${berry}"/>`).join('')}
    ${[[10, 64], [86, 64], [168, 64]].map(([x, y]) => tuft(x, y, 0.7, '#3f9a57')).join('')}
  </svg>`;
}

/** ドロン！の けむり */
export const PUFF_SVG = `
  <svg viewBox="-50 -50 100 100" aria-hidden="true">
    <circle cx="-16" cy="4" r="22" fill="#f4f1ea"/><circle cx="16" cy="6" r="24" fill="#f4f1ea"/><circle cx="0" cy="-16" r="24" fill="#fffdf6"/>
    <circle cx="0" cy="12" r="20" fill="#e6e1d6"/>
  </svg>`;
