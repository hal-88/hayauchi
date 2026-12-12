// 通信のお知らせ（画面の上に出る小さい帯）。
// 'cut'＝自分の通信がきれた、'wait'＝ほかの人がもどるのを待っている。両方あるときは 'cut' を出す。

const ORDER = ['cut', 'wait'];
const texts = {};
let box = null;

function draw() {
  const key = ORDER.find((k) => texts[k]);
  if (!key) {
    box?.remove();
    box = null;
    return;
  }
  if (!box) {
    box = document.createElement('div');
    box.setAttribute('role', 'status');
    document.body.appendChild(box);
  }
  box.className = `net-banner ${key}`;
  box.textContent = texts[key];
}

/** text を出す。null で消す */
export function setNetBanner(key, text) {
  if ((texts[key] || null) === (text || null)) return;
  texts[key] = text || null;
  draw();
}
