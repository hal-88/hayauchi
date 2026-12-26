// かくれ忍者をうて！（2026-12-15 ゆぐが名前を決めた。作っているときの名前は「しゅりけん乱れ打ち」。ファイル名・データの名前は midare のまま）：2文字のことばを持った敵の忍者が何人も出てくる。
// 打ち切ると手裏剣が飛んで たおせる。30秒で何人たおせるか。術はなし。
// どの敵をねらうかは 1キー目で決まる（画面の敵は「最初のキー」がかぶらないように出す）
import { RomajiMatcher } from '../logic/romaji.js';
import { pickWord2 } from '../data/words2.js';
import { PUBLIC_NINJAS as NINJAS } from '../data/ninjas.js'; // かくし忍者（神の忍）は敵に出さない。部屋のみんなで同じならびにする
import { sfx } from '../audio/sfx.js';
import { getEquip, getProfile, getSave, recordMidare, grantNinjutsu, hasNinjutsu, setNinjutsu } from '../progress/save.js';
import { getNinjutsu } from '../data/ninjutsu.js';
import { ninjutsuSealHtml } from '../ui/scrollUi.js';
import { loadMidare, submitMidare } from '../online/ranking.js';
import { rankHtml, RANK_PANEL } from './sixty.js';
import { ninjaSvg } from '../ui/ninjaSvg.js';
import { spawnEffect } from '../ui/effects.js';
import { SHURIKEN_SVG } from '../ui/shuriken.js';
import { forestBg, treeLeaf, treeTrunk, bush, PUFF_SVG } from '../ui/forest.js';
import { shareButtonHtml, setupShare, closeSharePanel } from '../ui/share.js';
import { celebrateNinjas } from '../ui/ninjaJoin.js';
import { showTitle } from './title.js';
import { showOnlineMenu } from './online.js';
import { esc, readTypingKey, IME_WARN_HTML, timerBag } from '../ui/typing.js';

export const MIDARE_MS = 30000; // 30秒
export const MIDARE_MISS_STOP_MS = 300; // まちがえると 0.3秒 うごけない
const READY_MS = 3000; // はじまる前の 3・2・1
export const FLY_MS = 150; // 手裏剣が飛ぶ時間
const RESPAWN_MS = 450; // たおしてから、つぎの敵が出るまで
const RECENT = 12; // さいきん出たことばは しばらく出さない
// 敵が出る列（舞台の中の ％。列ごとに 木・しげみ・地面 の3か所があって、敵は そのどこかに出る）
export const LANES = [13, 38, 62, 87];
// 出方：tree＝木のかげから横に出る／bush＝しげみから上に出る／run＝舞台のはしから走ってくる
export const KINDS = ['tree', 'bush', 'run'];
// 2026-12-15 ゆぐ「モグラたたきみたいに出てきたり隠れたり動いたり」→ たおされないと、この時間で かくれる（にげる）
export const LIFE_MIN_MS = 4000;
export const LIFE_MAX_MS = 6500;
const GONE_MS = 700; // かくれる・ふっとぶ動きが終わって、絵を消すまで
const WARP_MS = 1400; // 雷の忍が ドロン！と場所をかえる間かく

export const NAME = 'かくれ忍者をうて！';
// 2026-12-15 ゆぐ：30人以上たおすと、新しい術の巻物をゲット（森の ふくろう仙人から【かくれんぼの術】。はじめての1回だけ）
export const OWL_COUNT = 30;
const OWL_NJ = 'kakurenbo';
// 結果画面に出す「きょうの うでまえ」（Claude の案）
const TITLES = [[30, '森の主'], [25, '達人'], [20, '上忍'], [15, '中忍'], [10, '下忍'], [5, 'かけだし忍者'], [0, '見習い忍者']];
const titleOf = (n) => TITLES.find(([min]) => n >= min)[1];
const countHtml = (r) => `${r.count}<small>人</small>`;

/** クラスのランキングを読んで表にする。もどり値はランキング（読めなければ null） */
async function fillRank(el, alive) {
  const body = el.querySelector('.rank-body');
  try {
    const list = await loadMidare(getProfile().name);
    if (alive()) body.innerHTML = rankHtml(list, countHtml);
    return list;
  } catch (e) {
    if (alive()) body.innerHTML = `<p class="rank-empty">ランキングを読めなかったよ（${esc(e.message || e)}）</p>`;
    return null;
  }
}

