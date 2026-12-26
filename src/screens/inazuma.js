// イナズマ決戦：じっと待って、画面に出たアルファベット1文字を最速で押す反応勝負。術はなし。
// ・ひとりで：5回の合計タイムを競う（短いほどよい）。おてつき・ちがうキーは +0.5秒。
//   記録はクラスのランキング（Firebase の ranking/inazuma）と、この端末の自己ベスト
// ・CPUと決闘：相手より先に押したほうに1点、先に3点で勝ち。おてつきは相手に1点、ちがうキーは 0.5秒 うごけない
// 押せたら手裏剣を飛ばして当てる（ひとりのときは 巻きわら、決闘は相手の忍者）
// 2026-12-08 ゆぐ：1人用 → CPU決闘 → 部屋でみんなと決闘（inazumaRoom.js）の順に作った
import { sfx } from '../audio/sfx.js';
import { awardInazuma, getEquip, getProfile, getSave, inazumaWins, recordInazuma, recordInazumaDuel, grantNinjutsu, hasNinjutsu, setNinjutsu } from '../progress/save.js';
import { getNinjutsu } from '../data/ninjutsu.js';
import { CPU_LEVELS } from '../logic/cpu.js';
import { cpuNinjaFor, getNinja } from '../data/ninjas.js';
import { scrollGainHtml, ninjutsuSealHtml } from '../ui/scrollUi.js';
import { loadInazuma, submitInazuma } from '../online/ranking.js';
import { ninjaSvg } from '../ui/ninjaSvg.js';
import { SHURIKEN_SVG } from '../ui/shuriken.js';
import { shareButtonHtml, setupShare, closeSharePanel } from '../ui/share.js';
import { celebrateNinjas } from '../ui/ninjaJoin.js';
import { rankHtml, RANK_PANEL } from './sixty.js';
import { showTitle } from './title.js';
import { showOnlineMenu } from './online.js';
import { esc, readTypingKey, IME_WARN_HTML, timerBag } from '../ui/typing.js';

export const IZ_ROUNDS = 5; // ひとりで：何回の合計で競うか
export const IZ_PENALTY_MS = 500; // おてつき・ちがうキーは +0.5秒（決闘では 0.5秒 うごけない）
export const IZ_DUEL_TARGET = 3; // 決闘：先に何点とったら勝ちか
export const IZ_CPU_MS = [1300, 1050, 880, 750, 640, 540]; // CPUが押すまでのだいたいの時間（Lv1〜6）。毎回 ±15% ゆれる。2026-12-08 ゆぐ「子どものほうが速い」→ 速くした（1200〜460）→ 2026-12-12 ゆぐ「強すぎる」→ はじめ（1500〜640）とのまん中くらいに
export const WAIT_MIN_MS = 2000; // 「かまえ…」で待たされる時間（この間のどこかで文字が出る）
export const WAIT_MAX_MS = 6000;
export const LIMIT_MS = 5000; // ひとりで：これだけ押せなかったら時間切れ（その回は5秒）
export const INTRO_MS = 900; // 「◯回目」を見せる時間
const SHOW_MS = 1600; // タイムを見せる時間
const FOUL_MS = 1300; // おてつきを見せる時間
const FLY_MS = 150; // 手裏剣がとどくまで（style.css の iz-fly と同じ長さ）
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SETUP_KEY = 'hayauchi.izSetup';
export const RAIJIN_MS = 4000; // ひとりで：5回の合計がこれ以内だと、雷神さまから【稲妻の術】を授かる（2026-12-12 ゆぐ「3.5秒はむずかしすぎる」→ 4秒に）
const RAIJIN_NJ = 'inazuma';

export const sec3 = (ms) => (ms / 1000).toFixed(3);
const timeHtml = (r) => `${sec3(r.ms)}<small>秒</small>`;

/** タイムにそえる ひとこと */
export function praise(ms) {
  if (ms < 500) return 'イナズマ級！';
  if (ms < 700) return 'はやい！';
  if (ms < 900) return 'ナイス！';
  return '';
}

/**
 * 文字が実際に画面に出るのは、出すと決めた次のコマ。そこを 0秒 にする。
 * ただしコマが大きくおくれたとき（かくれたタブなど）は、タイムが短くなりすぎるので直さない
 */
export function frameStart(t0) {
  const now = performance.now();
  return now - t0 < 50 ? now : t0;
}

