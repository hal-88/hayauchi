// 忍術をセットする（試合前に1つ）
import { NINJUTSU, NINJUTSU_CATS, getNinjutsu, stars } from '../data/ninjutsu.js';
import { hasNinjutsu, getMyNinjutsu, setNinjutsu, ninjutsuCount, getScrolls } from '../progress/save.js';
import { ninjutsuSealHtml, ninjutsuTagsHtml, tamagoHtml, SCROLL_ICON } from '../ui/scrollUi.js';
import { esc } from '../ui/typing.js';
import { sfx } from '../audio/sfx.js';
import { showTitle } from './title.js';
import { showLearn } from './learn.js';

// ジャンルごとのかたまり（見出しは1回だけ）。横8マスに詰める：w＝よこに何個ならべるか
// 攻め5＋守り3 → じゃま8 → 特殊8。いまは たて2段ずつの6段
const COLS = 8;
const BLOCKS = [
  { cat: 'seme', w: 5 },
  { cat: 'mamori', w: 3 },
  { cat: 'jama', w: 8 },
  { cat: 'toku', w: 8 },
].map((b) => ({ ...b, c: NINJUTSU_CATS.find((c) => c.id === b.cat), list: NINJUTSU.filter((j) => j.cat === b.cat) }));
/** 横にならぶかたまりごとの段の数（術がふえたら自動でふえる） */
function bandRows() {
  const bands = [];
  let x = COLS;
  BLOCKS.forEach((b) => {
    if (x + b.w > COLS) {
      bands.push(0);
      x = 0;
    }
    x += b.w;
    bands[bands.length - 1] = Math.max(bands.at(-1), Math.ceil(b.list.length / b.w));
  });
  return bands;
}

/** 忍術1つ＝小さな巻物（覚えていない術は「？」） */
function itemHtml(j, c) {
  const has = hasNinjutsu(j.id);
  return `<button type="button" class="nj-item ${has ? '' : 'locked'} ${j.secret ? 'secret' : ''}" style="--nc:${c.color}" data-id="${j.id}" aria-label="${has ? esc(j.name) : 'まだ覚えていない術'}">
    <span class="nj-char">${has ? esc(j.name[0]) : '？'}</span>
    ${has ? `<span class="nj-name">${esc(j.name.replace(/の術$/, ''))}</span>` : ''}
    <span class="nj-st">${stars(j.rank)}</span>
    <span class="nj-now">セット中</span>
  </button>`;
}

export function showNinjutsuSelect(el, go, { first = false } = {}) {
  let sel = getMyNinjutsu();
  const cc = ninjutsuCount();
  const bands = bandRows();

  el.innerHTML = `
    <section class="nj-select panel-page" data-nav="own">
      <h2>${first ? '忍術を1つセットしよう' : '忍術をセットする'} <small class="count">覚えた忍術 ${cc.have} / ${cc.total}</small></h2>
      <div class="nj-body">
        <div class="nj-board" style="--rows:${bands.reduce((a, b) => a + b, 0)};--bands:${bands.length}">
          ${BLOCKS.map(
            (b) => `
            <div class="nj-block" style="--w:${b.w}">
              <div class="nj-block-head" style="--nc:${b.c.color}">${b.c.label}</div>
              ${b.list.map((j) => itemHtml(j, b.c)).join('')}
            </div>`
          ).join('')}
        </div>
        <div class="nj-detail panel"></div>
        <p class="keys-hint"><span><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> でえらぶ</span> <span><kbd>Enter</kbd> でセット</span></p>
      </div>
      <div class="buttons">
        <button class="btn primary" type="button" data-act="ok">これをセット <kbd>Enter</kbd></button>
        <button class="btn" type="button" data-act="learn"><kbd>6</kbd> ${SCROLL_ICON} 忍術を覚える <small>巻物${getScrolls()}本</small></button>
        ${first ? '' : '<button class="btn" type="button" data-act="back">もどる <kbd>Esc</kbd></button>'}
      </div>
    </section>
  `;
  const $ = (s) => el.querySelector(s);

  function draw() {
    const j = getNinjutsu(sel);
    const owned = hasNinjutsu(sel);
    el.querySelectorAll('.nj-item').forEach((b) => {
      b.classList.toggle('on', b.dataset.id === sel);
      b.classList.toggle('set', b.dataset.id === getMyNinjutsu());
    });
    $('.nj-detail').innerHTML = owned
      ? `${ninjutsuSealHtml(j, 'big')}
         <div class="nj-d-name">${esc(j.name)}</div>
         ${ninjutsuTagsHtml(j)}
         <p class="nj-d-desc">${esc(j.desc)}</p>
         ${sel === 'tamago' ? tamagoHtml() : ''}
         ${sel === getMyNinjutsu() ? '<p class="nj-d-set">いまセット中</p>' : ''}`
      : `<span class="nj-seal big unknown">？</span>
         <div class="nj-d-name">？？？</div>
         <span class="nj-tags"><span class="nj-stars">${stars(j.rank)}</span></span>
         <p class="nj-d-desc">${j.secret ? esc(j.how) : '「忍術を覚える」で手に入るよ'}</p>`;
    $('[data-act="ok"]').disabled = !owned;
  }

  function ok() {
    if (!hasNinjutsu(sel)) return;
    setNinjutsu(sel);
    sfx.finish();
    go(showTitle);
  }

  el.querySelectorAll('.nj-item').forEach((b) =>
    b.addEventListener('click', () => {
      sel = b.dataset.id;
      sfx.click();
      draw();
    })
  );
  $('[data-act="ok"]').addEventListener('click', ok);
  $('[data-act="learn"]').addEventListener('click', () => go(showLearn));
  $('[data-act="back"]')?.addEventListener('click', () => go(showTitle));
  // 十字キー：←→ は同じ段のとなり、↑↓ はとなりの段の いちばん近い術
  const items = [...el.querySelectorAll('.nj-item')];
  function move(key) {
    const mid = (b) => {
      const r = b.getBoundingClientRect();
      return { b, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const now = mid(items.find((b) => b.dataset.id === sel));
    const side = key === 'ArrowLeft' || key === 'ArrowRight';
    const dir = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const dx = (p) => (p.x - now.x) * dir;
    const dy = (p) => (p.y - now.y) * dir;
    const next = items
      .map(mid)
      .filter((p) => (side ? Math.abs(dy(p)) < 5 && dx(p) > 5 : dy(p) > 5))
      .sort((a, b) => (side ? dx(a) - dx(b) : Math.round(dy(a) - dy(b)) || Math.abs(dx(a)) - Math.abs(dx(b))))[0]?.b;
    if (!next) return;
    sel = next.dataset.id;
    sfx.click();
    draw();
    next.scrollIntoView({ block: 'nearest' });
  }
  const onKey = (e) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      move(e.key);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      ok();
    } else if (e.key === '6') go(showLearn);
    else if (e.key === 'Escape' && !first) go(showTitle);
  };
  window.addEventListener('keydown', onKey);
  draw();
  return () => window.removeEventListener('keydown', onKey);
}
