// 写真の縮小と拡大表示
import { esc } from './util.js';

export const MAX_PHOTOS = 6;
const LONG_EDGE = 1600; // 長い辺をこのピクセル数まで縮める(本の文字が読める程度)
const QUALITY = 0.8;

/** 画像ファイルを縮小して、保存用の文字列(data URL / JPEG)にする */
export async function shrinkPhoto(file) {
  const img = await loadImage(file);
  const scale = Math.min(1, LONG_EDGE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // 透明部分は白に(JPEGは透明を持てないため)
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  if (img.close) img.close();
  return canvas.toDataURL('image/jpeg', QUALITY);
}

async function loadImage(file) {
  // スマホの写真の向き(縦/横)を正しく読むため、使えるなら createImageBitmap を使う
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 下の方法で読む */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('画像を読み込めませんでした'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 写真を画面いっぱいに表示する(タップで閉じる。複数枚なら左右の矢印で切り替え) */
export function openViewer(photos, start = 0) {
  let i = start;
  const el = document.createElement('div');
  el.className = 'viewer';
  el.setAttribute('role', 'dialog');
  function draw() {
    el.innerHTML = `
      <img src="${esc(photos[i])}" alt="写真 ${i + 1}">
      ${photos.length > 1 ? `
        <button type="button" class="nav prev" aria-label="前の写真">‹</button>
        <button type="button" class="nav next" aria-label="次の写真">›</button>
        <div class="pos">${i + 1} / ${photos.length}</div>` : ''}
      <button type="button" class="close" aria-label="閉じる">×</button>`;
  }
  function close() {
    el.remove();
    window.removeEventListener('hashchange', close);
  }
  el.addEventListener('click', (e) => {
    if (e.target.closest('.prev')) { i = (i - 1 + photos.length) % photos.length; draw(); return; }
    if (e.target.closest('.next')) { i = (i + 1) % photos.length; draw(); return; }
    close();
  });
  window.addEventListener('hashchange', close);
  draw();
  document.body.appendChild(el);
}
