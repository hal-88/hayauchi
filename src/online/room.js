// 部屋（4桁のコード）を作る・入る・出る。部屋のデータの形：
// rooms/{code}/
//   meta    { host, createdAt, status: 'lobby'|'playing'|'done', target, mode? }   … mode＝'inazuma' ならイナズマ決戦（inazumaRoom.js）
//   members/{uid} { name, ninja, color, costume, nj, joinedAt, online, left }
//   game    { round, word: {text, kana}, showAt }   … showAt＝巻物が開くサーバー時刻
//   rounds/{n}/winner { uid, ms, at, pts }          … 早い者勝ち（サーバーが先に受けつけた人）
//   rounds/{n}/prog/{uid}  0〜1                      … 打っている進み具合
import { FIREBASE_CONFIG, ONLINE, isLocalMode } from './config.js';
import { createLocalDb } from './localDb.js';
import { setNetBanner } from '../ui/netBanner.js';
import { effByRound, doumeiMates } from '../logic/clash.js';

let dbPromise = null;

/** 通信の準備（テストモードか Firebase） */
export function getDb() {
  if (!dbPromise) {
    dbPromise = isLocalMode()
      ? Promise.resolve(createLocalDb())
      : import('./firebaseDb.js').then((m) => m.createFirebaseDb(FIREBASE_CONFIG));
    dbPromise.catch(() => {
      dbPromise = null; // 失敗したら次にもう一度ためせるように
    });
  }
  return dbPromise;
}

const roomPath = (code) => `rooms/${code}`;
const expired = (room, now) => !room?.meta?.createdAt || room.meta.createdAt < now - ONLINE.roomExpireHours * 3600 * 1000;

function memberData(db, profile, equip) {
  return {
    name: profile.name,
    ninja: profile.ninja,
    color: equip.color,
    costume: equip.costume,
    nj: profile.ninjutsu || 'shunsoku', // セットした忍術（二刀流なら忍者の術が2回）
    joinedAt: db.now(),
    online: true,
    left: false,
  };
}

// ---------- 「いるよ」のしるし（members/{uid}/online） ----------
// 通信がきれると、サーバーが online を false にする。前は もどっても false のままで、その子は負けになっていた。
// → つながりなおしたら、自分で true に書きなおす（切れたときの書きこみも、もう一度たのむ）。
let stopPresenceWatch = null;

function watchDisconnect(db, code) {
  endPresence(db);
  const memberPath = `${roomPath(code)}/members/${db.uid}`;
  const onlinePath = `${memberPath}/online`;
  let connected = true;
  let wasCut = false;
  let bannerTimer = 0;
  let stopped = false;
  const arm = () => {
    db.cancelOnDisconnect();
    db.onDisconnectSet(onlinePath, false);
  };
  const comeBack = async () => {
    arm();
    try {
      const m = await db.get(memberPath);
      if (stopped || !m || m.left) return; // 部屋がなくなった・自分で出た あとは書かない
      await db.set(onlinePath, true);
    } catch {
      /* 部屋が消えていたら書けない。そのままでいい */
    }
  };
  arm();
  const offConn = db.onConnection((ok) => {
    connected = ok;
    clearTimeout(bannerTimer);
    if (ok) {
      setNetBanner('cut', null);
      if (wasCut) comeBack();
      wasCut = false;
    } else {
      wasCut = true;
      // 一瞬だけなら出さない
      bannerTimer = setTimeout(() => setNetBanner('cut', '通信がきれたよ。つなぎなおしているよ…'), 1000);
    }
  });
  // つながっているのに false になっていたら（サーバーが あとから「きれた」と書くことがある）、すぐ書きなおす
  const offVal = db.listen(onlinePath, (v) => {
    if (v === false && connected) comeBack();
  });
  stopPresenceWatch = () => {
    stopped = true;
    clearTimeout(bannerTimer);
    offConn();
    offVal();
    setNetBanner('cut', null);
  };
}

/** 「いるよ」の見はりをやめる（部屋を出る・試合が終わった とき） */
export function endPresence(db) {
  stopPresenceWatch?.();
  stopPresenceWatch = null;
  db?.cancelOnDisconnect();
}

/**
 * 通信がきれた人を、少しの間（ONLINE.rejoinGraceMs）は「まだいる」とみなすための見はり。画面ごとに1つ作る。
 * onExpire＝待つ時間がすぎたときに呼ばれる（部屋のデータは変わらないので、自分で見なおす）
 */
export function createRejoinWatch(onExpire) {
  const since = new Map(); // uid → きれたのに気づいた時刻
  const timers = new Map();
  const forget = (uid) => {
    since.delete(uid);
    clearTimeout(timers.get(uid));
    timers.delete(uid);
  };
  return {
    /** 部屋が変わるたびに呼ぶ */
    update(room) {
      const members = room?.members || {};
      for (const uid of [...since.keys()]) if (!members[uid]) forget(uid);
      for (const [uid, m] of Object.entries(members)) {
        if (m.online || m.left) forget(uid);
        else if (!since.has(uid)) {
          since.set(uid, performance.now());
          timers.set(uid, setTimeout(onExpire, ONLINE.rejoinGraceMs + 50));
        }
      }
    },
    /** 今、もどるのを待っている人の uid */
    waiting() {
      const now = performance.now();
      return [...since.keys()].filter((uid) => now - since.get(uid) < ONLINE.rejoinGraceMs);
    },
    clear() {
      for (const uid of [...since.keys()]) forget(uid);
    },
  };
}

