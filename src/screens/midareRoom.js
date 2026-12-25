// かくれ忍者をうて！（もとの名前：しゅりけん乱れ打ち）：部屋でみんなと取り合い（2〜4人）。部屋づくり・待合室は「みんなでたいせん」（online.js）と同じ。
// 2026-12-15 ゆぐ：「1つの場面で取り合い」＝みんなの画面に同じ敵が出て、先に打ち切った人が その敵を取る。30秒で何人 取れたか
// 部屋のデータ（rooms/{code}）は meta.mode が 'midare' で、
//   md/seed     ことばの順番を決める数（ホストが1回だけ書く）
//   md/startAt  はじまるサーバー時刻（ここから 30秒）
//   md/kills/{場所}_{何人目}  { uid, at } … 早い者勝ち（サーバーが先に受けつけた1人だけ書ける。db.claim）
// 敵は「場所ごとの ことばの順番」（words2.js の roomSequences）と kills だけで決まるので、ホストがいなくても止まらない
// 2026-12-15 ゆぐ「モグラたたきみたいに」：敵は たおされないと 4〜6.5秒で かくれて、つぎの敵に かわる。
//   出る所・いる時間も seed から決まる（midare.js の genInfo）ので、全員の画面で 同じ時に 同じ所から出る（laneState）
import { ONLINE } from '../online/config.js';
import { getDb, watchRoom, leaveRoom, sortedMembers, activeMembers, effectiveHost, pathOf, endPresence, createRejoinWatch } from '../online/room.js';
import { setNetBanner } from '../ui/netBanner.js';
import { RomajiMatcher } from '../logic/romaji.js';
import { roomSequences } from '../data/words2.js';
import { NINJAS } from '../data/ninjas.js';
import { recordMidareRoom, getProfile, getEquip } from '../progress/save.js';
import { shareButtonHtml, setupShare, closeSharePanel } from '../ui/share.js';
import { celebrateNinjas } from '../ui/ninjaJoin.js';
import { ninjaSvg } from '../ui/ninjaSvg.js';
import { scrollGainHtml } from '../ui/scrollUi.js';
import { sfx } from '../audio/sfx.js';
import { esc, readTypingKey, IME_WARN_HTML, timerBag } from '../ui/typing.js';
import { showTitle } from './title.js';
import { MIDARE_MS, MIDARE_MISS_STOP_MS, LANES, NAME, buildScene, genInfo, makeEnemy, hideEnemy, drawEnemy, throwShuriken, showMidare } from './midare.js';

const READY_MS = 3000; // 3・2・1
const LEAD_MS = 1200; // スタートを押してから 3・2・1 が出るまで（全員に届くよゆう）
const RESPAWN_MS = 600; // たおされてから、つぎの敵が出るまで（サーバー時刻でそろえる）
const DONE_GRACE_MS = 1200; // 30秒たってから結果を決めるまで（さいごの1人が届くのを待つ）
const FORCE_DONE_MS = 5000; // ホストが結果を決めないとき、だれでも「おわり」にできるまでの時間
const RESULT_DELAY_MS = 900;