// 2026-12-15 ゆぐ「キャラによっては暴れまわったりすぐ消えたりしてほしい」→ 忍者ごとに性格（動き方）がちがう
const PERS = {
  kaze: 'dash', // 風：左右に走りまわる
  koori: 'slide', // 氷：すーっと すべる
  honoo: 'wild', // 炎：あばれまわる（とぶ・回る）
  ryu: 'wild', // 龍：あばれまわる
  tsuki: 'jump', // 月：高くとびはねる
  kaminari: 'warp', // 雷：ドロン！と べつの場所へ うつる
  kage: 'quick', // 影：すぐ消える
  tetsu: 'heavy', // 鉄：どっしり。長くいる
  kiri: 'sneak', // 霧：かくれたり出たり
  sakura: 'jump', // 桜：花びらみたいに とびはねる
  kitsune: 'warp', // きつね：ドロン！と 化ける
  mizu: 'slide', // 水：すーっと 流れる
  kami: 'sneak', // 紙：ひらっと かくれる
};
// entry＝出方・exit＝にげ方（kind＝出た場所しだい：木・しげみなら かくれる、地面なら走る）／free＝出たあと 場所から はなれて動く
const PERS_DEF = {
  dash: { entry: 'run', exit: 'run', free: true },
  slide: { entry: 'run', exit: 'run', free: true },
  wild: { entry: 'kind', exit: 'poof', free: true },
  jump: { entry: 'kind', exit: 'poof', free: true },
  warp: { entry: 'poof', exit: 'poof' },
  quick: { entry: 'poof', exit: 'poof', life: [1800, 2600] },
  heavy: { entry: 'kind', exit: 'kind', life: [6000, 8000] },
  sneak: { entry: 'kind', exit: 'kind', life: [5000, 7000], kinds: ['tree', 'bush'] },
};

/** 敵1人ぶんの計画：どの忍者・どんな性格・どこから出て・何ミリ秒いるか（r は 0〜1 の乱数） */
export function enemyPlan(ninjaIdx, kind, r) {
  const ninjaId = NINJAS[ninjaIdx % NINJAS.length].id;
  const pers = PERS[ninjaId] || 'heavy';
  const d = PERS_DEF[pers];
  if (d.kinds && !d.kinds.includes(kind)) kind = d.kinds[Math.floor(r * d.kinds.length) % d.kinds.length];
  const [lo, hi] = d.life || [LIFE_MIN_MS, LIFE_MAX_MS];
  const byKind = kind === 'run' ? 'run' : 'hide';
  return {
    ninjaId,
    pers,
    kind,
    life: lo + r * (hi - lo),
    entry: d.entry === 'kind' ? byKind : d.entry,
    exit: d.exit === 'kind' ? byKind : d.exit,
    free: !!d.free,
  };
}

// ---------- ひとり用・みんなで対戦（midareRoom.js）で同じ部品 ----------
const sideOf = (i) => (i < LANES.length / 2 ? 'l' : 'r'); // 木は外がわ。走ってくるのも外がわから
const spotOf = (stage, i, kind) => stage.querySelector(`.md-spot[data-lane="${i}"][data-kind="${kind}"]`);

/** 舞台に 森（背景・葉っぱ・木・しげみ）をならべる（列ごとに 3か所。敵は .md-clip の中に入る） */
export function buildScene(stage) {
  stage.insertAdjacentHTML(
    'afterbegin',
    forestBg() + LANES.map((x, i) => `<div class="md-leafwrap s-${sideOf(i)}" style="left:${x}%">${treeLeaf()}</div>`).join(''),
  );
  LANES.forEach((x, i) => {
    for (const kind of KINDS) {
      const spot = document.createElement('div');
      spot.className = `md-spot k-${kind} s-${sideOf(i)}`;
      spot.dataset.lane = i;
      spot.dataset.kind = kind;
      spot.style.left = `${x}%`;
      spot.innerHTML = `<div class="md-clip"></div>${kind === 'tree' ? treeTrunk(i % 2) : kind === 'bush' ? bush(i) : ''}`;
      stage.appendChild(spot);
    }
  });
}