/** 部屋を作る。もどり値は部屋コード */
export async function createRoom(profile, equip, target, mode = null) {
  const db = await getDb();
  for (let i = 0; i < 20; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const cur = await db.get(roomPath(code));
    if (cur && !expired(cur, db.now())) continue;
    await db.set(roomPath(code), {
      meta: { host: db.uid, createdAt: db.now(), status: 'lobby', target, ...(mode ? { mode } : {}) },
      members: { [db.uid]: memberData(db, profile, equip) },
    });
    watchDisconnect(db, code);
    return code;
  }
  throw new Error('部屋コードがいっぱいです。もう一度ためしてね');
}

/** コードで部屋に入る。{ ok:true } か { ok:false, reason } */
export async function joinRoom(code, profile, equip) {
  const db = await getDb();
  const room = await db.get(roomPath(code));
  if (!room || expired(room, db.now())) return { ok: false, reason: 'その部屋は見つからないよ' };
  const mine = room.members?.[db.uid];
  if (room.meta.status !== 'lobby' && !mine) return { ok: false, reason: 'その部屋はもう始まっているよ' };
  const count = Object.values(room.members || {}).filter((m) => !m.left).length;
  if (!mine && count >= ONLINE.maxPlayers) return { ok: false, reason: `その部屋は${ONLINE.maxPlayers}人でいっぱいだよ` };
  await db.set(`${roomPath(code)}/members/${db.uid}`, { ...memberData(db, profile, equip), joinedAt: mine?.joinedAt || db.now() });
  watchDisconnect(db, code);
  return { ok: true };
}

/** 部屋から出る。最後の1人なら部屋ごと消す。ホストが待合室で出たら部屋ごと消す */
export async function leaveRoom(code) {
  const db = await getDb();
  endPresence(db);
  const room = await db.get(roomPath(code));
  if (!room) return;
  const others = Object.entries(room.members || {}).filter(([uid, m]) => uid !== db.uid && m.online && !m.left);
  if (!others.length || (room.meta.status === 'lobby' && room.meta.host === db.uid)) {
    await db.remove(roomPath(code));
  } else if (room.meta.status === 'lobby') {
    await db.remove(`${roomPath(code)}/members/${db.uid}`);
  } else {
    await db.update(`${roomPath(code)}/members/${db.uid}`, { online: false, left: true });
  }
}

/** 部屋の変化を受けとる */
export async function watchRoom(code, cb) {
  const db = await getDb();
  return db.listen(roomPath(code), cb);
}

/** 入った順の参加者（[uid, member] の配列） */
export function sortedMembers(room) {
  return Object.entries(room?.members || {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
}

/** 今いる人（オンラインで、出ていない） */
export function activeMembers(room) {
  return sortedMembers(room).filter(([, m]) => m.online && !m.left);
}

/** 今のホスト。ホストが切れていたら、いちばん早く入った人がかわりになる */
export function effectiveHost(room) {
  const h = room?.members?.[room?.meta?.host];
  if (h && h.online && !h.left) return room.meta.host;
  return activeMembers(room)[0]?.[0] || null;
}

/**
 * 満開の術で、ミスして取った（ほかの人にも1点入る）しるし：winner の wall に、取った本人を入れる。
 * wall（鉄壁を使っていた人）が取った本人になることは ほかにないので、Firebase のルールを変えずに書ける
 */
export const isMankaiMiss = (w) => !!w?.uid && w.wall === w.uid;

/** 点数（rounds の winner から数える） */
export function scoresOf(room) {
  const s = {};
  for (const [uid] of sortedMembers(room)) s[uid] = 0;
  for (const { rr: r, eff } of effByRound(room)) {
    const w = r?.winner;
    if (r?.second?.uid) s[r.second.uid] = (s[r.second.uid] || 0) + (r.second.pts ?? 1); // 二段構えの術：2位でも1点
    if (!w?.uid) continue;
    s[w.uid] = (s[w.uid] || 0) + (w.pts ?? 1) + (w.bonus || 0); // 倍撃の術なら2点・隠し玉なら0〜3点・達人の術の +1
    if (w.steal && s[w.steal] > 0) s[w.steal]--; // 逆転の術：1点うばう
    if (isMankaiMiss(w)) for (const uid of Object.keys(s)) if (uid !== w.uid) s[uid]++; // 満開の術でミス：ほかの人にも1点
    if ((w.pts ?? 1) > 0) for (const uid of doumeiMates(eff, w.uid)) if (uid in s) s[uid]++; // 同盟の術：手を組んだ人にも1点
  }
  return s;
}

export function pathOf(code, sub = '') {
  return `${roomPath(code)}${sub ? '/' + sub : ''}`;
}
