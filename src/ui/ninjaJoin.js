// CPU戦いがいの遊びで「忍者が仲間になった！」の表示（2026-12-25）。結果の画面とタイトルの上に重ねて出す
import { claimNinjas, getProfile, setProfile } from '../progress/save.js';
import { ninjaSvg } from './ninjaSvg.js';
import { esc } from './typing.js';
import { sfx } from '../audio/sfx.js';

/**
 * 条件をみたした忍者がいたら仲間にして、お祝いを出す。onClose(changed)＝とじたとき（changed＝その忍者にかえた）
 * 結果を先に見せたいので少し待つ。待っている間に画面をはなれたら、つぎにタイトルを開いたときに出る
 */
export function celebrateNinjas(el, { waitMs = 1200, onClose } = {}) {
  const page = el.firstElementChild;
  setTimeout(() => page?.isConnected && open(el, onClose), waitMs);
}

function open(el, onClose) {
  const joined = claimNinjas();
  if (!joined.length) return;
  let changed = false;
  const box = document.createElement('div');
  box.className = 'nj-join';
  box.innerHTML = `<div class="nj-join-box panel" role="dialog" aria-label="仲間になった忍者">
    <div class="nj-join-list">${joined
      .map(
        (n) => `<div class="nj-join-one">
          <div class="reward-head">${esc(n.name)}が<br>仲間になった！</div>
          ${ninjaSvg(n.id, { cls: 'nj-join-ninja' })}
          <div class="nj-join-why">${esc(n.unlock.text)}<br>できた！</div>
          <div class="reward-sub">【${esc(n.jutsuInfo.name)}】<br>${esc(n.jutsuInfo.desc)}</div>
          <button class="btn" type="button" data-id="${n.id}">この忍者にかえる</button>
        </div>`
      )
      .join('')}</div>
    <button class="btn primary" type="button" data-act="close">とじる <kbd>Enter</kbd></button>
  </div>`;
  el.appendChild(box);
  sfx.finish();

  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    box.remove();
    onClose?.(changed);
  };
  // 出ている間は、下の画面にキーをわたさない
  const onKey = (e) => {
    if (!box.isConnected) return window.removeEventListener('keydown', onKey, true);
    e.stopImmediatePropagation();
    // 十字キーで「この忍者にかえる」をえらんでいるときは、そのボタンを押す（keyNav.js）
    const ae = document.activeElement;
    if ((e.key === 'Enter' || e.key === ' ') && ae?.dataset?.id && box.contains(ae)) return;
    e.preventDefault();
    if (!e.repeat && (e.key === 'Enter' || e.key === 'Escape')) close();
  };
  window.addEventListener('keydown', onKey, true);
  box.querySelector('[data-act="close"]').addEventListener('click', close);
  box.querySelectorAll('[data-id]').forEach((b) =>
    b.addEventListener('click', () => {
      setProfile(getProfile().name, b.dataset.id);
      changed = true;
      sfx.click();
      box.querySelectorAll('[data-id]').forEach((x) => (x.textContent = x === b ? 'かえた！' : 'この忍者にかえる'));
    })
  );
}
