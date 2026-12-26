// 忍者の術の見た目（CPU戦・みんなで対戦で共通）
import { getNinja, NINJAS } from '../data/ninjas.js';
import { NINJUTSU } from '../data/ninjutsu.js';
import { SHIKIGAMI_PATH } from './ninjaSvg.js';
import { petSvg, NEKO_SVG, ROCK_SVG, nioSvg } from './petSvg.js';
import { NJ_RULES } from '../logic/ninjutsuRules.js';

// 術の名前 → 効果（案内に出す）
const DESC = new Map([
  ...NINJAS.map((n) => [n.jutsuInfo.name, n.jutsuInfo.desc]),
  ...NINJUTSU.map((j) => [j.name, j.desc]),
]);
import { esc } from './typing.js';

/** 術のアイコン（使ったらグレー） */
export function jutsuChipHtml(ninjaId, used) {
  const n = getNinja(ninjaId);
  return `<span class="jchip ${used ? 'used' : ''}" style="--jc:${n.color}" title="${esc(n.jutsuInfo.name)}">術</span>`;
}

/** 「◯◯が【術】を使った！」を巻物の上に出す。after＝うしろにつける一言（運試しの結果など） */
export function showJutsuBanner(card, who, jutsuName, mine = false, after = '') {
  const el = document.createElement('div');
  el.className = `jutsu-banner ${mine ? 'mine' : ''}`;
  el.innerHTML = `<b>${esc(who)}</b>が<span>【${esc(jutsuName)}】</span>を使った！${after ? ` <em>${esc(after)}</em>` : ''}`;
  // 同じ問題で何人も使ったら、下にずらして重ならないようにする
  const n = card.querySelectorAll('.jutsu-banner').length;
  el.style.top = `${-6 + n * 46}px`;
  card.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

/** 画面をしばらくぼやけさせる（目くらまし） */
export function blurFor(card, ms) {
  card.classList.add('blurred');
  clearTimeout(card._blurT);
  card._blurT = setTimeout(() => card.classList.remove('blurred'), ms);
}

/** しばらく打てなくする（こおらせ）。打てるようになる時刻（performance.now）を返す */
export function freezeFor(card, ms) {
  card.classList.add('frozen');
  clearTimeout(card._frzT);
  card._frzT = setTimeout(() => card.classList.remove('frozen'), ms);
  return performance.now() + ms;
}

/** ふりがなを消す（かくれみの） */
export function hideKana(card, on) {
  card.classList.toggle('no-kana', on);
}

/** 自分の術の案内（カウントダウン中に光る）。忍者の術＝X、忍術＝エンター */
export function jutsuHintHtml(key = 'X', cls = 'jh-ninja') {
  return `<div class="jutsu-hint ${cls}"><kbd>${key}</kbd><div class="jh-text"><div class="jh-top"><span class="jh-name"></span><small class="jh-note"></small></div><div class="jh-desc"></div></div></div>`;
}

/**
 * 案内の表示を更新
 * @param {'ready'|'wait'|'used'|'blocked'} state ready＝今使える
 */
export function drawJutsuHint(el, jutsuName, state, note = '') {
  el.querySelector('.jh-name').textContent = `【${jutsuName}】`;
  el.querySelector('.jh-note').textContent = note || { ready: '今なら使える！', wait: 'カウントダウン中に', used: '使った', blocked: '' }[state] || '';
  el.querySelector('.jh-desc').textContent = DESC.get(jutsuName) || '';
  el.dataset.state = state;
}

/** 今は使えないときに押した → 案内をゆらして、わけを少しのあいだ出す */
export function nudgeHint(el, note) {
  if (!el) return;
  const n = el.querySelector('.jh-note');
  n.textContent = note;
  el.classList.remove('nudge');
  void el.offsetWidth;
  el.classList.add('nudge');
  clearTimeout(el._nudgeT);
  el._nudgeT = setTimeout(() => el.classList.remove('nudge'), 500);
}

/** 術をはなった効果音の代わりのしるし（巻物をひかせる） */
export function flashCard(card) {
  card.classList.remove('jutsu-flash');
  void card.offsetWidth;
  card.classList.add('jutsu-flash');
}

// ---------- 忍術（じゃま）の見た目 ----------
function timedClass(card, cls, ms) {
  card.classList.add(cls);
  clearTimeout(card[`_${cls}T`]);
  card[`_${cls}T`] = setTimeout(() => card.classList.remove(cls), ms);
}
/** 稲妻：しびれて しばらく打てない。打てるようになる時刻（performance.now）を返す */
export function shockFor(card, ms) {
  timedClass(card, 'shocked', ms);
  return performance.now() + ms;
}
/** あけぼの：ことばが だんだん白くかすむ。full＝術ぜんたいの長さ、ms＝のこり（おくれて届いたら とちゅうから） */
export function akebonoFor(card, ms, full) {
  card.style.setProperty('--ak-delay', `${Math.round(ms - full)}ms`);
  timedClass(card, 'akebono', ms);
}
/** かくれんぼ：ことばが 出たり かくれたりする。full＝術ぜんたいの長さ、ms＝のこり */
export function kakurenboFor(card, ms, full) {
  card.style.setProperty('--kk-delay', `${Math.round(ms - full)}ms`);
  timedClass(card, 'kakurenbo', ms);
}
/** 煙玉：下半分がけむりで見えない */
export const smokeFor = (card, ms) => timedClass(card, 'smoked', ms);
/** 化かし：ローマ字が木の葉に化ける（ふりがなは見える） */
export const bakashiFor = (card, ms) => timedClass(card, 'bakashi', ms);
/** 大波：波が横切って、打った文字が流される。打てるようになる時刻（performance.now）を返す */
export function waveFor(card, ms) {
  card.querySelector('.wave')?.remove();
  const el = document.createElement('div');
  el.className = 'wave';
  el.innerHTML = `<svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 100 V52 C20 20 44 14 60 34 C74 12 104 8 122 32 C138 10 168 8 184 32 C200 12 228 10 244 34 C262 16 286 24 300 52 V100z" fill="#9adcf5"/>
    <path d="M0 100 V64 C22 36 46 32 62 50 C78 30 104 28 122 50 C140 30 168 28 184 50 C202 32 228 30 246 52 C264 36 286 42 300 64 V100z" fill="#3f8fd0"/>
    <path d="M0 100 V78 C24 58 48 56 64 68 C82 54 106 52 124 68 C142 54 168 52 186 68 C204 56 230 54 248 70 C266 58 286 62 300 78 V100z" fill="#1f56a8"/>
  </svg><b>流された！ 最初から</b>`;
  card.appendChild(el);
  setTimeout(() => el.remove(), 900);
  return performance.now() + ms;
}
/** 式神：ことばの横に紙の式神が出る */
export function showShikigami(card) {
  hideShikigami(card);
  card.insertAdjacentHTML('beforeend', `<div class="shikigami" aria-hidden="true"><svg viewBox="-14 -20 28 36">${SHIKIGAMI_PATH}</svg></div>`);
}
/** 式神が1文字打った（ぴょんとはねる） */
export function hopShikigami(card) {
  const el = card.querySelector('.shikigami');
  if (!el) return;
  el.classList.remove('hop');
  void el.offsetWidth;
  el.classList.add('hop');
}
export const hideShikigami = (card) => card.querySelector('.shikigami')?.remove();
/** 居合・とどめ：ことばを横切る ひとすじの刀 */
export function slashFx(card) {
  card.querySelector('.slash')?.remove();
  const el = document.createElement('div');
  el.className = 'slash';
  el.innerHTML = '<svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 74 Q150 44 300 22 Q150 52 0 74z"/></svg>';
  card.appendChild(el);
  setTimeout(() => el.remove(), 450);
}
/** 忍びネコ：ネコが巻物の上を横切る。full＝術ぜんたいの長さ、ms＝のこり（おくれて届いたら とちゅうから） */
export function nekoFor(card, ms, full) {
  card.querySelector('.neko')?.remove();
  const el = document.createElement('div');
  el.className = 'neko';
  el.innerHTML = NEKO_SVG;
  el.style.setProperty('--neko-ms', `${full}ms`);
  el.style.setProperty('--neko-delay', `${Math.round(ms - full)}ms`);
  card.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
/** のぞき穴：次に打つ2文字しか見えない */
export const nozokiFor = (card, ms) => timedClass(card, 'nozoki', ms);

// ---------- 大岩・阿吽：巻物をふさいで、あけるまで打てない（きまりは ninjutsuRules.js の addGate・gateKey） ----------
const gateEl = (card, id) => card.querySelector(`.gate.${id}:not(.open)`);

export function showGate(card, gate) {
  const el = document.createElement('div');
  el.className = `gate ${gate.id}`;
  el.innerHTML =
    gate.id === 'ooiwa'
      ? `<div class="half l">${ROCK_SVG}</div><div class="half r">${ROCK_SVG}</div><p class="gate-say"><b>キーを連打！</b><span>あと <i></i> 回</span></p>`
      : `<div class="door l">${nioSvg(false)}<b class="un"><ruby>吽<rt>うん</rt></ruby>！</b></div><div class="door r">${nioSvg(true)}<b><ruby>阿<rt>あ</rt></ruby>！</b></div>
         <p class="gate-say"><b>「うん」と打て！</b><span>${[...NJ_RULES.aunKeys].map((c) => `<kbd>${c}</kbd>`).join('')}</span></p>`;
  card.appendChild(el);
  drawGate(card, gate);
}

/** 進みぐあいをかく（岩＝のこりの回数とひび／門＝打てた字） */
export function drawGate(card, gate) {
  const el = gateEl(card, gate.id);
  if (!el) return;
  if (gate.id === 'ooiwa') {
    const hit = NJ_RULES.ooiwaKeys - gate.left;
    el.querySelector('.gate-say i').textContent = gate.left;
    // ひびは7本。たたく回数が少なくても、われる1つ前に ぜんぶ入るようにする（4回なら 3本→5本→7本）
    el.querySelectorAll('.half').forEach((h) => {
      const cks = h.querySelectorAll('.ck');
      const shown = Math.ceil((hit * cks.length) / Math.max(1, NJ_RULES.ooiwaKeys - 1));
      cks.forEach((c, i) => c.classList.toggle('on', i < shown));
    });
    if (hit) replay(el, 'hit');
  } else {
    el.querySelectorAll('kbd').forEach((k, i) => {
      k.classList.toggle('done', i < gate.typed.length);
      k.classList.toggle('next', i === gate.typed.length);
    });
  }
}

/** ちがうキー：門がガタッとゆれるだけ */
export const shakeGate = (card, gate) => replay(gateEl(card, gate.id), 'hit');

/** 岩がわれる・門があく */
export function openGate(card, gate) {
  const el = gateEl(card, gate.id);
  if (!el) return;
  el.classList.add('open');
  setTimeout(() => el.remove(), 420);
}

export const hideGates = (card) => card.querySelectorAll('.gate').forEach((el) => el.remove());

function replay(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/** 口寄せのたまご：生まれた動物が手伝いに出てくる */
export function showPet(card, kind, text) {
  card.querySelector('.pet-help')?.remove();
  const el = document.createElement('div');
  el.className = 'pet-help';
  el.innerHTML = `${petSvg(kind)}<b>${esc(text)}</b>`;
  card.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}
/** 揺らし：文字がゆれる */
export const wobbleFor = (card, ms) => timedClass(card, 'wobble', ms);
/** 逆さ：問題が上下さかさま */
export const flipFor = (card, ms) => timedClass(card, 'flipped', ms);

/** 分身：ニセの問題を少しだけ見せる（打ったキーはほんものの問題で判定） */
export function showFake(card, fakeWord, ms) {
  const el = document.createElement('div');
  el.className = 'fake-word';
  el.innerHTML = `<div class="word-text">${esc(fakeWord.text)}</div><div class="word-kana">${esc(fakeWord.kana)}</div>`;
  card.querySelector('.paper').appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** 助っ人：次に打つキーを大きく光らせる */
export function keyHelp(card, key) {
  card.querySelector('.key-help')?.remove();
  if (!key) return;
  const el = document.createElement('div');
  el.className = 'key-help';
  el.innerHTML = `つぎは <kbd>${esc(key.toUpperCase())}</kbd>`;
  card.querySelector('.paper').appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

/** 予告：これから出る問題の1文字目 */
export function showYokoku(card, ch) {
  card.querySelector('.yokoku')?.remove();
  const el = document.createElement('div');
  el.className = 'yokoku';
  el.innerHTML = `つぎの問題は「<b>${esc(ch)}</b>」から`;
  card.appendChild(el);
}
export function clearYokoku(card) {
  card.querySelector('.yokoku')?.remove();
}