export function showMidareRoom(el, go, { code }) {
  el.innerHTML = `
    <section class="play midare md-room" data-nav="off">
      <div class="status">
        <div class="pill timer">のこり <b class="left">${(MIDARE_MS / 1000).toFixed(1)}</b> 秒</div>
        <div class="pill">早い者勝ち！ 先に打った人が 取る</div>
        <div class="pill">部屋 <b>${esc(code)}</b></div>
      </div>
      <div class="md-stage">
        <div class="md-players"></div>
        <div class="md-count"><div class="md-wait">じゅんび中…</div></div>
      </div>
      ${IME_WARN_HTML}
      <div class="play-foot"><button class="btn small" type="button" data-act="quit">部屋から出る</button></div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);
  const stage = $('.md-stage');
  const playersEl = $('.md-players');
  const countEl = $('.md-count');
  const leftEl = $('.left');
  const imeWarn = $('.ime-warn');
  stage.addEventListener('animationend', (e) => {
    if (e.animationName === 'shake') stage.classList.remove('shake');
  });

  buildScene(stage);
  let db = null;
  let myUid = null;
  let room = null;
  let stop = null;
  let closed = false;
  let overShown = false;
  let removeScheduled = false;
  let startRequested = false;
  let builtKey = '';
  let phase = 'load'; // load | ready | play | end | over
  let startAt = 0;
  let seqs = null; // 場所ごとの ことばの順番
  const views = LANES.map(() => null); // 画面に出ている敵 { gen, el, kana, matcher, state: 'alive'|'dying'|'gone' }
  const wake = LANES.map(() => 0); // つぎに見なおす時刻（列ごと）
  let lock = null;
  let stopUntil = 0;
  let keys = 0;
  let miss = 0;
  let raf = 0;
  let lastScores = {};
  const timers = timerBag();
  const hostTimers = timerBag();

  const isGone = (m) => !m || !m.online || m.left;
  const killId = (i, g) => `${i}_${g}`;
  const killsOf = (r) => r?.md?.kills || {};
  const playerEl = (uid) => playersEl.querySelector(`.md-p[data-uid="${uid}"]`);
  const leftMs = () => Math.max(0, startAt + MIDARE_MS - db.now());

  function scoresOf(r) {
    const s = {};
    for (const [uid] of sortedMembers(r)) s[uid] = 0;
    for (const k of Object.values(killsOf(r))) if (k?.uid) s[k.uid] = (s[k.uid] || 0) + 1;
    return s;
  }

  // ---------- 画面 ----------
  /** 下に、参加している忍者をならべる（自分はまん中に近い所ではなく、入った順のまま。自分には しるし） */
  function buildPlayers() {
    const ms = sortedMembers(room);
    const key = ms.map(([u]) => u).join(',');
    if (key === builtKey) return;
    builtKey = key;
    playersEl.className = `md-players n${ms.length}`;
    playersEl.innerHTML = ms
      .map(
        ([uid, m]) => `
      <div class="md-p ${uid === myUid ? 'me' : ''}" data-uid="${esc(uid)}">
        ${ninjaSvg(m.ninja, { color: m.color, costume: m.costume, cls: 'md-p-ninja' })}
        <div class="md-tag"><b class="md-p-name">${esc(m.name)}</b><span class="md-p-cnt">0</span><small>人</small></div>
      </div>`
      )
      .join('');
  }

  function drawPlayers() {
    buildPlayers();
    const scores = scoresOf(room);
    for (const [uid, m] of sortedMembers(room)) {
      const p = playerEl(uid);
      if (!p) continue;
      const c = p.querySelector('.md-p-cnt');
      if (+c.textContent !== scores[uid]) {
        c.textContent = scores[uid];
        if (scores[uid] > (lastScores[uid] || 0)) {
          const tag = p.querySelector('.md-tag');
          tag.classList.remove('pop');
          void tag.offsetWidth;
          tag.classList.add('pop');
        }
      }
      p.classList.toggle('gone', isGone(m));
    }
    lastScores = scores;
  }

  /** 敵の上に、短いことばを うかせる（とられた！・おしい！） */
  function floatText(enemyEl, text) {
    const f = document.createElement('div');
    f.className = 'md-float';
    f.textContent = text;
    const st = stage.getBoundingClientRect();
    const b = enemyEl.getBoundingClientRect();
    f.style.left = `${(b.left + b.width / 2 - st.left).toFixed(0)}px`;
    f.style.top = `${(b.top - st.top).toFixed(0)}px`;
    stage.appendChild(f);
    timers.later(() => f.remove(), 1150);
  }

  // ---------- 敵（場所 i の g 人目） ----------
  function spawn(i, g) {
    if (phase !== 'play') return;
    const seq = seqs[i];
    const kana = seq[g % seq.length].kana;
    const elm = makeEnemy(stage, i, genInfo(room.md.seed, i, g), timers);
    const v = { gen: g, el: elm, kana, matcher: new RomajiMatcher(kana), state: 'alive' };
    views[i] = v;
    drawEnemy(elm, kana, v.matcher);
  }

  /**
   * 列 i は、いま 何人目が出ているか。
   * g 人目は「前の敵が たおされた（か、にげた）時刻＋RESPAWN_MS」に出て、たおされなければ life たつと にげる。
   * はじまる時刻・kills・seed だけから計算するので、どの端末でも同じ答えになる
   */
  function laneState(i, now) {
    const kills = killsOf(room);
    let g = 0;
    let T = startAt;
    for (let n = 0; n < 400; n++) {
      const k = kills[killId(i, g)];
      const esc = T + genInfo(room.md.seed, i, g).life;
      if (!k && now < esc) return { g, alive: true, until: esc };
      const next = (k ? Math.min(k.at || esc, esc) : esc) + RESPAWN_MS;
      if (now < next) return { g, alive: false, until: next };
      g++;
      T = next;
    }
    return { g, alive: false, until: now + 1000 };
  }

  /** 部屋のデータ（kills）と時刻に合わせて、画面の敵をそろえる */
  function sync() {
    if (phase !== 'play' || !room) return;
    const kills = killsOf(room);
    const now = db.now();
    LANES.forEach((_, i) => {
      const st = laneState(i, now);
      const v = views[i];
      if (v && v.state !== 'gone') {
        const k = kills[killId(i, v.gen)];
        if (k) onKilled(v, k);
        else if (v.state === 'alive' && lock !== v && (st.g > v.gen || !st.alive)) {
          // たおされないまま時間がたった → かくれる（自分が打っているとちゅうの敵は、打ち終わるまで のこる）
          v.state = 'gone';
          hideEnemy(v.el, timers);
        }
      }
      const cur = views[i];
      if (st.alive && (!cur || (cur.state === 'gone' && (cur.gen < st.g || cur.failed)))) spawn(i, st.g);
      if (wake[i] !== st.until) {
        wake[i] = st.until;
        timers.later(sync, Math.max(0, st.until - now) + 15);
      }
    });
  }

  /** だれかが その敵を取った（自分のも ここに届く） */
  function onKilled(v, k) {
    const mine = k.uid === myUid;
    if (v.state === 'alive') {
      // ほかの人が先に取った（自分が打っているとちゅうなら、とられた！）
      if (lock === v) {
        lock = null;
        floatText(v.el, 'とられた！');
        sfx.lose();
      }
      v.el.classList.remove('locked');
      v.el.classList.add('done');
      const from = playerEl(k.uid);
      if (from) throwShuriken(stage, from, v.el, timers);
      else v.el.classList.add('hit');
    } else if (!mine) {
      // 自分も打ち切ったけれど、ほかの人のほうが先だった
      floatText(v.el, 'おしい！');
      sfx.lose();
    } else sfx.clear();
    v.state = 'gone';
  }

  /** 自分が打ち切った：すぐ手裏剣を投げて、「取った」を送る（早い者勝ち） */
  function finishWord(v) {
    const i = views.indexOf(v);
    v.state = 'dying';
    v.el.classList.remove('locked');
    v.el.classList.add('done');
    const me = playerEl(myUid);
    if (me) throwShuriken(stage, me, v.el, timers, getEquip().effect);
    const id = killId(i, v.gen);
    Promise.resolve(db.claim(pathOf(code, `md/kills/${id}`), { uid: myUid, at: db.now() }))
      .catch(() => false)
      .then((ok) => {
        // 送れなかったのに だれも取っていない（通信のつごう）→ まだ その敵の番なら 出しなおす
        if (ok || closed || phase !== 'play' || views[i] !== v) return;
        timers.later(() => {
          if (phase !== 'play' || views[i] !== v || v.state !== 'dying' || killsOf(room)[id]) return;
          v.state = 'gone';
          v.failed = true;
          sync();
        }, 400);
      });
  }

  // ---------- はじまり・おわり ----------
  function setupGame() {
    startAt = room.md.startAt;
    seqs = roomSequences(room.md.seed);
    phase = 'ready';
    const until = (t) => Math.max(0, t - db.now());
    for (let n = 3; n >= 1; n--) {
      const at = startAt - n * (READY_MS / 3);
      if (at - db.now() > -300)
        timers.later(() => {
          if (phase !== 'ready') return;
          countEl.innerHTML = `<div class="md-num">${n}</div>`;
          sfx.count();
        }, until(at));
    }
    timers.later(startPlay, until(startAt));
    timers.later(endPlay, until(startAt + MIDARE_MS));
    // 30秒たって少し待ったら、結果を決める（ホストの仕事。ホストがいなければ、かわりの人）
    hostTimers.later(() => room && onRoom(room), until(startAt + MIDARE_MS + DONE_GRACE_MS) + 30);
    // それでも決まらない（ホストの画面が止まっている など）ときは、だれでも「おわり」にできる
    hostTimers.later(() => {
      if (room && !overShown && !closed && room.meta.status !== 'done') db.update(pathOf(code, 'meta'), { status: 'done' });
    }, until(startAt + MIDARE_MS + FORCE_DONE_MS));
  }

  function startPlay() {
    if (phase !== 'ready') return;
    phase = 'play';
    countEl.innerHTML = '';
    sfx.go();
    sync();
    tick();
  }

  function tick() {
    if (phase !== 'play') return;
    const left = leftMs();
    leftEl.textContent = (left / 1000).toFixed(1);
    $('.timer').classList.toggle('hurry', left <= 5000);
    raf = requestAnimationFrame(tick);
  }

  function endPlay() {
    if (phase !== 'play' && phase !== 'ready') return;
    phase = 'end';
    cancelAnimationFrame(raf);
    leftEl.textContent = '0.0';
    lock?.el.classList.remove('locked');
    lock = null;
    stage.classList.add('over');
    countEl.innerHTML = '<div class="md-over">そこまで！</div>';
    sfx.finish();
  }

  function overState() {
    if (!room || room.meta.status === 'lobby') return null;
    const me = room.members?.[myUid];
    if (!me || me.left) return 'cut'; // 部屋に自分がいない
    if (room.meta.status === 'done') return 'time';
    // 通信がきれた人も、少しの間は「まだいる」と数える
    const here = new Set([...activeMembers(room).map(([u]) => u), ...rejoin.waiting()]);
    if (here.size < ONLINE.minPlayers) return 'alone';
    return null;
  }

  const rejoin = createRejoinWatch(() => {
    if (!closed && room) onRoom(room);
  });
  function drawWaiting() {
    const names = rejoin
      .waiting()
      .filter((u) => u !== myUid)
      .map((u) => room?.members?.[u]?.name || '？');
    setNetBanner('wait', names.length ? `${names.join('・')} の通信が きれているよ（もどれば また打てる）` : null);
  }

  let shareFn = null;
  function showResult(snapshot, reason) {
    phase = 'over';
    timers.clear();
    cancelAnimationFrame(raf);
    const scores = scoresOf(snapshot);
    // とちゅうで部屋を出た人は、取った数があっても順位なし（通信がきれただけの人は、取った数のまま）
    const all = sortedMembers(snapshot).map(([uid, m]) => ({ uid, m, pts: scores[uid] || 0, gone: !m || m.left }));
    const byPts = (a, b) => b.pts - a.pts;
    const stay = all.filter((r) => !r.gone).sort(byPts);
    const gone = all.filter((r) => r.gone).sort(byPts);
    let rank = 0;
    stay.forEach((r, i) => {
      if (i === 0 || r.pts < stay[i - 1].pts) rank = i + 1; // 同じ数は同じ順位
      r.rank = rank;
    });
    const ranked = [...stay, ...gone];
    const me = ranked.find((r) => r.uid === myUid);
    const iGone = !me || me.gone;
    const myRank = iGone ? ranked.length : me.rank;
    const win = myRank === 1 && !iGone && me.pts > 0;
    if (win) sfx.finish();
    else sfx.matchLose();
    const scrolls = recordMidareRoom(win ? 1 : Math.max(2, myRank));
    const acc = keys + miss ? Math.round((keys / (keys + miss)) * 100) : 100;
    el.innerHTML = `
      <section class="sixty inazuma panel-page result iz-duel-result">
        <div class="sixty-left panel">
          <h2 class="${win ? 'win' : 'lose'}">${iGone ? '負け' : win ? '1位！' : `${myRank}位`}</h2>
          ${reason === 'alone' ? '<p class="best-line">ほかの人がぬけたので、ここでおしまい</p>' : ''}
          <ol class="rank-list iz-room-rank">
            ${ranked
              .map(
                (r) => `
              <li class="rk ${r.uid === myUid ? 'me' : ''} ${!r.gone && r.rank <= 3 ? `top${r.rank}` : ''}">
                <span class="rk-no">${r.gone ? '-' : r.rank}</span>
                ${ninjaSvg(r.m.ninja, { color: r.m.color, costume: r.m.costume, cls: 'rk-ninja' })}
                <b class="rk-name">${esc(r.m.name)}${r.gone ? '<small>（ぬけた）</small>' : ''}</b>
                <span class="rk-w">${r.pts}<small>人</small></span>
              </li>`
              )
              .join('')}
          </ol>
          ${scrollGainHtml(scrolls)}
          <p class="send-msg">打ったキー <b>${keys}</b>・ミス ${miss}回・正確さ ${acc}%</p>
        </div>
        <div class="buttons result-foot">
          <button class="btn primary" type="button" data-act="md">かくれ忍者へ <kbd>Enter</kbd></button>
          ${shareButtonHtml()}
          <button class="btn" type="button" data-act="title">タイトルへ</button>
        </div>
      </section>
    `;
    const myM = snapshot.members?.[myUid] || getProfile();
    const myEq = getEquip();
    celebrateNinjas(el); // あたらしい忍者が仲間になったら お祝い
    shareFn = setupShare(
      el,
      {
        mode: `${NAME}・みんなで取り合い ${ranked.length}人`,
        headline: iGone ? '負け…' : `${myRank}位${win ? '！' : ''}`,
        sub: `${me?.pts ?? 0}人 たおした（30秒）`,
        lines: [`打ったキー ${keys}・正確さ ${acc}%`],
        name: myM.name,
        ninja: myM.ninja,
        color: myM.color || myEq.color,
        costume: myM.costume || myEq.costume,
        win,
      },
      iGone ? `はやうち忍者の ${NAME}に ${ranked.length}人で ちょうせん！` : `はやうち忍者の ${NAME}で ${ranked.length}人中 ${myRank}位！`
    );
    el.querySelector('[data-act="md"]').addEventListener('click', () => go(showMidare));
    el.querySelector('[data-act="title"]').addEventListener('click', () => go(showTitle));
  }

  function showGone() {
    phase = 'over';
    closed = true;
    stop?.();
    timers.clear();
    hostTimers.clear();
    cancelAnimationFrame(raf);
    rejoin.clear();
    setNetBanner('wait', null);
    el.innerHTML = `
      <section class="result panel-page">
        <h2>部屋がなくなりました</h2>
        <p class="note">ホストの通信がきれたか、みんな出ていったみたい</p>
        <div class="buttons"><button class="btn primary" type="button" data-act="md">かくれ忍者へ</button></div>
      </section>`;
    el.querySelector('[data-act="md"]').addEventListener('click', () => go(showMidare));
  }

  // ---------- ホストの仕事（だれがホストでも同じように動く） ----------
  function hostDuties() {
    if (effectiveHost(room) !== myUid) return;
    if (room.meta.host !== myUid) db.update(pathOf(code, 'meta'), { host: myUid }); // ホストのひきつぎ

    const timeUp = room.md?.startAt && db.now() >= room.md.startAt + MIDARE_MS + DONE_GRACE_MS;
    if (overState() || timeUp) {
      if (room.meta.status !== 'done') db.update(pathOf(code, 'meta'), { status: 'done' });
      if (!removeScheduled) {
        removeScheduled = true;
        // 試合が終わったら部屋のデータは消す（みんなの結果画面が出てから）
        hostTimers.later(() => db.remove(pathOf(code)), ONLINE.removeRoomAfterMs);
      }
      return;
    }
    // はじめの合図：ことばの順番を決める数と、はじまる時刻を1回だけ書く
    if (!room.md?.startAt && !startRequested) {
      startRequested = true;
      db.update(pathOf(code, 'md'), {
        seed: Math.floor(Math.random() * 1e9),
        startAt: Math.round(db.now() + LEAD_MS + ONLINE.revealBufferMs + READY_MS),
      });
    }
  }

  // ---------- 部屋の変化 ----------
  function onRoom(r) {
    if (closed) return;
    if (!r) {
      if (!overShown) showGone();
      return;
    }
    room = r;
    if (overShown) return;
    rejoin.update(r);
    drawWaiting();
    drawPlayers();
    if (phase === 'load' && r.md?.startAt && Number.isFinite(r.md.seed)) setupGame();
    sync();

    const over = overState();
    if (over && !overShown) {
      overShown = true;
      endPresence(db); // 部屋はこのあと消えるので、切れたときの書きこみはもういらない
      rejoin.clear();
      setNetBanner('wait', null);
      if (phase === 'play' || phase === 'ready') endPlay();
      const snapshot = JSON.parse(JSON.stringify(r));
      hostTimers.later(() => showResult(snapshot, over), RESULT_DELAY_MS);
    }
    hostDuties();
  }

  function onMiss() {
    miss++;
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
    if (phase === 'over') {
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shareFn?.();
        return;
      }
      if (e.key === 'Enter') {
        if (document.activeElement?.matches?.('button')) return;
        e.preventDefault();
        go(showMidare);
      }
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
    if (phase !== 'play') return;
    if (performance.now() < stopUntil) return; // ミスのあと 0.3秒は打てない
    const ch = k.char.toLowerCase();
    // ねらっている敵がいなければ、1キー目で決める（場所ごとに 最初のキーが ちがうので、1人に決まる）
    if (!lock) lock = views.find((v) => v && v.state === 'alive' && canStart(v, ch)) || null;
    if (!lock || !lock.matcher.input(ch)) {
      onMiss();
      return;
    }
    keys++;
    sfx.type();
    lock.el.classList.add('locked');
    drawEnemy(lock.el, lock.kana, lock.matcher);
    if (lock.matcher.done) {
      const v = lock;
      lock = null;
      finishWord(v);
    }
  }
  /** その敵の1キー目として打てるか（か＝k でも c でも） */
  function canStart(v, ch) {
    const m = new RomajiMatcher(v.kana);
    return m.input(ch);
  }

  async function quit() {
    if (closed) return;
    closed = true;
    stop?.();
    await leaveRoom(code);
    go(showMidare);
  }

  $('[data-act="quit"]').addEventListener('click', quit);
  window.addEventListener('keydown', onKey);

  (async () => {
    db = await getDb();
    myUid = db.uid;
    stop = await watchRoom(code, onRoom);
  })();

  return () => {
    window.removeEventListener('keydown', onKey);
    closeSharePanel();
    timers.clear();
    cancelAnimationFrame(raf);
    const wasHost = room && effectiveHost(room) === myUid;
    hostTimers.clear();
    rejoin.clear();
    setNetBanner('wait', null);
    stop?.();
    if (!closed) {
      closed = true;
      // 結果画面から出るとき：ホストならすぐ部屋を消す。とちゅうで出たら「ぬけた」にする
      if (overShown && wasHost) db?.remove(pathOf(code));
      else if (!overShown) leaveRoom(code);
      else endPresence(db);
    }
  };
}
