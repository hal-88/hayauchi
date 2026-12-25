// イナズマ決戦：部屋でみんなと決闘（2〜4人）。部屋づくり・待合室は「みんなでたいせん」（online.js）と同じ。
// 部屋のデータ（rooms/{code}）は meta.mode が 'inazuma' で、
//   game   { round, key, letter, showAt }                       … showAt＝文字が出るサーバー時刻（ホストが 2〜6秒先に決める）
//   rounds/{key}/res/{uid}  { ms } か { foul:true } か { out:true } … それぞれの端末が「自分の画面に出てから押すまで」を計って書く
//   rounds/{key}/winner     { uid, ms, at } か { skip:true }      … ホストが、いちばん速い人を書く（点数は scoresOf がここから数える）
// 押した時刻ではなく、自分の端末で計ったタイムをくらべるので、通信のおくれで損をしない
// 2026-12-08 ゆぐ：おてつきは その回は休み／ちがうキーは 0.5秒 うごけない／先に3点（待合室で5点にもできる）
import { ONLINE } from '../online/config.js';
import {
  getDb,
  watchRoom,
  leaveRoom,
  sortedMembers,
  activeMembers,
  effectiveHost,
  scoresOf,
  pathOf,
  endPresence,
  createRejoinWatch,
} from '../online/room.js';
import { setNetBanner } from '../ui/netBanner.js';
import { recordInazumaRoom, getProfile, getEquip } from '../progress/save.js';
import { shareButtonHtml, setupShare, closeSharePanel } from '../ui/share.js';
import { celebrateNinjas } from '../ui/ninjaJoin.js';
import { ninjaSvg } from '../ui/ninjaSvg.js';
import { scrollGainHtml } from '../ui/scrollUi.js';
import { sfx } from '../audio/sfx.js';
import { esc, readTypingKey, IME_WARN_HTML, timerBag } from '../ui/typing.js';
import { showTitle } from './title.js';
import {
  IZ_PENALTY_MS,
  WAIT_MIN_MS,
  WAIT_MAX_MS,
  LIMIT_MS,
  INTRO_MS,
  sec3,
  praise,
  pickLetter,
  frameStart,
  stageHtml,
  shakeEl,
  setupStage,
  strike,
  resetStrike,
  showInazuma,
} from './inazuma.js';

const ROUND_END_MS = 2400; // 結果を見せてから、次の回までの時間
const EARLY_GRACE_MS = 1200; // いちばん速い人のタイムから これだけ待って、まだの人は待たずに決める
const LATE_GRACE_MS = 2500; // 時間切れ（5秒）から これだけ待っても そろわなければ、いる分で決める

