// 絵（テクスチャ）をその場で描いて作る。画像ファイルは使わない。

import * as THREE from '../vendor/three.module.min.js';

const FONT = '"Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif';

// いつも同じ模様になるよう、決まった並びの乱数を使う
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function finish(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

// 点々のむらを重ねる
function speckle(ctx, size, rnd, count, colors, rMin, rMax) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const r = rMin + rnd() * (rMax - rMin);
    ctx.beginPath();
    ctx.ellipse(rnd() * size, rnd() * size, r, r * (0.5 + rnd() * 0.6), rnd() * 3.14, 0, 6.283);
    ctx.fill();
  }
}

// 土の地面
export function soilTexture(repeat = 14) {
  const [canvas, ctx] = canvasOf(256, 256);
  const rnd = seeded(11);
  ctx.fillStyle = '#8f6f48'; ctx.fillRect(0, 0, 256, 256);
  speckle(ctx, 256, rnd, 420, ['rgba(120,92,58,0.22)', 'rgba(160,128,86,0.2)', 'rgba(100,76,48,0.18)'], 5, 22);
  speckle(ctx, 256, rnd, 500, ['rgba(70,54,36,0.3)', 'rgba(185,160,120,0.3)'], 0.6, 1.8); // 小石
  return finish(canvas, repeat, repeat);
}

// 継ぎ目なく並ぶよう、絵の端をまたぐ物は反対側にも描く
function wrapped(size, x, y, r, draw) {
  for (const dx of [-size, 0, size]) {
    if (x + dx + r < 0 || x + dx - r > size) continue;
    for (const dy of [-size, 0, size]) {
      if (y + dy + r < 0 || y + dy - r > size) continue;
      draw(x + dx, y + dy);
    }
  }
}