/** 前とちがう文字を1つえらぶ */
export function pickLetter(prev) {
  let c = prev;
  while (c === prev) c = LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

// けいこ用の 巻きわら（オリジナルの絵）。手裏剣が当たると上半分がふっとぶ
const DUMMY_SVG = `
  <svg class="iz-dummy iz-fig" viewBox="0 0 120 150" aria-hidden="true">
    <rect x="54" y="60" width="12" height="80" fill="#7a4a24"/>
    <rect x="28" y="136" width="64" height="9" rx="3" fill="#5c3719"/>
    <g class="dm-bottom">
      <rect x="38" y="70" width="44" height="52" rx="8" fill="#e2c275" stroke="#b08a3c" stroke-width="2"/>
      <path d="M38 86h44M38 108h44" stroke="#8a5a2b" stroke-width="3"/>
      <ellipse cx="60" cy="71" rx="20" ry="5" fill="#f3dfa6" stroke="#b08a3c" stroke-width="2"/>
    </g>
    <g class="dm-top">
      <rect x="38" y="18" width="44" height="52" rx="8" fill="#e8cc85" stroke="#b08a3c" stroke-width="2"/>
      <path d="M38 34h44M38 56h44" stroke="#8a5a2b" stroke-width="3"/>
      <ellipse cx="60" cy="19" rx="20" ry="5" fill="#f3dfa6" stroke="#b08a3c" stroke-width="2"/>
    </g>
  </svg>`;

/** 決闘の舞台。l＝左（自分）、r＝右（巻きわら か 相手）の中身 */
export const stageHtml = (l, r) => `
  <div class="iz-stage" data-phase="intro">
    <div class="iz-glow"></div>
    <div class="iz-side l">${l}</div>
    <div class="iz-center"><div class="iz-msg"></div></div>
    <div class="iz-side r">${r}</div>
    <div class="iz-trail"></div>
    <div class="iz-shuriken">${SHURIKEN_SVG}</div>
    <div class="iz-burst"></div>
  </div>`;

export function shakeEl(stage) {
  stage.classList.remove('shake');
  void stage.offsetWidth; // アニメーションをやり直す
  stage.classList.add('shake');
}
export function setupStage(stage) {
  stage.addEventListener('animationend', (e) => {
    if (e.animationName === 'shake') stage.classList.remove('shake');
  });
}

/**
 * 手裏剣を投げて当てる。win＝投げる側（'l' 左 / 'r' 右）。当たった瞬間に onHit を呼ぶ
 * 飛ぶ道すじは、いまの画面の大きさから計算して CSS に渡す。els＝{ from, to } で投げる人・当たる人を指定できる（部屋の決闘）
 */
export function strike(stage, win, timers, onHit, els = {}) {
  const s = stage.getBoundingClientRect();
  const from = (els.from || stage.querySelector(`.iz-side.${win} .iz-fig`)).getBoundingClientRect();
  const to = (els.to || stage.querySelector(`.iz-side.${win === 'l' ? 'r' : 'l'} .iz-fig`)).getBoundingClientRect();
  const cx = (r) => r.left + r.width / 2 - s.left;
  const sx = cx(from);
  const ex = cx(to);
  stage.style.setProperty('--sx', `${sx.toFixed(1)}px`);
  stage.style.setProperty('--ex', `${ex.toFixed(1)}px`);
  stage.style.setProperty('--sy', `${(to.top - s.top + to.height * 0.32).toFixed(1)}px`);
  stage.style.setProperty('--tl', `${Math.min(sx, ex).toFixed(1)}px`);
  stage.style.setProperty('--tw', `${Math.abs(ex - sx).toFixed(1)}px`);
  stage.classList.remove('struck');
  stage.dataset.win = win;
  sfx.whoosh();
  timers.later(() => {
    stage.classList.add('struck');
    sfx.thunk();
    shakeEl(stage);
    onHit?.();
  }, FLY_MS);
}
export function resetStrike(stage) {
  delete stage.dataset.win;
  stage.classList.remove('struck');
}

async function fillRank(el, alive) {
  const body = el.querySelector('.rank-body');
  try {
    const list = await loadInazuma(getProfile().name);
    if (alive()) body.innerHTML = rankHtml(list, timeHtml);
    return list;
  } catch (e) {
    if (alive()) body.innerHTML = `<p class="rank-empty">ランキングを読めなかったよ（${esc(e.message || e)}）</p>`;
    return null;
  }
}

/** はじめの画面：ルール・自己ベスト・ランキング。start: true なら すぐ ひとり用をはじめる（もう一回） */
export function showInazuma(el, go, { start = false } = {}) {
  if (start) return playInazuma(el, go);
  let alive = true;
  const b = getSave().inazuma.best;
  el.innerHTML = `
    <section class="sixty inazuma iz-home panel-page">
      <h2>イナズマ決戦</h2>
      <div class="sixty-body">
        <div class="sixty-left panel">
          <p class="sixty-lead">じっと待って…<br />文字が出たら 最速で押せ！</p>
          <ul class="sixty-rules">
            <li>「かまえ…」のあと、アルファベットが1文字 出る</li>
            <li>そのキーを 最速で押すと、手裏剣が飛ぶ！</li>
            <li>ひとりで：${IZ_ROUNDS}回の合計タイムで ランキング勝負</li>
            <li>CPU・みんなと決闘：先に押したほうに1点</li>
            <li>出る前に押すと おてつき。ちがうキーも +0.5秒</li>
            <li>巻物：${IZ_ROUNDS}回やりきったら1本、自己ベストで さらに2本</li>
            <li class="biwa-rule">${hasNinjutsu(RAIJIN_NJ) ? '雷神さまから【稲妻の術】を授かった！' : `ひとりで ${RAIJIN_MS / 1000}秒を切ると、ひみつの忍術を授かる…`}</li>
          </ul>
          <div class="my-best"><span>自己ベスト</span><b>${b ? timeHtml(b) : '<small>まだなし</small>'}</b></div>
          <div class="buttons">
            <button class="btn primary big" type="button" data-act="start">ひとりで ${IZ_ROUNDS}回 <kbd>Enter</kbd></button>
            <button class="btn big" type="button" data-act="duel">CPUと決闘 <kbd>C</kbd></button>
            <button class="btn big" type="button" data-act="room">みんなで決闘 <kbd>M</kbd></button>
            <button class="btn" type="button" data-act="back">もどる <kbd>Esc</kbd></button>
          </div>
        </div>
        ${RANK_PANEL()}
      </div>
    </section>
  `;
  el.querySelector('[data-act="start"]').addEventListener('click', () => go(playInazuma));
  el.querySelector('[data-act="duel"]').addEventListener('click', () => go(showDuelSetup));
  el.querySelector('[data-act="room"]').addEventListener('click', () => go(showOnlineMenu, { mode: 'inazuma' }));
  el.querySelector('[data-act="back"]').addEventListener('click', () => go(showTitle));
  const onKey = (e) => {
    if (e.key === 'Enter') {
      if (document.activeElement?.matches?.('button')) return; // 十字キーでえらんだボタンは、そのボタンにまかせる
      e.preventDefault();
      go(playInazuma);
    } else if (e.key === 'c' || e.key === 'C') go(showDuelSetup);
    else if (e.key === 'm' || e.key === 'M') go(showOnlineMenu, { mode: 'inazuma' });
    else if (e.key === 'Escape') go(showTitle);
  };
  window.addEventListener('keydown', onKey);
  fillRank(el, () => alive);
  return () => {
    alive = false;
    window.removeEventListener('keydown', onKey);
  };
}

/** ひとりで（5回の合計タイム） */
function playInazuma(el, go) {
  const p = getProfile();
  const eq = getEquip();
  el.innerHTML = `
    <section class="play iz-play" data-nav="off">
      <div class="status">
        <div class="pill"><b class="iz-round">1</b> / ${IZ_ROUNDS} 回目</div>
        <div class="pill timer">合計 <b class="iz-total">0.000</b> 秒</div>
        <div class="pill">おてつき <b class="iz-foul">0</b><small class="plus-note">（+0.5秒ずつ）</small></div>
      </div>
      ${stageHtml(ninjaSvg(p.ninja, { color: eq.color, costume: eq.costume, cls: 'iz-ninja iz-fig' }), DUMMY_SVG)}
      <ol class="iz-log">
        ${Array.from({ length: IZ_ROUNDS }, (_, i) => `<li class="iz-slot"><span>${i + 1}回目</span><b>-</b></li>`).join('')}
      </ol>
      ${IME_WARN_HTML}
      <div class="play-foot"><button class="btn small" type="button" data-act="quit">やめる <kbd>Esc</kbd></button></div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);
  const stage = $('.iz-stage');
  const msg = $('.iz-msg');
  const roundEl = $('.iz-round');
  const totalEl = $('.iz-total');
  const foulEl = $('.iz-foul');
  const slots = [...el.querySelectorAll('.iz-slot')];
  const imeWarn = $('.ime-warn');
  $('[data-act="quit"]').addEventListener('click', () => go(showInazuma));
  setupStage(stage);

  let phase = 'intro'; // intro | wait | signal | hit | timeup | foul | result
  let round = 0; // いま何回目（0はじまり）
  let letter = '';
  let t0 = 0; // 文字が出た時刻
  let wrong = 0; // この回で ちがうキーを押した数
  let wrongAll = 0;
  let fouls = 0; // おてつき（出る前に押した）
  let token = 0; // 回ごとの番号（古いタイマーを無視する）
  let raf = 0;
  let alive = true;
  const times = []; // 回ごとのタイム（ちがうキーの +0.5秒こみ）
  const raws = []; // 回ごとの 押すまでの時間そのもの
  const timers = timerBag();

  const setPhase = (ph) => {
    phase = ph;
    stage.dataset.phase = ph;
  };
  const totalMs = () => times.reduce((a, b) => a + b, 0) + fouls * IZ_PENALTY_MS;
  const drawTotal = () => (totalEl.textContent = sec3(totalMs()));

  /** 「◯回目」を見せてから、かまえる */
  function intro() {
    resetStrike(stage);
    setPhase('intro');
    roundEl.textContent = round + 1;
    slots.forEach((s, i) => s.classList.toggle('now', i === round));
    msg.innerHTML = `<div class="iz-no">${round + 1}回目</div>`;
    const my = ++token;
    timers.later(() => my === token && ready(), INTRO_MS);
  }

  /** かまえ…：2〜6秒のどこかで文字が出る */
  function ready() {
    setPhase('wait');
    msg.innerHTML = '<div class="iz-kamae">かまえ…</div>';
    sfx.click();
    const my = ++token;
    const wait = WAIT_MIN_MS + Math.random() * (WAIT_MAX_MS - WAIT_MIN_MS);
    timers.later(() => my === token && signal(), wait);
  }

  /** 文字が出る */
  function signal() {
    letter = pickLetter(letter);
    wrong = 0;
    msg.innerHTML = `<b class="iz-letter">${letter}</b><div class="iz-plus"></div>`;
    setPhase('signal');
    sfx.go();
    t0 = performance.now();
    const my = ++token;
    // 画面に実際に出るのは次のコマなので、そこを 0秒 にする（まだ何も押していなければ）
    raf = requestAnimationFrame(() => {
      if (my === token && phase === 'signal' && !wrong) t0 = frameStart(t0);
    });
    timers.later(() => my === token && phase === 'signal' && timeUp(), LIMIT_MS);
  }

  /** この回のタイムが決まった */
  function settle(raw, label) {
    const ms = raw + wrong * IZ_PENALTY_MS;
    raws[round] = raw;
    times[round] = ms;
    slots[round].classList.remove('now');
    slots[round].classList.add('done');
    slots[round].querySelector('b').textContent = sec3(ms);
    drawTotal();
    msg.innerHTML = `
      <div class="iz-time"><b>${sec3(ms)}</b><small>秒</small></div>
      <div class="iz-word">${esc(label)}${wrong ? `<small>（ちがうキー +${(wrong * IZ_PENALTY_MS) / 1000}秒こみ）</small>` : ''}</div>`;
    const my = ++token;
    timers.later(() => {
      if (my !== token) return;
      round++;
      if (round >= IZ_ROUNDS) finish();
      else intro();
    }, SHOW_MS);
  }

  function hit(e) {
    const now = performance.now();
    const at = e.timeStamp > t0 && e.timeStamp <= now ? e.timeStamp : now; // キーを押した時刻（とれなければ今）
    const raw = Math.max(1, Math.round(at - t0));
    setPhase('hit');
    settle(raw, praise(raw + wrong * IZ_PENALTY_MS));
    strike(stage, 'l', timers, () => sfx.clear());
  }

  function timeUp() {
    setPhase('timeup');
    sfx.lose();
    settle(LIMIT_MS, '時間切れ…');
  }

  /** 出る前に押した：+0.5秒で、この回をやり直し */
  function foul() {
    fouls++;
    setPhase('foul');
    foulEl.textContent = fouls;
    drawTotal();
    sfx.miss();
    shakeEl(stage);
    msg.innerHTML = `<div class="iz-foul-msg">はやい！<small>おてつき +${IZ_PENALTY_MS / 1000}秒</small></div>`;
    const my = ++token;
    timers.later(() => my === token && ready(), FOUL_MS);
  }

  function finish() {
    setPhase('result');
    sfx.finish();
    showResult();
  }

  let shareFn = null;
  function showResult() {
    const total = totalMs();
    const miss = fouls + wrongAll;
    const fastest = Math.min(...raws);
    const prev = getSave().inazuma.best;
    const isBest = recordInazuma(total, miss);
    const scrolls = awardInazuma(isBest);
    const gotRaijin = total < RAIJIN_MS && grantNinjutsu(RAIJIN_NJ); // はじめての1回だけ授かる
    const raijin = getNinjutsu(RAIJIN_NJ);
    el.innerHTML = `
      <section class="sixty inazuma panel-page result">
        <div class="sixty-body">
          <div class="sixty-left panel">
            <h2>${IZ_ROUNDS}回の合計タイム</h2>
            <div class="sixty-score"><b>${sec3(total)}</b><small>秒</small></div>
            <p class="best-line">${
              isBest
                ? `<b class="new-best">自己ベスト更新！</b>${prev ? ` これまで ${sec3(prev.ms)}秒` : ''}`
                : `自己ベスト ${sec3(prev.ms)}秒`
            }</p>
            ${scrollGainHtml(scrolls)}
            ${
              gotRaijin
                ? `<div class="biwa-gift">${ninjutsuSealHtml(raijin)}<div><b>雷神さまから【${esc(raijin.name)}】を授かった！</b><small>${esc(raijin.desc)}</small></div><button class="btn small" type="button" data-act="set-raijin">セットする</button></div>`
                : ''
            }
            <ol class="iz-times">
              ${times.map((t, i) => `<li class="${raws[i] === fastest ? 'top' : ''}"><span>${i + 1}回目</span><b>${sec3(t)}</b></li>`).join('')}
            </ol>
            <div class="stats">
              <div class="stat"><span>いちばん速い回</span><b>${sec3(fastest)}<small>秒</small></b></div>
              <div class="stat"><span>1回の平均</span><b>${sec3(total / IZ_ROUNDS)}<small>秒</small></b></div>
              <div class="stat"><span>おてつき</span><b>${fouls}<small>回</small></b></div>
              <div class="stat"><span>ちがうキー</span><b>${wrongAll}<small>回</small></b></div>
            </div>
            <p class="send-msg">ランキングに送っています…</p>
          </div>
          ${RANK_PANEL()}
        </div>
        <div class="buttons result-foot">
          <button class="btn primary" type="button" data-act="again">もう一回 <kbd>Enter</kbd></button>
          ${shareButtonHtml()}
          <button class="btn" type="button" data-act="title">タイトルへ</button>
        </div>
      </section>
    `;
    el.querySelector('[data-act="again"]').addEventListener('click', () => go(showInazuma, { start: true }));
    el.querySelector('[data-act="title"]').addEventListener('click', () => go(showTitle));
    el.querySelector('[data-act="set-raijin"]')?.addEventListener('click', (e) => {
      setNinjutsu(RAIJIN_NJ);
      sfx.finish();
      e.currentTarget.textContent = 'セットした！';
      e.currentTarget.disabled = true;
    });
    shareFn = setupShare(
      el,
      {
        mode: 'イナズマ決戦',
        headline: `${sec3(total)}秒`,
        sub: isBest ? '自己ベスト更新！' : `${IZ_ROUNDS}回の合計タイム`,
        lines: [`いちばん速い回 ${sec3(fastest)}秒・おてつき${fouls}回・ちがうキー${wrongAll}回`],
        name: p.name,
        ninja: p.ninja,
        color: eq.color,
        costume: eq.costume,
      },
      `はやうち忍者の イナズマ決戦で ${IZ_ROUNDS}回の合計 ${sec3(total)}秒！${isBest ? '（自己ベスト）' : ''}`
    );
    const sendMsg = el.querySelector('.send-msg');
    (async () => {
      try {
        const r = await submitInazuma(getProfile(), eq, { ms: total, miss, best: fastest });
        const list = await fillRank(el, () => alive);
        if (!alive) return;
        const i = list ? list.findIndex((x) => x.mine) : -1;
        sendMsg.innerHTML =
          i >= 0
            ? `${r.saved ? 'ランキングに記録したよ！' : 'ランキングはこれまでの記録のまま。'} いま <b>${i + 1}位</b>（${list.length}人中）`
            : 'ランキングに記録したよ！';
      } catch {
        if (!alive) return;
        sendMsg.textContent = 'つながらなかったので、ランキングには送れなかったよ（自己ベストはこの端末に残っています）';
        fillRank(el, () => alive);
      }
    })();
  }

  function onKey(e) {
    if (phase === 'result') {
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shareFn?.();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        go(showInazuma, { start: true });
      } else if (e.key === 'Escape') go(showTitle);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      go(showInazuma);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
    const k = readTypingKey(e);
    if (!k) return;
    if (k.ime) {
      imeWarn.hidden = false;
      return;
    }
    imeWarn.hidden = true;
    e.preventDefault();
    if (phase === 'wait') return foul();
    if (phase !== 'signal') return; // 「◯回目」やタイムを見せている間は なにも起きない
    if (k.char.toUpperCase() === letter) return hit(e);
    // ちがうキー：+0.5秒で、正しいキーを押すまで続く
    wrong++;
    wrongAll++;
    sfx.miss();
    shakeEl(stage);
    msg.querySelector('.iz-plus').textContent = `ちがうキー +${(wrong * IZ_PENALTY_MS) / 1000}秒`;
  }

  window.addEventListener('keydown', onKey);
  intro();

  return () => {
    alive = false;
    window.removeEventListener('keydown', onKey);
    closeSharePanel();
    cancelAnimationFrame(raf);
    timers.clear();
  };
}

// ---------- CPUと決闘 ----------

const IZ_LEVELS = CPU_LEVELS.slice(0, IZ_CPU_MS.length); // イナズマ決戦は Lv6 まで（Lv7 かみ は「CPUとたいせん」だけ）

function loadLevel() {
  try {
    const lv = JSON.parse(localStorage.getItem(SETUP_KEY) || '{}').level;
    return IZ_LEVELS[lv - 1] ? lv : 2;
  } catch {
    return 2;
  }
}
function saveLevel(level) {
  try {
    localStorage.setItem(SETUP_KEY, JSON.stringify({ level }));
  } catch {
    /* noop */
  }
}

/** CPUと決闘の準備：相手の強さをえらぶ */
function showDuelSetup(el, go) {
  let level = loadLevel();
  const foes = {}; // 相手の忍者（Lv1 は毎回ランダム）
  for (const L of IZ_LEVELS) foes[L.level] = cpuNinjaFor(L.level);
  el.innerHTML = `
    <section class="setup panel-page iz-setup" data-nav="own">
      <h2>イナズマ決戦：CPUと決闘</h2>
      <p class="sixty-lead">文字が出たら、相手より先に押せ！ 先に${IZ_DUEL_TARGET}点で勝ち</p>
      <div class="setup-block">
        <div class="setup-label">CPUのつよさ <span><kbd>←</kbd><kbd>→</kbd></span></div>
        <div class="levels">
          ${IZ_LEVELS.map(
            (L) => `
            <button type="button" class="level ${L.level >= 6 ? 'legend' : ''}" data-level="${L.level}">
              ${ninjaSvg(foes[L.level].id, { cls: 'foe' })}
              ${inazumaWins(L.level) > 0 ? `<span class="badge done">${inazumaWins(L.level)}勝</span>` : ''}
              <span class="lv">Lv${L.level}</span>
              <span class="foe-name">${esc(foes[L.level].name)}</span>
              <span class="lv-name">${L.name}</span>
              <span class="stars">${L.level >= 6 ? '★★★★★<b>+</b>' : `${'★'.repeat(L.level)}${'☆'.repeat(5 - L.level)}`}</span>
              <span class="lv-sec">約${(IZ_CPU_MS[L.level - 1] / 1000).toFixed(2)}秒で押す</span>
            </button>`
          ).join('')}
        </div>
      </div>
      <ul class="sixty-rules iz-duel-rules">
        <li>出る前に押すと おてつきで 相手に1点</li>
        <li>ちがうキーを押すと ${IZ_PENALTY_MS / 1000}秒 うごけない</li>
        <li>巻物：勝つと1本、そのLvに はじめて勝つと さらに2本</li>
      </ul>
      <div class="buttons">
        <button class="btn primary big" type="button" data-act="start">決闘スタート <kbd>Enter</kbd></button>
        <button class="btn" type="button" data-act="back">もどる <kbd>Esc</kbd></button>
      </div>
    </section>
  `;
  const draw = () => el.querySelectorAll('.level').forEach((b) => b.classList.toggle('on', +b.dataset.level === level));
  const start = () => {
    saveLevel(level);
    go(playDuel, { level, foe: foes[level].id });
  };
  el.querySelectorAll('.level').forEach((b) =>
    b.addEventListener('click', () => {
      level = +b.dataset.level;
      sfx.click();
      draw();
    })
  );
  el.querySelector('[data-act="start"]').addEventListener('click', start);
  el.querySelector('[data-act="back"]').addEventListener('click', () => go(showInazuma));
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') level = Math.max(1, level - 1);
    else if (e.key === 'ArrowRight') level = Math.min(IZ_LEVELS.length, level + 1);
    else if (/^[1-9]$/.test(e.key) && IZ_LEVELS[+e.key - 1]) level = +e.key;
    else if (e.key === 'Enter') {
      e.preventDefault();
      return start();
    } else if (e.key === 'Escape') return go(showInazuma);
    else return;
    e.preventDefault();
    sfx.click();
    draw();
  };
  window.addEventListener('keydown', onKey);
  draw();
  return () => window.removeEventListener('keydown', onKey);
}

/** CPUと決闘（先に3点） */
function playDuel(el, go, { level, foe }) {
  const p = getProfile();
  const eq = getEquip();
  const L = CPU_LEVELS[level - 1];
  const foeN = getNinja(foe);
  const pips = (n) => '●'.repeat(n) + '○'.repeat(IZ_DUEL_TARGET - n);
  const tag = (side, name) => `<div class="iz-tag"><b>${esc(name)}</b><span class="iz-pips" data-side="${side}">${pips(0)}</span></div>`;
  el.innerHTML = `
    <section class="play iz-play iz-duel" data-nav="off">
      <div class="status">
        <div class="pill"><b class="iz-round">1</b> 回目</div>
        <div class="pill">先に <b>${IZ_DUEL_TARGET}</b> 点で勝ち</div>
        <div class="pill">CPU <b>Lv${level}</b> ${esc(L.name)}</div>
      </div>
      ${stageHtml(
        tag('l', p.name) + ninjaSvg(p.ninja, { color: eq.color, costume: eq.costume, cls: 'iz-ninja iz-fig' }),
        tag('r', foeN.name) + ninjaSvg(foe, { cls: 'iz-ninja iz-fig' })
      )}
      <p class="iz-hint">出る前に押すと おてつきで 相手に1点 ／ ちがうキーは ${IZ_PENALTY_MS / 1000}秒 うごけない</p>
      ${IME_WARN_HTML}
      <div class="play-foot"><button class="btn small" type="button" data-act="quit">やめる <kbd>Esc</kbd></button></div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);
  const stage = $('.iz-stage');
  const msg = $('.iz-msg');
  const roundEl = $('.iz-round');
  const imeWarn = $('.ime-warn');
  $('[data-act="quit"]').addEventListener('click', () => go(showDuelSetup));
  setupStage(stage);

  let phase = 'intro'; // intro | wait | signal | hit | foul | result
  let round = 0;
  let letter = '';
  let t0 = 0;
  let frozenUntil = 0; // ちがうキーを押すと、この時刻まで うごけない
  let token = 0;
  let raf = 0;
  const score = { l: 0, r: 0 }; // l＝自分、r＝CPU
  const log = []; // 回ごと { win, ms, foul }
  const timers = timerBag();

  const setPhase = (ph) => {
    phase = ph;
    stage.dataset.phase = ph;
  };

  function intro() {
    resetStrike(stage);
    setPhase('intro');
    roundEl.textContent = round + 1;
    msg.innerHTML = `<div class="iz-no">${round + 1}回目</div>`;
    const my = ++token;
    timers.later(() => my === token && ready(), INTRO_MS);
  }

  function ready() {
    setPhase('wait');
    msg.innerHTML = '<div class="iz-kamae">かまえ…</div>';
    sfx.click();
    const my = ++token;
    const wait = WAIT_MIN_MS + Math.random() * (WAIT_MAX_MS - WAIT_MIN_MS);
    timers.later(() => my === token && signal(), wait);
  }

  function signal() {
    letter = pickLetter(letter);
    frozenUntil = 0;
    msg.innerHTML = `<b class="iz-letter">${letter}</b><div class="iz-plus"></div>`;
    setPhase('signal');
    sfx.go();
    t0 = performance.now();
    const my = ++token;
    let moved = false;
    raf = requestAnimationFrame(() => {
      if (my === token && phase === 'signal' && !moved) t0 = frameStart(t0);
    });
    // CPUが押す時刻（毎回 ±15% ゆれる）。それまでに押せなければ 相手の点
    const cpuMs = Math.round(IZ_CPU_MS[level - 1] * (0.85 + Math.random() * 0.3));
    timers.later(() => {
      moved = true;
      if (my === token && phase === 'signal') point('r', cpuMs);
    }, cpuMs);
  }

  /** この回の勝ちが決まった。win＝'l' 自分 / 'r' CPU */
  function point(win, ms, foul = false) {
    score[win]++;
    log.push({ win, ms, foul });
    setPhase(foul ? 'foul' : 'hit');
    msg.innerHTML = foul
      ? '<div class="iz-foul-msg">おてつき！<small>相手に1点</small></div>'
      : `<div class="iz-time ${win === 'r' ? 'lost' : ''}"><b>${sec3(ms)}</b><small>秒</small></div>
         <div class="iz-word ${win === 'r' ? 'lost' : ''}">${win === 'l' ? `一本！${praise(ms) ? ` ${praise(ms)}` : ''}` : `${esc(foeN.name)}に 取られた…`}</div>`;
    strike(stage, win, timers, () => {
      el.querySelector(`.iz-pips[data-side="${win}"]`).textContent = pips(score[win]);
      if (win === 'l') sfx.clear();
      else sfx.lose();
    });
    const my = ++token;
    timers.later(() => {
      if (my !== token) return;
      round++;
      if (score[win] >= IZ_DUEL_TARGET) finish();
      else intro();
    }, SHOW_MS + 200);
  }

  let duelShareFn = null;
  function finish() {
    setPhase('result');
    const win = score.l > score.r;
    if (win) sfx.finish();
    else sfx.matchLose();
    const first = win && inazumaWins(level) === 0;
    const scrolls = recordInazumaDuel(level, win);
    const mine = log.filter((x) => x.win === 'l').map((x) => x.ms);
    const fastest = mine.length ? Math.min(...mine) : null;
    el.innerHTML = `
      <section class="sixty inazuma panel-page result iz-duel-result">
        <div class="sixty-left panel">
          <h2 class="${win ? 'win' : 'lose'}">${win ? '決闘に勝った！' : '負けた…'}</h2>
          <div class="iz-vs">
            <div class="iz-vs-side">${ninjaSvg(p.ninja, { color: eq.color, costume: eq.costume, cls: 'iz-vs-ninja' })}<span>${esc(p.name)}</span></div>
            <div class="sixty-score"><b>${score.l} － ${score.r}</b></div>
            <div class="iz-vs-side">${ninjaSvg(foe, { cls: 'iz-vs-ninja' })}<span>${esc(foeN.name)}<small>Lv${level} ${esc(L.name)}</small></span></div>
          </div>
          ${win ? scrollGainHtml(scrolls) : ''}
          ${first ? `<p class="best-line"><b class="new-best">Lv${level}に はじめて勝った！</b></p>` : ''}
          <ol class="iz-times" style="--n:${log.length}">
            ${log
              .map(
                (x, i) =>
                  `<li class="${x.win === 'l' ? 'top' : 'lost'}"><span>${i + 1}回目 ${x.win === 'l' ? '○' : '×'}</span><b>${x.foul ? 'おてつき' : sec3(x.ms)}</b></li>`
              )
              .join('')}
          </ol>
          <p class="send-msg">${fastest ? `自分の いちばん速い回 <b>${sec3(fastest)}秒</b>` : '次は 1点とろう！'}</p>
        </div>
        <div class="buttons result-foot">
          <button class="btn primary" type="button" data-act="again">もう一回 <kbd>Enter</kbd></button>
          <button class="btn" type="button" data-act="setup">つよさをえらぶ <kbd>Esc</kbd></button>
          ${shareButtonHtml()}
          <button class="btn" type="button" data-act="title">タイトルへ</button>
        </div>
      </section>
    `;
    celebrateNinjas(el); // あたらしい忍者が仲間になったら お祝い
    duelShareFn = setupShare(
      el,
      {
        mode: `イナズマ決戦・CPUと決闘 Lv${level}`,
        headline: win ? '勝ち！' : '負け…',
        sub: `${score.l} - ${score.r}（${IZ_DUEL_TARGET}点先取）`,
        lines: [`あいて：${foeN.name}`, fastest ? `いちばん速い回 ${sec3(fastest)}秒` : ''].filter(Boolean),
        name: p.name,
        ninja: p.ninja,
        color: eq.color,
        costume: eq.costume,
        win,
      },
      `はやうち忍者の イナズマ決戦で CPU Lv${level} に ${score.l}-${score.r} で${win ? '勝った！' : '負けた…'}`
    );
    el.querySelector('[data-act="again"]').addEventListener('click', () => go(playDuel, { level, foe }));
    el.querySelector('[data-act="setup"]').addEventListener('click', () => go(showDuelSetup));
    el.querySelector('[data-act="title"]').addEventListener('click', () => go(showTitle));
  }

  function onKey(e) {
    if (phase === 'result') {
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        duelShareFn?.();
        return;
      }
      if (e.key === 'Enter') {
        if (document.activeElement?.matches?.('button')) return;
        e.preventDefault();
        go(playDuel, { level, foe });
      } else if (e.key === 'Escape') go(showDuelSetup);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      go(showDuelSetup);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
    const k = readTypingKey(e);
    if (!k) return;
    if (k.ime) {
      imeWarn.hidden = false;
      return;
    }
    imeWarn.hidden = true;
    e.preventDefault();
    if (phase === 'wait') {
      sfx.miss();
      return point('r', 0, true); // おてつき：相手に1点
    }
    if (phase !== 'signal') return;
    const now = performance.now();
    if (now < frozenUntil) return; // うごけない間
    if (k.char.toUpperCase() === letter) {
      const at = e.timeStamp > t0 && e.timeStamp <= now ? e.timeStamp : now;
      return point('l', Math.max(1, Math.round(at - t0)));
    }
    // ちがうキー：0.5秒 うごけない
    frozenUntil = now + IZ_PENALTY_MS;
    sfx.miss();
    shakeEl(stage);
    stage.classList.add('frozen');
    const plus = msg.querySelector('.iz-plus');
    plus.textContent = `ちがうキー！ ${IZ_PENALTY_MS / 1000}秒 うごけない`;
    const my = token;
    timers.later(() => {
      stage.classList.remove('frozen');
      if (my === token && phase === 'signal') plus.textContent = '';
    }, IZ_PENALTY_MS);
  }

  window.addEventListener('keydown', onKey);
  intro();

  return () => {
    window.removeEventListener('keydown', onKey);
    closeSharePanel();
    cancelAnimationFrame(raf);
    timers.clear();
  };
}