export function showInazumaRoom(el, go, { code }) {
  el.innerHTML = `
    <section class="play iz-play iz-duel iz-room" data-nav="off">
      <div class="status">
        <div class="pill"><b class="iz-round">1</b> 回目</div>
        <div class="pill">先に <b class="iz-target">3</b> 点で勝ち</div>
        <div class="pill">部屋 <b>${esc(code)}</b></div>
      </div>
      ${stageHtml('', '')}
      <p class="iz-hint">出る前に押すと おてつきで その回は休み ／ ちがうキーは ${IZ_PENALTY_MS / 1000}秒 うごけない</p>
      ${IME_WARN_HTML}
      <div class="play-foot"><button class="btn small" type="button" data-act="quit">部屋から出る</button></div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);
  const stage = $('.iz-stage');
  const msg = $('.iz-msg');
  const imeWarn = $('.ime-warn');
  stage.classList.add('iz-multi');
  setupStage(stage);
  msg.innerHTML = '<div class="iz-kamae">じゅんび中…</div>';

  let db = null;
  let myUid = null;
  let room = null;
  let stop = null;
  let closed = false;
  let overShown = false;
  let removeScheduled = false;
  let builtKey = ''; // いま画面にならべている人
  let localRound = 0;
  let roundEnded = false;
  let phase = 'load'; // load | intro | wait | signal | done | foul | hit | timeup | over
  let letter = '';
  let t0 = 0;
  let frozenUntil = 0;
  let token = 0;
  let raf = 0;
  // ホスト用
  let scheduledRound = 0;
  let timeoutRound = 0;
  let earlyMark = '';
  const myTimes = []; // 自分が押せたタイム
  const roundTimers = timerBag();
  const hostTimers = timerBag();

  const roundKey = (n) => `r${n}`;
  const setPhase = (ph) => {
    phase = ph;
    stage.dataset.phase = ph;
  };
  const isGone = (m) => !m || !m.online || m.left;
  // 結果での「負け」：自分は 部屋を出たとき・きれている間に終わったとき だけ。ほかの人は、待っているとちゅうなら負けにしない
  const goneAtEnd = (uid, m, reason) => (uid === myUid ? !m || m.left || reason === 'ended' : isGone(m) && !overWaiting.has(uid));
  const oppEl = (uid) => stage.querySelector(`.iz-opp[data-uid="${uid}"]`);

  // ---------- 画面 ----------
  /** 左に自分、右に相手（1〜3人）をならべる */
  function buildSides() {
    const ms = sortedMembers(room);
    const key = ms.map(([u]) => u).join(',');
    if (key === builtKey) return;
    builtKey = key;
    const opp = ([uid, m]) => `
      <div class="iz-opp" data-uid="${esc(uid)}">
        <div class="iz-tag"><b>${esc(m.name)}</b><span class="iz-pips"></span><small class="iz-rt"></small></div>
        ${ninjaSvg(m.ninja, { color: m.color, costume: m.costume, cls: 'iz-ninja iz-fig' })}
      </div>`;
    const me = ms.find(([u]) => u === myUid);
    const others = ms.filter(([u]) => u !== myUid);
    stage.querySelector('.iz-side.l').innerHTML = me ? opp(me) : '';
    const r = stage.querySelector('.iz-side.r');
    r.className = `iz-side r n${others.length}`;
    r.innerHTML = others.map(opp).join('');
    stage.classList.toggle('n3', others.length >= 3);
  }

  function drawPlayers() {
    buildSides();
    const scores = scoresOf(room);
    const target = room.meta.target;
    $('.iz-target').textContent = target;
    for (const [uid, m] of sortedMembers(room)) {
      const o = oppEl(uid);
      if (!o) continue;
      const n = Math.min(target, scores[uid] || 0);
      o.querySelector('.iz-pips').textContent = '●'.repeat(n) + '○'.repeat(target - n);
      o.classList.toggle('gone', isGone(m));
    }
  }

  // ---------- 1回の流れ（自分の画面） ----------
  function setupRound(g) {
    localRound = g.round;
    roundEnded = false;
    frozenUntil = 0;
    letter = g.letter;
    roundTimers.clear();
    resetStrike(stage);
    stage.classList.remove('frozen');
    stage.querySelectorAll('.iz-rt').forEach((e) => (e.textContent = ''));
    stage.querySelectorAll('.thrower').forEach((e) => e.classList.remove('thrower'));
    $('.iz-round').textContent = g.round;
    setPhase('intro');
    msg.innerHTML = `<div class="iz-no">${g.round}回目</div>`;
    const my = ++token;
    const left = g.showAt - db.now();
    if (left > INTRO_MS + 300) roundTimers.later(() => my === token && ready(), INTRO_MS);
    else if (left > 0) ready();
    roundTimers.later(() => my === token && signal(), Math.max(0, left));
  }

  function ready() {
    if (phase !== 'intro') return;
    setPhase('wait');
    msg.innerHTML = '<div class="iz-kamae">かまえ…</div>';
    sfx.click();
  }

  /** 文字が出る（おてつきした人には出ない） */
  function signal() {
    if (roundEnded || (phase !== 'intro' && phase !== 'wait')) return;
    msg.innerHTML = `<b class="iz-letter">${esc(letter)}</b><div class="iz-plus"></div>`;
    setPhase('signal');
    sfx.go();
    t0 = performance.now();
    const my = token;
    let moved = false;
    // 画面に実際に出るのは次のコマなので、そこを 0秒 にする
    raf = requestAnimationFrame(() => {
      if (my === token && phase === 'signal' && !moved) t0 = frameStart(t0);
    });
    roundTimers.later(() => {
      moved = true;
      if (my === token && phase === 'signal') timeUp();
    }, LIMIT_MS);
  }

  /** 自分の結果を送る（1回につき1つだけ） */
  function submit(rec) {
    const o = oppEl(myUid);
    if (o) o.querySelector('.iz-rt').textContent = rec.foul ? 'おてつき' : rec.out ? '時間切れ' : `${sec3(rec.ms)}秒`;
    Promise.resolve(db.set(pathOf(code, `rounds/${roundKey(localRound)}/res/${myUid}`), { ...rec, at: db.now() })).catch(() => {});
  }

  function pressed(ms) {
    setPhase('done');
    myTimes.push(ms);
    sfx.whoosh();
    msg.innerHTML = `<div class="iz-time"><b>${sec3(ms)}</b><small>秒</small></div><div class="iz-word wait">みんなを待っているよ…</div>`;
    submit({ ms });
  }

  function timeUp() {
    setPhase('done');
    sfx.lose();
    msg.innerHTML = '<div class="iz-foul-msg skip">時間切れ…</div>';
    submit({ out: true });
  }

  function foul() {
    setPhase('foul');
    sfx.miss();
    shakeEl(stage);
    msg.innerHTML = '<div class="iz-foul-msg">おてつき！<small>この回は休み</small></div>';
    submit({ foul: true });
  }

  /** この回の勝ちが決まった（ホストが書いた winner が届いた） */
  function onWinner(w, rr) {
    roundEnded = true;
    token++;
    roundTimers.clear();
    cancelAnimationFrame(raf);
    stage.classList.remove('frozen');
    for (const [uid] of sortedMembers(room)) {
      const x = rr?.res?.[uid];
      const o = oppEl(uid);
      if (o) o.querySelector('.iz-rt').textContent = !x ? '' : x.foul ? 'おてつき' : x.out ? '時間切れ' : `${sec3(x.ms)}秒`;
    }
    if (!w.uid) {
      setPhase('timeup');
      sfx.lose();
      msg.innerHTML = '<div class="iz-foul-msg skip">だれも 取れず…</div>';
      return;
    }
    const mine = w.uid === myUid;
    const name = room.members?.[w.uid]?.name || '？';
    const word = mine ? `一本！${praise(w.ms) ? ` ${praise(w.ms)}` : ''}` : `${esc(name)}の 一本！`;
    setPhase('hit');
    msg.innerHTML = `
      <div class="iz-time ${mine ? '' : 'lost'}"><b>${sec3(w.ms)}</b><small>秒</small></div>
      <div class="iz-word ${mine ? '' : 'lost'}">${word}</div>`;
    const myFig = stage.querySelector('.iz-side.l .iz-fig');
    if (mine) {
      const figs = [...stage.querySelectorAll('.iz-side.r .iz-opp:not(.gone) .iz-fig')];
      const to = figs[Math.floor((figs.length - 1) / 2)];
      if (myFig && to) strike(stage, 'l', roundTimers, () => sfx.clear(), { from: myFig, to });
      else sfx.clear();
    } else {
      const from = oppEl(w.uid)?.querySelector('.iz-fig');
      if (from && myFig) {
        from.classList.add('thrower');
        strike(stage, 'r', roundTimers, () => sfx.lose(), { from, to: myFig });
      } else sfx.lose();
    }
  }

  // ---------- 試合のおわり ----------
  function overState() {
    if (!room || room.meta.status === 'lobby') return null;
    const scores = scoresOf(room);
    const max = Math.max(0, ...Object.values(scores));
    if (max >= room.meta.target) return 'target';
    const me = room.members?.[myUid];
    if (!me || me.left) return 'cut'; // 部屋に自分がいない → 負けでおしまい（通信がきれただけなら、もどれる）
    if (room.meta.status === 'done') return 'ended'; // 通信がきれている間に、試合が終わっていた
    // 通信がきれた人も、少しの間は「まだいる」と数える（一瞬きれただけで試合を終わらせない）
    const here = new Set([...activeMembers(room).map(([u]) => u), ...rejoin.waiting()]);
    if (here.size < ONLINE.minPlayers) return 'alone';
    return null;
  }

  // ---------- 通信がきれた人を待つ ----------
  const rejoin = createRejoinWatch(() => {
    if (!closed && room) onRoom(room); // 待つ時間がすぎた → 見なおす
  });
  let overWaiting = new Set(); // 試合が終わったときに、まだ待っていた人（負けにしない）
  function drawWaiting() {
    const names = rejoin
      .waiting()
      .filter((u) => u !== myUid)
      .map((u) => room?.members?.[u]?.name || '？');
    setNetBanner('wait', names.length ? `${names.join('・')} の通信が もどるのを まっているよ…` : null);
  }

  let shareFn = null;
  function showResult(snapshot, reason) {
    phase = 'over';
    roundTimers.clear();
    const scores = scoresOf(snapshot);
    // とちゅうでぬけた人・通信がきれた人は、点数があっても負け（順位なしで下にならべる）
    const all = sortedMembers(snapshot).map(([uid, m]) => ({ uid, m, pts: scores[uid] || 0, gone: goneAtEnd(uid, m, reason) }));
    const byPts = (a, b) => b.pts - a.pts;
    const stay = all.filter((r) => !r.gone).sort(byPts);
    const gone = all.filter((r) => r.gone).sort(byPts);
    let rank = 0;
    stay.forEach((r, i) => {
      if (i === 0 || r.pts < stay[i - 1].pts) rank = i + 1; // 同点は同じ順位
      r.rank = rank;
    });
    const ranked = [...stay, ...gone];
    const me = ranked.find((r) => r.uid === myUid);
    const iGone = !me || me.gone;
    const myRank = iGone ? ranked.length : me.rank;
    const win = myRank === 1 && !iGone;
    if (win) sfx.finish();
    else sfx.matchLose();
    const scrolls = recordInazumaRoom(win ? 1 : myRank);
    const fastest = myTimes.length ? Math.min(...myTimes) : null;
    el.innerHTML = `
      <section class="sixty inazuma panel-page result iz-duel-result">
        <div class="sixty-left panel">
          <h2 class="${win ? 'win' : 'lose'}">${iGone ? '負け' : win ? '1位！' : `${myRank}位`}</h2>
          ${
            iGone
              ? '<p class="best-line">通信がきれたので、負けになったよ</p>'
              : reason === 'alone'
                ? '<p class="best-line">ほかの人がぬけたので、ここでおしまい</p>'
                : ''
          }
          <ol class="rank-list iz-room-rank">
            ${ranked
              .map(
                (r) => `
              <li class="rk ${r.uid === myUid ? 'me' : ''} ${!r.gone && r.rank <= 3 ? `top${r.rank}` : ''}">
                <span class="rk-no">${r.gone ? '-' : r.rank}</span>
                ${ninjaSvg(r.m.ninja, { color: r.m.color, costume: r.m.costume, cls: 'rk-ninja' })}
                <b class="rk-name">${esc(r.m.name)}${r.gone ? '<small>（ぬけた）</small>' : ''}</b>
                <span class="rk-w">${r.pts}<small>点</small></span>
              </li>`
              )
              .join('')}
          </ol>
          ${scrollGainHtml(scrolls)}
          <p class="send-msg">${fastest ? `自分の いちばん速い回 <b>${sec3(fastest)}秒</b>` : '次は 1点とろう！'}</p>
        </div>
        <div class="buttons result-foot">
          <button class="btn primary" type="button" data-act="iz">イナズマ決戦へ <kbd>Enter</kbd></button>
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
        mode: `イナズマ決戦・みんなで決闘 ${ranked.length}人`,
        headline: iGone ? '負け…' : `${myRank}位${win ? '！' : ''}`,
        sub: `${me?.pts ?? 0}点（${snapshot.meta?.target ?? ''}点先取）`,
        lines: fastest ? [`いちばん速い回 ${sec3(fastest)}秒`] : [],
        name: myM.name,
        ninja: myM.ninja,
        color: myM.color || myEq.color,
        costume: myM.costume || myEq.costume,
        win,
      },
      iGone ? `はやうち忍者の イナズマ決戦に ${ranked.length}人で ちょうせん！` : `はやうち忍者の イナズマ決戦で ${ranked.length}人中 ${myRank}位！`
    );
    el.querySelector('[data-act="iz"]').addEventListener('click', () => go(showInazuma));
    el.querySelector('[data-act="title"]').addEventListener('click', () => go(showTitle));
  }

  function showGone() {
    phase = 'over';
    closed = true;
    stop?.();
    roundTimers.clear();
    hostTimers.clear();
    rejoin.clear();
    setNetBanner('wait', null);
    el.innerHTML = `
      <section class="result panel-page">
        <h2>部屋がなくなりました</h2>
        <p class="note">ホストの通信がきれたか、みんな出ていったみたい</p>
        <div class="buttons"><button class="btn primary" type="button" data-act="iz">イナズマ決戦へ</button></div>
      </section>`;
    el.querySelector('[data-act="iz"]').addEventListener('click', () => go(showInazuma));
  }

  // ---------- ホストの仕事（だれがホストでも同じように動く） ----------
  async function hostStartRound(n) {
    if (closed || overShown || !room || effectiveHost(room) !== myUid || overState()) return;
    // 通信がきれた人を待っている間は、次の問題を出さない
    if (rejoin.waiting().length) return void hostTimers.later(() => hostStartRound(n), 400);
    const wait = WAIT_MIN_MS + Math.random() * (WAIT_MAX_MS - WAIT_MIN_MS);
    await db.set(pathOf(code, 'game'), {
      round: n,
      key: roundKey(n),
      letter: pickLetter(room.game?.letter || ''),
      showAt: Math.round(db.now() + INTRO_MS + ONLINE.revealBufferMs + wait),
    });
  }

  /** いちばん速い人を winner に書く（だれも押せていなければ「だれも取れず」） */
  function decide(r) {
    if (closed || overShown || !room || room.game?.round !== r || effectiveHost(room) !== myUid) return;
    const rr = room.rounds?.[roundKey(r)];
    if (rr?.winner) return;
    const best = Object.entries(rr?.res || {})
      .filter(([, x]) => Number.isFinite(x?.ms))
      .sort((a, b) => a[1].ms - b[1].ms || a[1].at - b[1].at)[0];
    db.claim(
      pathOf(code, `rounds/${roundKey(r)}/winner`),
      best ? { uid: best[0], ms: best[1].ms, at: db.now() } : { uid: null, skip: true, at: db.now() }
    );
  }

  function hostDuties() {
    if (effectiveHost(room) !== myUid) return;
    if (room.meta.host !== myUid) db.update(pathOf(code, 'meta'), { host: myUid }); // ホストのひきつぎ

    const over = overState();
    if (over) {
      if (room.meta.status !== 'done') db.update(pathOf(code, 'meta'), { status: 'done' });
      if (!removeScheduled) {
        removeScheduled = true;
        // 試合が終わったら部屋のデータは消す（みんなの結果画面が出てから）
        hostTimers.later(() => db.remove(pathOf(code)), ONLINE.removeRoomAfterMs);
      }
      return;
    }
    const g = room.game;
    if (!g) {
      if (scheduledRound < 1) {
        scheduledRound = 1;
        hostStartRound(1);
      }
      return;
    }
    const r = g.round;
    const rr = room.rounds?.[roundKey(r)];
    if (rr?.winner) {
      if (scheduledRound < r + 1) {
        scheduledRound = r + 1;
        hostTimers.later(() => hostStartRound(r + 1), ROUND_END_MS);
      }
      return;
    }
    const res = rr?.res || {};
    const act = activeMembers(room).map(([u]) => u);
    // いる人みんなの結果がそろったら、すぐ決める
    if (act.length && act.every((u) => res[u])) return decide(r);
    // だれかが押せたら、そのタイム＋少しだけ待って決める（もっとおそい人は もう勝てないので、待たない）
    const times = Object.values(res)
      .map((x) => x?.ms)
      .filter(Number.isFinite);
    if (times.length) {
      const best = Math.min(...times);
      const mark = `${r}:${best}`;
      if (earlyMark !== mark) {
        earlyMark = mark;
        hostTimers.later(() => decide(r), Math.max(0, g.showAt + best + EARLY_GRACE_MS - db.now()));
      }
    }
    // だれも押せないまま時間切れになったら、いる分で決める
    if (timeoutRound < r) {
      timeoutRound = r;
      hostTimers.later(() => decide(r), Math.max(0, g.showAt + LIMIT_MS + LATE_GRACE_MS - db.now()));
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
    const g = r.game;
    if (g && g.round !== localRound) setupRound(g);
    const rr = g ? r.rounds?.[roundKey(g.round)] : null;
    if (g && rr?.winner && !roundEnded && localRound === g.round) onWinner(rr.winner, rr);

    const over = overState();
    if (over && !overShown) {
      overShown = true;
      endPresence(db); // 部屋はこのあと消えるので、切れたときの書きこみはもういらない
      overWaiting = new Set(rejoin.waiting());
      rejoin.clear();
      setNetBanner('wait', null);
      const snapshot = JSON.parse(JSON.stringify(r));
      hostTimers.later(() => showResult(snapshot, over), over === 'target' ? ROUND_END_MS : 300);
    }
    hostDuties();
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
        go(showInazuma);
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
    if (roundEnded) return;
    if (phase === 'wait') return foul();
    if (phase !== 'signal') return;
    const now = performance.now();
    if (now < frozenUntil) return; // うごけない間
    if (k.char.toUpperCase() === letter) {
      const at = e.timeStamp > t0 && e.timeStamp <= now ? e.timeStamp : now;
      return pressed(Math.max(1, Math.round(at - t0)));
    }
    // ちがうキー：0.5秒 うごけない
    frozenUntil = now + IZ_PENALTY_MS;
    sfx.miss();
    shakeEl(stage);
    stage.classList.add('frozen');
    const plus = msg.querySelector('.iz-plus');
    if (plus) plus.textContent = `ちがうキー！ ${IZ_PENALTY_MS / 1000}秒 うごけない`;
    const my = token;
    roundTimers.later(() => {
      stage.classList.remove('frozen');
      if (my === token && phase === 'signal' && plus) plus.textContent = '';
    }, IZ_PENALTY_MS);
  }

  async function quit() {
    if (closed) return;
    closed = true;
    stop?.();
    await leaveRoom(code);
    go(showInazuma);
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
    roundTimers.clear();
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