// 掘った面の地山（粘性土まじりの砂れき）。色の絵と、凹凸の絵の組。
// 色は明るめに描いてあり、濃さ（湿り・乾き）は使う側が頂点の色で付ける
export function dugSoilTextures() {
  const S = 512;
  const [canvas, ctx] = canvasOf(S, S);
  const [bumpCanvas, btx] = canvasOf(S, S);
  const rnd = seeded(73);
  ctx.fillStyle = '#b7a48b'; ctx.fillRect(0, 0, S, S);
  btx.fillStyle = 'rgb(118,118,118)'; btx.fillRect(0, 0, S, S);
  const blob = (c, x, y, rx, ry, rot, style) => { c.fillStyle = style; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 6.283); c.fill(); };

  // 湿った所・乾いた所の色むら（大きい）と、粘土の多い赤茶の所
  const tones = ['rgba(96,74,50,0.10)', 'rgba(205,190,165,0.10)', 'rgba(140,100,68,0.09)', 'rgba(120,112,98,0.09)', 'rgba(84,66,48,0.08)'];
  for (let i = 0; i < 150; i++) {
    const x = rnd() * S; const y = rnd() * S; const r = 16 + rnd() * 54; const ry = r * (0.4 + rnd() * 0.5); const rot = rnd() * 3.14;
    const style = tones[Math.floor(rnd() * tones.length)];
    wrapped(S, x, y, r, (px, py) => blob(ctx, px, py, r, ry, rot, style));
  }
  // 土くれの盛り上がり・へこみ（凹凸だけ）
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S; const y = rnd() * S; const r = 5 + rnd() * 20; const ry = r * (0.5 + rnd() * 0.5); const rot = rnd() * 3.14;
    const up = rnd() < 0.55; const a = 0.10 + rnd() * 0.16;
    wrapped(S, x, y, r, (px, py) => {
      const g = btx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, up ? 'rgba(235,235,235,' + a + ')' : 'rgba(20,20,20,' + a + ')');
      g.addColorStop(1, up ? 'rgba(235,235,235,0)' : 'rgba(20,20,20,0)');
      blob(btx, px, py, r, ry, rot, g);
    });
  }
  // 砂の粒（1点ずつの明暗）。凹凸にも同じ粒を入れる
  {
    const img = ctx.getImageData(0, 0, S, S); const bmp = btx.getImageData(0, 0, S, S);
    const d = img.data; const b = bmp.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 34 + (rnd() < 0.06 ? (rnd() - 0.6) * 60 : 0);
      d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.85));
      const m = n * 1.3; b[i] = b[i + 1] = b[i + 2] = Math.max(0, Math.min(255, b[i] + m));
    }
    ctx.putImageData(img, 0, 0); btx.putImageData(bmp, 0, 0);
  }
  // 筋（道具でこすった跡・粘土の層の筋）。縦ぎみに、少し曲がって入る
  for (let i = 0; i < 110; i++) {
    const x = rnd() * S; const y = rnd() * S; const len = 18 + rnd() * 70; const lean = (rnd() - 0.5) * 0.7; const bend = (rnd() - 0.5) * 16;
    const dark = rnd() < 0.85; const a = dark ? 0.07 + rnd() * 0.12 : 0.04 + rnd() * 0.05; const lw = 0.8 + rnd() * 2.6;
    wrapped(S, x, y, len, (px, py) => {
      for (const [c, style] of [[ctx, dark ? 'rgba(74,56,38,' + a + ')' : 'rgba(222,208,184,' + a + ')'], [btx, dark ? 'rgba(10,10,10,' + a * 1.6 + ')' : 'rgba(240,240,240,' + a + ')']]) {
        c.strokeStyle = style; c.lineWidth = lw; c.lineCap = 'round';
        c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + lean * len * 0.5 + bend, py + len * 0.5, px + lean * len, py + len); c.stroke();
      }
    });
  }
  // 小さな穴・すき間
  for (let i = 0; i < 620; i++) {
    const x = rnd() * S; const y = rnd() * S; const r = 0.6 + rnd() * 1.7; const rot = rnd() * 3.14; const a = 0.22 + rnd() * 0.3;
    wrapped(S, x, y, r, (px, py) => { blob(ctx, px, py, r, r * 0.6, rot, 'rgba(48,36,24,' + a + ')'); blob(btx, px, py, r * 1.2, r * 0.8, rot, 'rgba(0,0,0,' + a + ')'); });
  }
  // 小石（れき）。下に影、上に明るい所を付けて、土から顔を出しているように見せる
  const stones = ['#8c8a85', '#a39d92', '#c9c2b2', '#77726a', '#a58d68', '#8f7458', '#b9b3a6', '#6a655e'];
  for (let i = 0; i < 190; i++) {
    const big = i < 9;
    const x = rnd() * S; const y = rnd() * S; const r = big ? 9 + rnd() * 8 : 1.6 + rnd() * rnd() * 7.5; const ry = r * (0.55 + rnd() * 0.4); const rot = rnd() * 3.14;
    const col = stones[Math.floor(rnd() * stones.length)];
    wrapped(S, x, y, r + 3, (px, py) => {
      blob(ctx, px - r * 0.12, py + r * 0.22, r * 1.08, ry * 1.08, rot, 'rgba(40,30,20,0.42)');
      blob(ctx, px, py, r, ry, rot, col);
      blob(ctx, px + r * 0.22, py - ry * 0.28, r * 0.5, ry * 0.4, rot, 'rgba(255,250,240,0.22)');
      blob(ctx, px - r * 0.2, py + ry * 0.3, r * 0.55, ry * 0.4, rot, 'rgba(60,48,36,0.2)');
      const g = btx.createRadialGradient(px, py, 0, px, py, r * 1.1);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.7, 'rgba(225,225,225,0.8)'); g.addColorStop(1, 'rgba(120,120,120,0)');
      blob(btx, px, py, r * 1.1, ry * 1.1, rot, g);
    });
  }
  const map = finish(canvas, 1.0001, 1.0001);
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