/**
 * 「場所 i の g 人目」の敵の計画。seed が同じなら どの端末でも同じ（みんなで対戦用）
 */
export function genInfo(seed, i, g) {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(g + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  const block = (Math.imul((seed ^ (i * 977)) >>> 0, 0x27d4eb2f) >>> 16) % KINDS.length;
  // 1人ごとに ちがう所から出る
  return enemyPlan((h >>> 10) % NINJAS.length, KINDS[(g + i + block) % KINDS.length], (h % 1000) / 1000);
}

/** ドロン！の けむりを、el のまん中に出す */
export function puffAt(stage, el, timers) {
  const st = stage.getBoundingClientRect();
  const b = (el.querySelector('.md-ninja') || el).getBoundingClientRect();
  const puff = document.createElement('div');
  puff.className = 'md-puff';
  puff.innerHTML = PUFF_SVG;
  puff.style.left = `${(b.left + b.width / 2 - st.left).toFixed(0)}px`;
  puff.style.top = `${(b.top + b.height / 2 - st.top).toFixed(0)}px`;
  stage.appendChild(puff);
  timers.later(() => puff.remove(), 480);
}

/** 舞台のはし（外がわ）までのきょりを計って、走る動きの CSS に渡す */
function setRun(stage, spot, e) {
  const st = stage.getBoundingClientRect();
  const sp = spot.getBoundingClientRect();
  const d = spot.classList.contains('s-l') ? -(sp.right - st.left + 12) : st.right - sp.left + 12;
  const ms = Math.round(Math.min(620, Math.max(260, Math.abs(d) / 1.1)));
  e.style.setProperty('--run', `${d.toFixed(0)}px`);
  e.style.setProperty('--run-ms', `${ms}ms`);
  return ms;
}

/** 雷の忍：ドロン！と、同じ列の べつの場所へ うつる（打ち切られた・にげた あとは やめる） */
function warpLoop(stage, i, e, kind, timers) {
  timers.later(() => {
    if (!e.isConnected || e.matches('.out, .hit')) return;
    if (!e.classList.contains('done')) {
      puffAt(stage, e, timers);
      kind = KINDS[(KINDS.indexOf(kind) + 1) % KINDS.length];
      const spot = spotOf(stage, i, kind);
      setRun(stage, spot, e);
      spot.querySelector('.md-clip').appendChild(e); // 入れなおすと、出る動きが もう一度はじまる
    }
    warpLoop(stage, i, e, kind, timers);
  }, WARP_MS);
}

/** 敵を1人、i 番目の列に出す（plan＝enemyPlan・genInfo の答え） */
export function makeEnemy(stage, i, plan, timers) {
  const spot = spotOf(stage, i, plan.kind);
  const e = document.createElement('div');
  e.className = `md-enemy p-${plan.pers} in-${plan.entry} x-${plan.exit}`;
  e.innerHTML = `
    <div class="md-wob">
      <div class="md-sign"><div class="md-kana"></div><div class="md-roma"></div></div>
      ${ninjaSvg(plan.ninjaId, { cls: 'md-ninja' })}
    </div>`;
  const runMs = setRun(stage, spot, e);
  const clip = spot.querySelector('.md-clip');
  clip.classList.remove('free');
  clip.appendChild(e);
  if (plan.entry === 'poof') puffAt(stage, e, timers);
  // 出てきたあとは、かくれ場所の わく を外して 自由に動けるようにする
  if (plan.free) {
    timers.later(() => {
      if (e.isConnected && !e.classList.contains('out')) e.parentNode.classList.add('free');
    }, (plan.entry === 'run' ? runMs : 300) + 40);
  }
  if (plan.pers === 'warp') warpLoop(stage, i, e, plan.kind, timers);
  return e;
}

/** たおされずに にげる：かくれ場所へ もどる／走ってにげる／ドロン！と消える（性格しだい） */
export function hideEnemy(e, timers) {
  e.classList.remove('locked');
  const stage = e.closest('.md-stage');
  if (stage && e.classList.contains('x-poof')) puffAt(stage, e, timers);
  e.classList.add('out');
  timers.later(() => e.remove(), GONE_MS);
}

/** 札の色分け（打った所） */
export function drawEnemy(e, kana, matcher) {
  const k = matcher.kanaDone;
  const rest = matcher.rest;
  e.querySelector('.md-kana').innerHTML = `<span class="done">${esc(kana.slice(0, k))}</span>${esc(kana.slice(k))}`;
  e.querySelector('.md-roma').innerHTML =
    `<span class="typed">${esc(matcher.typed)}</span>` +
    (rest ? `<span class="next">${esc(rest[0])}</span><span class="rest">${esc(rest.slice(1))}</span>` : '');
}

/** 手裏剣を fromEl（投げる忍者）から 敵へ飛ばして当てる。effect＝当たったときのエフェクト（自分のときだけ） */
export function throwShuriken(stage, fromEl, enemyEl, timers, effect = null) {
  const st = stage.getBoundingClientRect();
  const a = fromEl.getBoundingClientRect();
  const b = enemyEl.querySelector('.md-ninja').getBoundingClientRect();
  const shk = document.createElement('div');
  shk.className = 'md-shk';
  shk.innerHTML = SHURIKEN_SVG;
  shk.style.setProperty('--sx', `${(a.left + a.width / 2 - st.left).toFixed(1)}px`);
  shk.style.setProperty('--sy', `${(a.top + a.height * 0.3 - st.top).toFixed(1)}px`);
  shk.style.setProperty('--ex', `${(b.left + b.width / 2 - st.left).toFixed(1)}px`);
  shk.style.setProperty('--ey', `${(b.top + b.height * 0.45 - st.top).toFixed(1)}px`);
  shk.style.setProperty('--fly', `${FLY_MS}ms`);
  stage.appendChild(shk);
  fromEl.classList.remove('throw');
  void fromEl.offsetWidth;
  fromEl.classList.add('throw');
  sfx.whoosh();
  timers.later(() => {
    shk.remove();
    enemyEl.classList.add('hit');
    sfx.thunk();
    if (effect) spawnEffect(effect, b.left + b.width / 2, b.top + b.height * 0.45);
    timers.later(() => enemyEl.remove(), GONE_MS);
  }, FLY_MS);
}

/** はじめの画面：ルールと自己ベスト。start: true なら すぐ はじめる（もう一回） */
export function showMidare(el, go, { start = false } = {}) {
  if (start) return playMidare(el, go);
  const b = getSave().midare.best;
  el.innerHTML = `
    <section class="sixty iz-home md-home panel-page">
      <h2>${NAME}</h2>
      <div class="sixty-body">
        <div class="sixty-left panel">
          <p class="sixty-lead">30秒で 何人 たおせるかな？</p>
          <ul class="sixty-rules">
            <li>敵の忍者が 2文字のことばを持って出てくる。打ち切ると 手裏剣が飛ぶ！</li>
            <li>ほうっておくと にげる。あばれる忍者や すぐ消える忍者も！</li>
            <li>まちがえると 0.3秒 うごけない。術は使えないよ</li>
            <li>結果は クラスのランキングに 登録されるよ</li>
            <li class="biwa-rule">${hasNinjutsu(OWL_NJ) ? 'ふくろう仙人から【かくれんぼの術】を授かった！' : `${OWL_COUNT}人 たおすと、森の ふくろう仙人から ひみつの忍術を授かる…`}</li>
          </ul>
          <div class="my-best"><span>自己ベスト</span><b>${b ? `${b.count}<small>人</small>` : '<small>まだなし</small>'}</b></div>
          <div class="buttons">
            <button class="btn primary big" type="button" data-act="start">ひとりで <kbd>Enter</kbd></button>
            <button class="btn big" type="button" data-act="room">みんなで取り合い <kbd>M</kbd></button>
            <button class="btn" type="button" data-act="back">もどる <kbd>Esc</kbd></button>
          </div>
        </div>
        ${RANK_PANEL()}
      </div>
    </section>
  `;
  let alive = true;
  fillRank(el, () => alive);
  el.querySelector('[data-act="start"]').addEventListener('click', () => go(playMidare));
  el.querySelector('[data-act="back"]').addEventListener('click', () => go(showTitle));
  el.querySelector('[data-act="room"]').addEventListener('click', () => go(showOnlineMenu, { mode: 'midare' }));
  const onKey = (e) => {
    if (e.key === 'Enter') {
      if (document.activeElement?.matches?.('button')) return; // えらんでいるボタンにまかせる
      e.preventDefault();
      go(playMidare);
    } else if (e.key === 'm' || e.key === 'M') go(showOnlineMenu, { mode: 'midare' });
    else if (e.key === 'Escape') go(showTitle);
  };
  window.addEventListener('keydown', onKey);
  return () => {
    alive = false;
    window.removeEventListener('keydown', onKey);
  };
}

/** 30秒のプレイ */
function playMidare(el, go) {
  const p = getProfile();
  const eq = getEquip();
  el.innerHTML = `
    <section class="play midare" data-nav="off">
      <div class="status">
        <div class="pill timer">のこり <b class="left">${(MIDARE_MS / 1000).toFixed(1)}</b> 秒</div>
        <div class="pill count">たおした <b class="cnt">0</b> 人</div>
        <div class="pill">ミス <b class="miss">0</b></div>
      </div>
      <div class="md-stage">
        <div class="md-me">${ninjaSvg(p.ninja, { color: eq.color, costume: eq.costume, cls: 'md-me-ninja' })}</div>
        <div class="md-count"></div>
      </div>
      ${IME_WARN_HTML}
      <div class="play-foot"><button class="btn small" type="button" data-act="quit">やめる</button></div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);
  const stage = $('.md-stage');
  const meEl = $('.md-me');
  const countEl = $('.md-count');
  const leftEl = $('.left');
  const cntEl = $('.cnt');
  const missEl = $('.miss');
  const imeWarn = $('.ime-warn');
  $('[data-act="quit"]').addEventListener('click', () => go(showMidare));
  stage.addEventListener('animationend', (e) => {
    if (e.animationName === 'shake') stage.classList.remove('shake');
  });

  buildScene(stage);
  const slots = LANES.map(() => null); // { el, word, matcher, alive }
  const lastKind = LANES.map(() => '');
  const recent = [];
  let lock = null; // いま ねらっている敵
  let phase = 'ready'; // ready | play | end | result
  let t0 = 0;
  let count = 0;
  let keys = 0;
  let miss = 0;
  let stopUntil = 0;
  let endTimer = 0;
  let raf = 0;
  let alive = true;
  const killed = {}; // たおした数（忍者ごと。結果画面に ならべる）
  const timers = timerBag();

  const draw = (s) => drawEnemy(s.el, s.word.kana, s.matcher);

  function spawn(i) {
    if (phase !== 'play') return;
    const onScreen = slots.filter((s) => s && s.alive).map((s) => s.word);
    const word = pickWord2(onScreen, recent);
    recent.push(word.kana);
    if (recent.length > RECENT) recent.shift();
    // 前とちがう所から出す
    const kinds = KINDS.filter((k) => k !== lastKind[i]);
    const plan = enemyPlan(Math.floor(Math.random() * NINJAS.length), kinds[Math.floor(Math.random() * kinds.length)], Math.random());
    lastKind[i] = plan.kind;
    const e = makeEnemy(stage, i, plan, timers);
    const s = { el: e, word, matcher: new RomajiMatcher(word.kana), alive: true, ninja: plan.ninjaId };
    slots[i] = s;
    draw(s);
    timers.later(() => escape(s), plan.life);
  }

  /** たおされないまま時間がたった → かくれて、べつの敵が出る（打っているとちゅうの敵は にげない） */
  function escape(s) {
    if (phase !== 'play' || !s.alive || lock === s) return;
    s.alive = false;
    hideEnemy(s.el, timers);
    const i = slots.indexOf(s);
    timers.later(() => spawn(i), RESPAWN_MS);
  }

  function kill(s) {
    s.alive = false;
    s.el.classList.remove('locked');
    s.el.classList.add('done');
    count++;
    killed[s.ninja] = (killed[s.ninja] || 0) + 1;
    cntEl.textContent = count;
    const pill = $('.pill.count');
    pill.classList.remove('pop');
    void pill.offsetWidth;
    pill.classList.add('pop');
    throwShuriken(stage, meEl, s.el, timers, eq.effect);
    const i = slots.indexOf(s);
    timers.later(() => spawn(i), RESPAWN_MS);
  }

  const leftMs = () => Math.max(0, MIDARE_MS - (performance.now() - t0));
  function tick() {
    if (phase !== 'play') return;
    const left = leftMs();
    leftEl.textContent = (left / 1000).toFixed(1);
    $('.timer').classList.toggle('hurry', left <= 5000);
    raf = requestAnimationFrame(tick);
  }

  function start() {
    phase = 'play';
    countEl.innerHTML = '';
    sfx.go();
    LANES.forEach((_, i) => timers.later(() => spawn(i), i * 140));
    t0 = performance.now();
    endTimer = setTimeout(finish, MIDARE_MS); // 終わりはタイマーで決める（画面の描きかえが止まってもずれない）
    tick();
  }

  function finish() {
    if (phase !== 'play') return;
    phase = 'end';
    cancelAnimationFrame(raf);
    leftEl.textContent = '0.0';
    lock?.el.classList.remove('locked');
    lock = null;
    stage.classList.add('over');
    countEl.innerHTML = '<div class="md-over">そこまで！</div>';
    sfx.finish();
    timers.later(showResult, 900);
  }

  let shareFn = null;
  function showResult() {
    phase = 'result';
    const prev = getSave().midare.best;
    const isBest = recordMidare(count, miss);
    const acc = keys + miss ? Math.round((keys / (keys + miss)) * 100) : 100;
    const kps = (keys / (MIDARE_MS / 1000)).toFixed(1);
    const hadOwl = hasNinjutsu(OWL_NJ);
    const gotOwl = count >= OWL_COUNT && grantNinjutsu(OWL_NJ); // 30人以上で、はじめての1回だけ授かる
    const owl = getNinjutsu(OWL_NJ);
    const title = titleOf(count);
    // たおした忍者を、森の地面に ならべる
    const downs = NINJAS.filter((n) => killed[n.id])
      .map((n, i) => `<span class="md-down" style="--i:${i}">${ninjaSvg(n.id, { cls: 'md-down-ninja' })}<b>×${killed[n.id]}</b></span>`)
      .join('');
    el.innerHTML = `
      <section class="sixty md-result panel-page result">
        <div class="sixty-body">
          <div class="sixty-left panel md-res">
            <div class="md-res-scene">
              ${forestBg('xMidYMid slice')}
              <h2 class="md-res-head">そこまで！</h2>
              <div class="md-res-hero">${ninjaSvg(p.ninja, { color: eq.color, costume: eq.costume, cls: 'md-res-ninja' })}</div>
              <div class="md-res-downs">${downs || '<span class="md-res-none">つぎは 1人 たおしてみよう</span>'}</div>
            </div>
            <div class="md-res-main">
              <div class="sixty-score"><b class="md-res-num">0</b><small>人</small></div>
              <div class="md-res-side">
                <span class="md-res-title"><small>きょうの うでまえ</small><b>${title}</b></span>
                <p class="best-line">${
                  isBest
                    ? `<b class="new-best">自己ベスト更新！</b>${prev ? ` これまで ${prev.count}人` : ''}`
                    : prev
                      ? `自己ベスト ${prev.count}人`
                      : ''
                }</p>
              </div>
            </div>
            ${
              gotOwl
                ? `<div class="biwa-gift">${ninjutsuSealHtml(owl)}<div><b>ふくろう仙人から【${esc(owl.name)}】を授かった！</b><small>${esc(owl.desc)}</small></div><button class="btn small" type="button" data-act="set-owl">セットする</button></div>`
                : hadOwl
                  ? ''
                  : `<div class="md-owl-bar" style="--pct:${Math.min(100, Math.round((count / OWL_COUNT) * 100))}%"><span>ふくろう仙人の ひみつの術まで</span><i></i><b>あと ${OWL_COUNT - count}人</b></div>`
            }
            <div class="stats">
              <div class="stat"><span>打ったキー</span><b>${keys}</b></div>
              <div class="stat"><span>1秒に</span><b>${kps}<small>回</small></b></div>
              <div class="stat"><span>ミス</span><b>${miss}<small>回</small></b></div>
              <div class="stat"><span>正確さ</span><b>${acc}<small>%</small></b></div>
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
    // 人数を 0 から数え上げる
    const numEl = el.querySelector('.md-res-num');
    const steps = Math.min(count, 18);
    for (let i = 1; i <= steps; i++) {
      timers.later(() => {
        numEl.textContent = Math.round((count * i) / steps);
        if (i === steps) sfx.thunk();
        else sfx.type();
      }, 250 + i * 40);
    }
    el.querySelector('[data-act="set-owl"]')?.addEventListener('click', (e) => {
      setNinjutsu(OWL_NJ);
      sfx.finish();
      e.currentTarget.textContent = 'セットした！';
      e.currentTarget.disabled = true;
    });
    // クラスのランキングに送る
    const msg = el.querySelector('.send-msg');
    (async () => {
      try {
        const r = await submitMidare(p, eq, { count, miss });
        const list = await fillRank(el, () => alive);
        if (!alive) return;
        const i = list ? list.findIndex((x) => x.mine) : -1;
        msg.innerHTML =
          i >= 0
            ? `${r.saved ? 'ランキングに記録したよ！' : 'ランキングはこれまでの記録のまま。'} いま <b>${i + 1}位</b>（${list.length}人中）`
            : 'ランキングに記録したよ！';
      } catch {
        if (!alive) return;
        msg.textContent = 'つながらなかったので、ランキングには送れなかったよ（自己ベストはこの端末に残っています）';
        fillRank(el, () => alive);
      }
    })();
    el.querySelector('[data-act="again"]').addEventListener('click', () => go(showMidare, { start: true }));
    el.querySelector('[data-act="title"]').addEventListener('click', () => go(showTitle));
    celebrateNinjas(el); // あたらしい忍者が仲間になったら お祝い
    shareFn = setupShare(
      el,
      {
        mode: NAME,
        headline: `${count}人`,
        sub: isBest ? '自己ベスト更新！' : '30秒で たおした敵',
        lines: [`きょうの うでまえ：${title}`, `打ったキー ${keys}・1秒に${kps}回・正確さ ${acc}%`],
        name: p.name,
        ninja: p.ninja,
        color: eq.color,
        costume: eq.costume,
      },
      `はやうち忍者の ${NAME}で ${count}人 たおした！${isBest ? '（自己ベスト）' : ''}`
    );
  }

  function onMiss() {
    miss++;
    missEl.textContent = miss;
    sfx.miss();
    stage.classList.remove('shake');
    void stage.offsetWidth;
    stage.classList.add('shake');
    stopUntil = performance.now() + MIDARE_MISS_STOP_MS;
    stage.classList.add('stopped');
    timers.later(() => {
      if (performance.now() >= stopUntil - 5) stage.classList.remove('stopped');
    }, MIDARE_MISS_STOP_MS);
  }

  function onKey(e) {
    if (phase === 'result') {
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shareFn?.();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        go(showMidare, { start: true });
      } else if (e.key === 'Escape') go(showTitle);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      go(showMidare);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); // ページが動かないように
    const k = readTypingKey(e);
    if (!k) return;
    if (k.ime) {
      imeWarn.hidden = false;
      return;
    }
    imeWarn.hidden = true;
    if (phase !== 'play') return;
    e.preventDefault();
    if (performance.now() < stopUntil) return; // ミスのあと 0.3秒は打てない
    const ch = k.char.toLowerCase();
    // ねらっている敵がいなければ、1キー目で決める
    if (!lock) lock = slots.find((s) => s && s.alive && s.word.keys.has(ch)) || null;
    if (!lock || !lock.matcher.input(ch)) {
      onMiss();
      return;
    }
    keys++;
    sfx.type();
    lock.el.classList.add('locked');
    draw(lock);
    if (lock.matcher.done) {
      const s = lock;
      lock = null;
      kill(s);
    }
  }

  window.addEventListener('keydown', onKey);
  // 3・2・1 で はじまる
  for (let i = 0; i < 3; i++) {
    timers.later(() => {
      countEl.innerHTML = `<div class="md-num">${3 - i}</div>`;
      sfx.count();
    }, (i * READY_MS) / 3);
  }
  timers.later(start, READY_MS);

  return () => {
    alive = false;
    window.removeEventListener('keydown', onKey);
    closeSharePanel();
    cancelAnimationFrame(raf);
    clearTimeout(endTimer);
    timers.clear();
  };
}