// 鋼の面に残る、薄い泥の跡の濃さ（白い所ほど濃く残る。材質の alphaMap に使う）。どべらでそいだ向き（縦）に筋が入る
export function mudSmearTexture() {
  const W = 128; const H = 256;
  const [canvas, ctx] = canvasOf(W, H);
  const rnd = seeded(29);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 170; i++) {
    const x = rnd() * W; const y = rnd() * H; const r = 5 + rnd() * 16;
    const a = 0.12 + rnd() * 0.26;
    const rx = r * (0.35 + rnd() * 0.3); const ry = r * (1.2 + rnd() * 1.4); const rot = (rnd() - 0.5) * 0.3;
    ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
    for (const dy of [-H, 0, H]) { ctx.beginPath(); ctx.ellipse(x, y + dy, rx, ry, rot, 0, 6.283); ctx.fill(); }
  }
  for (let i = 0; i < 110; i++) {            // そいだ筋：細く縦に、泥が抜けた所・残った所
    const x = rnd() * W; const y = rnd() * H; const len = 20 + rnd() * 70; const lean = (rnd() - 0.5) * 5;
    ctx.strokeStyle = (rnd() < 0.6 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + (0.25 + rnd() * 0.4) + ')'; ctx.lineWidth = 0.8 + rnd() * 2.4;
    for (const dy of [-H, 0, H]) { ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.lineTo(x + lean, y + dy + len); ctx.stroke(); }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 土ぼこりの1つぶ（ふちがぼけた丸）
export function dustTexture() {
  const [canvas, ctx] = canvasOf(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const rnd = seeded(3);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) { ctx.fillStyle = 'rgba(0,0,0,' + (0.08 + rnd() * 0.14) + ')'; ctx.beginPath(); ctx.arc(rnd() * 64, rnd() * 64, 3 + rnd() * 8, 0, 6.283); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  return finish(canvas);
}

// 砕石（敷地に敷いた、灰色の砂利）
export function gravelTexture(repeat = 1) {
  const [canvas, ctx] = canvasOf(256, 256);
  const rnd = seeded(47);
  ctx.fillStyle = '#9c978c'; ctx.fillRect(0, 0, 256, 256);
  speckle(ctx, 256, rnd, 300, ['rgba(130,125,115,0.35)', 'rgba(175,170,160,0.3)'], 4, 16);
  speckle(ctx, 256, rnd, 2200, ['rgba(90,87,80,0.55)', 'rgba(205,200,190,0.5)', 'rgba(120,112,100,0.5)', 'rgba(230,226,216,0.4)'], 0.8, 2.6);
  return finish(canvas, repeat, repeat);
}

// アスファルト
export function asphaltTexture(repeatX = 10, repeatY = 5) {
  const [canvas, ctx] = canvasOf(256, 256);
  const rnd = seeded(23);
  ctx.fillStyle = '#4b4e53'; ctx.fillRect(0, 0, 256, 256);
  speckle(ctx, 256, rnd, 260, ['rgba(60,62,66,0.5)', 'rgba(88,90,95,0.4)'], 4, 18);
  speckle(ctx, 256, rnd, 1600, ['rgba(120,122,126,0.55)', 'rgba(40,41,44,0.6)', 'rgba(150,150,150,0.35)'], 0.5, 1.6);
  return finish(canvas, repeatX, repeatY);
}

// コンクリート（排水溝のふち・歩道）
export function concreteTexture(repeatX = 8, repeatY = 1) {
  const [canvas, ctx] = canvasOf(128, 128);
  const rnd = seeded(31);
  ctx.fillStyle = '#a9abac'; ctx.fillRect(0, 0, 128, 128);
  speckle(ctx, 128, rnd, 200, ['rgba(150,152,153,0.5)', 'rgba(190,191,190,0.45)', 'rgba(120,118,112,0.35)'], 2, 10);
  speckle(ctx, 128, rnd, 400, ['rgba(90,90,90,0.4)', 'rgba(220,220,220,0.4)'], 0.4, 1.2);
  return finish(canvas, repeatX, repeatY);
}

// 泥のむら（タイヤ・タイヤハウスに貼る）。濃い所・乾いて白っぽい所・薄い所
export function mudTexture() {
  const [canvas, ctx] = canvasOf(128, 128);
  const rnd = seeded(7);
  ctx.fillStyle = 'rgba(235,235,235,0.9)'; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 128; const y = rnd() * 128; const r = 2 + rnd() * 9;
    const kind = rnd(); const alpha = 0.35 + rnd() * 0.4;
    if (kind < 0.45) ctx.fillStyle = 'rgba(150,150,150,' + alpha + ')';
    else if (kind < 0.8) ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
    else { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,' + alpha + ')'; }
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rnd() * 0.7), rnd() * 3.14, 0, 6.283);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  return finish(canvas, 1.0001, 1.0001); // 繰り返しを有効にする
}

// 空（上が青、地平線が白っぽい）と薄い雲
export function skyTexture() {
  const [canvas, ctx] = canvasOf(512, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#6fa8de'); g.addColorStop(0.45, '#a9cdec'); g.addColorStop(0.62, '#dbe9f3'); g.addColorStop(1, '#e9eff3');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  const rnd = seeded(5);
  for (let i = 0; i < 9; i++) {
    const cx = rnd() * 512; const cy = 40 + rnd() * 190; const w = 60 + rnd() * 110;
    for (let k = 0; k < 9; k++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.07) + ')';
      ctx.beginPath();
      ctx.ellipse(cx + (rnd() - 0.5) * w, cy + (rnd() - 0.5) * 16, w * (0.25 + rnd() * 0.3), 9 + rnd() * 9, 0, 0, 6.283);
      ctx.fill();
    }
  }
  return finish(canvas);
}

// 看板の文字（板に貼る。片面）
export function labelPlane(text, { width, height, bg = '#ffffff', fg = '#14254a' }) {
  const px = 256;
  const [canvas, ctx] = canvasOf(Math.round(px * (width / height)), px);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
  let font = Math.round(px * 0.56);
  ctx.font = 'bold ' + font + 'px ' + FONT;
  const max = canvas.width * 0.9;
  const w = ctx.measureText(text).width;
  if (w > max) { font = Math.floor(font * (max / w)); ctx.font = 'bold ' + font + 'px ' + FONT; }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + font * 0.04);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: finish(canvas) }));
}
