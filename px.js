'use strict';
/* v2.75 — 캐릭터 픽셀 그림. 아래 한 줄을 false 로 바꾸면 옛 그림(assets/c · anim · eat · rig …)으로 그대로 돌아간다(옛 파일은 지우지 않음).
   그림 = assets/px/<정본 6폴더> (정본 그대로 복사, 고치지 않음) · 자리표 = assets/px/px_data.js
   규칙: 1칸 = 기기 픽셀 정수배(안 번짐) · 같은 캐릭터·같은 레벨은 표정·움직임이 달라도 칸 크기 같음 · 몸 가운데와 발바닥 줄에 맞춰 놓고, 넘치는 불꽃·아이템은 자르지 않음 · 장면 시간 = meta.json */
const PIXEL_CHAR = true;

const PX_ON = PIXEL_CHAR && !!window.PX_DATA;
const PXD = window.PX_DATA || {};
const pxOn = () => PX_ON && !S.placeholder;
if (PX_ON) document.documentElement.classList.add('pxon');
const PX_CUTS = ['01','10','20','30','40','50','60','70','80','90','99'];
const pxDpr = () => Math.max(1, window.devicePixelRatio || 1);
const pxReduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pxFile = p => `assets/px/${p}?v=${VER}`;

/* ===== 그림 받기 ===== */
const PX_IMG = new Map();
function pxImg(p) {
  let e = PX_IMG.get(p);
  if (!e) {
    e = { img: new Image(), ok: false }; PX_IMG.set(p, e);
    e.p = new Promise(res => { e.img.onload = () => { e.ok = true; res(e.img); }; e.img.onerror = () => { PX_IMG.delete(p); console.error('[px]', p); res(null); }; });
    e.img.src = pxFile(p);
  }
  return e;
}
const pxDark = (t, dir) => PXD.dark.includes(t) ? `${dir}_darkbg` : dir;   // 어두운 바탕 그림이 없는 종은 밝은 그림
const pxLvP = (t, c, dark) => `1_levels/${dark ? pxDark(t, 'grid') : 'grid'}/${t}_lv${c}_grid.png`;
const pxExP = (t, c, e) => `1_levels/expr/${t}_${e}_lv${c}_grid.png`;
const pxWrP = (t, c, id) => `5_wear/grid/${t}_lv${c}_${id}.png`;
const pxSwP = (t, c) => `2_pose/swing/${t}_lv${c}_swing_frames.png`;
const pxPoP = (t, c) => `2_pose/motion/${t}_lv${c}_pose_frames.png`;
const pxWmP = t => `5_wear/motion/${t}_lv50_wear_frames.png`;

/* ===== 착용 ===== */
const PX_ORDER = ['aura_fire','aura_spark','bg_gym','bg_river','bg_snow','cape','yogamat','kneesleeve','liftshoes','runshoes','belt','towel','headphones','medal','amulet','gymbag','sunglasses','goggles','cap','headband','beanie','goldcrown','wristband','watch','straps','wraps','dumbbell'];
const PX_REP = ['cap','sunglasses','medal','wristband','belt','runshoes','bg_gym'];
const pxHasWear = (t, c, id) => !!(PXD.wear[t][c] && PXD.wear[t][c][id]);
const pxWorn = (t, lv) => { const c = cutOf(lv), on = wearOn(); return PX_ORDER.filter(id => on.includes(id) && pxHasWear(t, c, id)); };
const pxGround = ids => ids.some(id => /^(bg|aura)_/.test(id));   // 땅에 붙은 그림이 있으면 뛰지 않는다
/* 이 레벨에 입은 그림이 없는 착용 아이템(내 캐릭터 안내용) */
const pxHidden = (t, lv) => wearOn().filter(id => !pxHasWear(t, cutOf(lv), id));

/* ===== 칸 크기 ===== */
/* 몸 가운데 기준 [왼쪽 칸, 오른쪽 칸, 높이] */
function pxExt(t, c, kind, ids = []) {
  const [w, h, a] = PXD.lv[t][c], e = [a, w - 1 - a, h], add = (l, r, H) => { e[0] = Math.max(e[0], l); e[1] = Math.max(e[1], r); e[2] = Math.max(e[2], H); };
  if (kind === 'home') {
    const p = PXD.pose[t][c]; add(p[2], p[0] - 1 - p[2], p[3] + 1);
    const s = PXD.swing[t][c]; if (s) add(s[2], s[0] - 1 - s[2], s[1]);
    if (c === '50') Object.values(PXD.wear[t][c]).forEach(v => add(...v));   // 입고 벗을 때 몸 크기가 바뀌지 않게 항상 넣어 잰다
  }
  if (kind === 'eat') { const x = PXD.eatExt[t + c]; if (x) add(x[0], x[0], x[1]); else add(a + 14, w - a + 13, h); }
  ids.forEach(id => { const v = PXD.wear[t][c] && PXD.wear[t][c][id]; if (v) add(...v); });
  return e;
}
/* 한 칸 = 기기 픽셀 몇 개. mono: Lv.99 칸 크기를 기준으로 낮은 레벨일수록 조금씩만 크게(최대 1.75배) → 낮은 레벨도 잘 보이면서 자라는 게 보인다 */
const pxFit = (e, bw, bh, d) => Math.floor(Math.min(bw / (2 * Math.max(e[0], e[1]) + 1), bh / e[2]) * d + 1e-6);
/* 일반 PC 모니터(1배~1.9배 화면): 한 칸을 잘게 나눌 수 없어 레벨마다 칸을 줄이면 Lv.50 이 Lv.1 보다 작아진다 → 모든 레벨을 같은 칸으로 그려 몸이 자란 만큼 그대로 커 보이게 한다. 휴대폰은 해당 없음 */
const pxPC = () => pxDpr() < 1.95 && window.innerWidth >= 600;
const pxTall = lv => pxOn() && pxPC() && PX_CUTS.indexOf(cutOf(lv)) >= 9;   // 첫 화면에서 자리를 넓혀 주는 레벨(90·99)
/* PC 의 나머지 자리: 자리마다 한 칸 크기 하나를 12종·모든 레벨에 똑같이 쓴다(아이템을 입어도 같음) → 레벨이 올라 작아지는 곳이 없다. 목록·머리글 42칸까지 1점, 카드 2점, 큰 카드(150·170) 3점. 몸이 커서 모자란 자리는 style.css 의 .pxw 가 넓힌다 */
const pxUni = box => Math.floor((box <= 42 ? 1 : box < 150 ? 2 : 3) * pxDpr()) / pxDpr();
function pxCell(t, lv, bw, bh, { kind = 'still', ids = [], mono = true, spill = false } = {}) {   // 반환 css px
  const d = pxDpr(), cut = cutOf(lv);
  if (kind === 'eat' && pxPC()) return Math.max(1, pxFit(pxExt(t, '50', 'eat'), bw, 211, d)) / d;   // PC 먹는 무대도 모든 레벨 같은 칸(가장 큰 Lv.50 장면 기준)
  const one = (c, w = []) => { const e = pxExt(t, c, kind, w); let n = pxFit(e, bw, bh, d);
    if (spill && n < d && e[0] + e[1] + 1 <= bw * 1.5 && e[2] <= bh * 1.3) n = Math.floor(d);   // 작은 칸의 높은 레벨: 잘게 줄이지 않고 칸 밖으로 조금 나오게
    return Math.max(1, n); };
  let n = one(cut, ids);
  if (mono) {
    const k = PX_CUTS.indexOf(cut), top = one(kind === 'eat' ? '50' : '99');   // 먹는 무대는 음식·빛 효과가 가장 큰 Lv.50 장면이 기준
    for (let i = 0; i <= k; i++) n = Math.min(n, Math.max(1, Math.round(top * (1 + .75 * (kind === 'eat' ? Math.max(0, 1 - i / 5) : 1 - i / 10)))), one(PX_CUTS[i]));
  }
  return n / d;
}
const pxN = n => +n.toFixed(4);

/* ===== HTML — 그림 자리는 canvas 하나(1칸 = 1px), 아래 재생기가 그린다 ===== */
const PX_L = 40, PX_T = 61, PX_W = 81, PX_H = 72;   // 넉넉한 판: 가운데 40 · 발바닥 줄 61
/* v2.93 판 폭 = 그 캐릭터가 실제로 쓰는 만큼(몸·표정·움직임·입은 것 중 가장 넓은 쪽의 양옆 같은 칸). 81칸을 다 쓰면 투명한 판이 화면 옆으로 나가 휴대폰 화면이 옆으로 밀린다 */
function pxHalf(t, c, kind, ids, cell = 1) {   // 몸 가운데에서 판 끝까지 칸 수
  const L = [pxExt(t, c, 'still', ids)], add = ([w, , a]) => L.push([a, w - 1 - a]);
  Object.values(PXD.ex[t][c] || {}).forEach(([w, a]) => add([w, 0, a]));
  if (kind !== 'still') { if (PXD.swing[t][c]) add(PXD.swing[t][c]); if (kind === 'home') add(PXD.pose[t][c]); }
  const min = Math.min(PX_L, Math.ceil(Math.max(...L.map(e => Math.max(e[0], e[1])))) + 1);   // +1 = 그림이 판 가장자리에 닿으면 끝줄이 흐려져 한 칸 띄운다
  for (let h = min; h <= Math.min(PX_L, min + 3); h++) { const x = (PX_L - h) * cell; if (Math.abs(x - Math.round(x)) < 1e-6) return h; }   // 줄인 폭이 css px 정수여야 81칸 판과 점 하나까지 똑같이 그려진다
  return min;
}
const pxBox = (t, c, ids) => { if (!ids.length) return PXD.lv[t][c]; const e = pxExt(t, c, 'still', ids), m = Math.max(e[0], e[1]); return [2 * m + 1, e[2], m]; };   // 그림 자리 [폭, 높이, 몸 가운데] 칸
function pxBody(t, lv, cell, { expr = null, ids = [], kind = 'still', full = false, pc = false, at = null } = {}) {
  const c = cutOf(lv), [W, H, ax] = pxBox(t, c, full ? ids : []), half = pxHalf(t, c, kind, ids, cell), cw = 2 * half + 1;
  return `<span class="cimg pxi${pc ? ' pxw' : ''}" style="${at ? `position:absolute;left:${pxN(at[0])}px;top:${pxN(at[1])}px;` : ''}width:${pxN(W * cell)}px;height:${pxN(H * cell)}px"><canvas class="pxc" width="${cw}" height="${PX_H}" data-px="${[t, c, expr || '', kind, ids.join(',')].join('|')}" data-cell="${pxN(cell)}"${at ? ` data-at="${pxN(at[0] + (ax - half) * cell)},${pxN(at[1] + (H - PX_T - 1) * cell)}"` : ''} style="left:${pxN((ax - half) * cell)}px;bottom:${pxN(-(PX_H - 1 - PX_T) * cell)}px;width:${pxN(cw * cell)}px;height:${pxN(PX_H * cell)}px" aria-hidden="true"></canvas></span>`;
}
function pxCharHTML(t, lv, boxH, withRing, expr, same, boxW, opts) {
  const ids = opts.wear ? pxWorn(t, lv) : [], kind = opts.rig ? (opts.pose ? 'home' : 'swing') : 'still';
  const pc = opts.rig && !same && pxPC(), one = pc ? Math.floor((opts.pose ? 3 : 4) * pxDpr()) / pxDpr() : 0;
  if (pc) boxH = Math.max(boxH + (opts.pose ? (pxTall(lv) ? 24 : 0) : PX_CUTS.indexOf(cutOf(lv)) >= 8 ? 20 : 0), Math.ceil(pxExt(t, cutOf(lv), 'still', ids)[2] * one) + 2);   // 배경처럼 큰 아이템을 입으면 자리를 그만큼 높인다
  const uni = !opts.rig && !same && pxPC() ? pxUni(boxH) : 0;
  if (uni) boxH = Math.max(boxH, Math.ceil((pxExt(t, cutOf(lv), 'still', ids)[2] * uni + 2) / .964));
  const cell = pc ? one : uni ? uni : same ? pxPC() ? Math.floor(2.7 * pxDpr()) / pxDpr() : Math.min(...Object.keys(PXD.lv).map(k => pxCell(k, lv, boxH, boxH * .96, { mono: false })))
    : opts.pose ? pxCell(t, lv, Math.min(boxW, 150), boxH * .96, { kind: 'home', ids }) : pxCell(t, lv, boxW, boxH * .96, { kind: opts.rig ? 'home' : 'still', ids });
  const w = PXD.lv[t][cutOf(lv)][0] * cell, d = pxDpr(), gold = withRing && lv >= 99 ? w * 1.1 * 0.12 : 0, db = Math.round(boxH * (1 - .964) * d) / d;
  return `<div class="cbox" style="height:${boxH}px${gold ? `;margin-bottom:${Math.round(gold)}px` : ''}">${withRing ? ringHTML({ w }, lv, boxH) : ''}<span style="display:block;position:relative;bottom:${pxN(db)}px">${pxBody(t, lv, cell, { expr, ids, kind })}</span></div>`;
}
function pxCharFit(t, lv, box, expr) {
  const ids = pxWorn(t, lv), pc = pxPC(); return pxBody(t, lv, pc ? pxUni(box) : pxCell(t, lv, box, box, { ids, spill: box > 32 }), { expr, ids, full: true, pc: pc && box > 42 });
}
const pxAvCell = (t, lv, box, me) => pxPC() ? pxUni(box) : pxCell(t, lv, box, box, { ids: me ? pxWorn(t, lv) : [], mono: false, spill: true });
function pxAvatar(t, lv, box, me) {
  return pxBody(t, lv, pxAvCell(t, lv, box, me), { ids: me ? pxWorn(t, lv) : [], full: true });
}
/* 프로필 원: 지름과 그림의 왼쪽·위 자리를 모두 기기 점 정수로 직접 정한다(가운데 맞춤에 맡기면 홀짝이 다를 때 반 점 밀려 잘리거나 어긋난다).
   지름 = 실제 그림 점(px_hull.js)이 가장자리에서 2점 떨어지는 가장 작은 크기, 80px 이상. 앞 레벨의 원보다 작아지지 않는다 */
function pxCircle(t, c, ids, n, min, max = 1e9) {   // 반환 [지름, 왼쪽, 위] 기기 점 · max 를 넘으면 null
  const [W, H, ax] = pxBox(t, c, ids), at = ((window.PX_HULL || {}).at || {})[t], pts = [];
  ['', ...ids].forEach(id => { const P = at && at[c] && PX_HULL.pt[at[c][id]] || [-ax, 0, W - ax, 0, -ax, H, W - ax, H]; for (let i = 0; i < P.length; i += 2) pts.push([(ax + P[i]) * n, (H - P[i + 1]) * n]); });
  for (let D = min; D <= max; D++) { const x = Math.floor((D - W * n) / 2), y = Math.floor((D - H * n) / 2); if (pts.every(q => Math.hypot(x + q[0] - D / 2, y + q[1] - D / 2) <= D / 2 - 2)) return [D, x, y]; }
  return null;
}
/* 프로필 한 칸 크기: 12종·모든 레벨이 같은 칸(레벨이 올라도 안 작아짐). 넓은 화면은 2px, 휴대폰은 가장 큰 그림까지 원이 144px(좁은 휴대폰은 옆 숫자 세 칸 자리를 뺀 만큼, 360이면 130px) 안에 드는 가장 큰 칸 → 배경을 입으면 한 단계 작은 칸 */
const PX_MAXD = new Map();
function pxProfN(ids, box) {   // 기기 점
  const d = pxDpr(), top = Math.round(pxUni(box) * d), W = window.innerWidth; if (W >= 600) return top;
  const lim = Math.floor(Math.max(box, Math.min(144, W - 230)) * d), key = [d, lim, ids].join('|'); if (PX_MAXD.has(key)) return PX_MAXD.get(key);
  const fits = n => Object.keys(PXD.lv).every(t => PX_CUTS.every(c => pxCircle(t, c, ids.filter(id => pxHasWear(t, c, id)), n, PXD.lv[t][c][0] * n, lim)));
  let n = top; while (n > 1 && !fits(n)) n--;
  PX_MAXD.set(key, n); return n;
}
function pxProfile(p, box) {   // 원형 80px. 몸이 원보다 커지는 레벨은 원을 그만큼 키운다
  const ids = !p.me ? [] : pxPC() ? pxWorn(p.t, p.lv) : PX_ORDER.filter(id => wearOn().includes(id)), d = pxDpr(), n = pxProfN(ids, box), k = PX_CUTS.indexOf(cutOf(p.lv)); let R = [Math.round(box * d)];
  for (let i = 0; i <= k; i++) { const c = PX_CUTS[i]; R = pxCircle(p.t, c, ids.filter(id => pxHasWear(p.t, c, id)), n, R[0]); }
  const D = pxN(R[0] / d);
  return `<span class="pfav pxpf pxpc" style="width:${D}px;height:${D}px">${pxBody(p.t, p.lv, n / d, { ids: p.me ? pxWorn(p.t, p.lv) : [], full: true, at: [R[1] / d, R[2] / d] })}</span>`;
}
const pxIcon = id => `<img class="gicon pxico" src="${pxFile(`4_shop/grid/${id}.png`)}" width="32" height="32" alt="">`;
/* 상점 상품 그림: 화면을 다시 그릴 때마다 새 <img> 를 만들면 풀리는 동안 0.1~0.2초 빈다 → 이미 그려진 그림을 그대로 옮겨 붙인다 */
const PX_SHOP = new Map();
function pxShopKeep(root) {
  const used = new Set();
  root.querySelectorAll('.fitem img, .item img.pxico, .gitem img.pxico').forEach(n => { const k = n.className + n.getAttribute('src'), o = PX_SHOP.get(k); if (used.has(k)) return; used.add(k); if (o && o !== n && o.complete && o.naturalWidth) n.replaceWith(o); else PX_SHOP.set(k, n); });
}
const pxFoodCard = id => `<img class="pxcard" src="${pxFile(`4_shop/card/${id}.png`)}" width="40" height="40" alt="">`;

/* ===== 그리기 ===== */
/* «b 에서 a 와 다른 칸»만 모은 덮개: 지울 칸(cut)과 칠할 칸(col) */
const PX_DIFF = new Map();
function pxPix(img, W, H, x, y) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, x, y); return g.getImageData(0, 0, W, H); }
function pxDiff(key, a, ax, ay, b, bx, by, W, H) {
  let o = PX_DIFF.get(key); if (o) return o;
  const A = pxPix(a, W, H, ax, ay).data, B = pxPix(b, W, H, bx, by), D = B.data, M = new ImageData(W, H), m = M.data;
  for (let i = 0; i < D.length; i += 4) {
    const same = D[i + 3] === A[i + 3] && (!D[i + 3] || (D[i] === A[i] && D[i + 1] === A[i + 1] && D[i + 2] === A[i + 2]));
    if (same) D[i + 3] = 0; else m[i + 3] = 255;
  }
  const mk = d => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(d, 0, 0); return c; };
  o = { cut: mk(M), col: mk(B) }; PX_DIFF.set(key, o); return o;
}
const pxLay = (g, o, x, y) => { g.globalCompositeOperation = 'destination-out'; g.drawImage(o.cut, x, y); g.globalCompositeOperation = 'source-over'; g.drawImage(o.col, x, y); };
const pxExA = (t, c, e) => (PXD.ex[t][c] && PXD.ex[t][c][e]) || [PXD.lv[t][c][0], PXD.lv[t][c][2]];   // 표정 그림 [폭, 몸 가운데]
function pxExprLay(g, t, c, e, up = 0) {   // 표정(얼굴·불꽃) 다른 칸만 얹기
  const [, h, a] = PXD.lv[t][c], [, ea] = pxExA(t, c, e), b = pxImg(pxLvP(t, c)), x = pxImg(pxExP(t, c, e)); if (!b.ok || !x.ok) return;
  pxLay(g, pxDiff(`e${t}${c}${e}`, b.img, PX_L - a, PX_T + 1 - h, x.img, PX_L - ea, PX_T + 1 - h, PX_W, PX_H), 0, -up);
}
/* 몸 + 표정 + 착용. up = 뛰어오른 칸 수(배경·불꽃은 제자리) */
function pxDrawBody(g, t, c, e, ids, up = 0, dark = false) {
  const [, h, a] = PXD.lv[t][c], b = pxImg(pxLvP(t, c, dark)); if (!b.ok) return;
  const wy = PX_T - PXD.floor.wear[t === 'shadow' ? 1 : 0], W = id => { const i = pxImg(pxWrP(t, c, id)), n = pxImg(pxLvP(t, c)); return i.ok && n.ok ? pxDiff(`w${t}${c}${id}`, n.img, PX_L - a, PX_T + 1 - h, i.img, 0, wy, PX_W, PX_H) : null; };
  g.drawImage(b.img, PX_L - a, PX_T + 1 - h - up);
  if (e) pxExprLay(g, t, c, e, up);
  ids.forEach(id => { const o = W(id); if (o) pxLay(g, o, 0, /^(bg|aura)_/.test(id) ? 0 : -up); });
}
const pxNeed = (t, c, e, kind, ids) => {
  const L = [pxLvP(t, c)]; if (e) L.push(pxExP(t, c, e));
  ids.forEach(id => L.push(pxWrP(t, c, id)));
  if (kind !== 'still') { if (ids.length) { L.push(pxExP(t, c, 'sleepy')); } else { if (PXD.swing[t][c]) L.push(pxSwP(t, c)); if (kind === 'home') L.push(pxPoP(t, c)); } }
  return L;
};

/* ===== 재생기 ===== */
const PX_RUN = new Map();   // canvas → 상태
function pxAlign(cv) {   // 칸 가장자리를 기기 픽셀에 딱 맞춤
  const d = pxDpr(), home = cv.closest('.ccw.home');
  if (home) { const k = .375, [t, c, , , w] = cv.dataset.px.split('|'), c0 = +cv.dataset.cell, c1 = (pxPC() ? pxUni(42) : pxCell(t, +c, 42, 42, { ids: w ? w.split(',') : [], mono: false, spill: true })) / k; if (Math.abs(c1 - c0) > 1e-3) { const r = c1 / c0; [cv, cv.parentNode].forEach(e => ['left', 'bottom', 'width', 'height'].forEach(p => { if (e.style[p]) e.style[p] = pxN(parseFloat(e.style[p]) * r) + 'px'; })); cv.dataset.cell = c1; }
    const e = pxBox(t, c, w ? w.split(',') : []), q = v => Math.max(0, Math.round(v * d)) / d / k, sp = cv.parentNode.style, y = q(e[1] * c1 * k - 52.6), x = q(e[0] * c1 * k / 2 - 28);   // 48px 얼굴 자리보다 큰 그림(배경 입은 Lv.99)은 화면 위로 잘리지 않게 내리고, 이름에 닿지 않게 왼쪽으로
    sp.translate = x || y ? `${pxN(-x)}px ${pxN(y)}px` : ''; }
  if (cv.closest('.pxpc')) return pxPut(cv, d);
  cv.style.translate = ''; const r = cv.getBoundingClientRect(); if (!r.width) return; const k = r.width / cv.offsetWidth || 1, f = v => (Math.round(v * d) / d - v) / k, x = f(r.left + window.scrollX), y = f(r.top + window.scrollY);
  if (Math.abs(x) > .01 || Math.abs(y) > .01) cv.style.translate = `${pxN(x)}px ${pxN(y)}px`;
}
/* 프로필: 판의 왼쪽·위를 기기 점 정수로 직접 놓는다. 브라우저가 자리와 폭을 반올림해도 안 바뀌게, 판은 css px 로도 기기 점으로도 정수인 자리·크기(g 의 배수)에 두고 남는 만큼만 transform 으로 옮긴다 */
function pxPut(cv, d) {
  const pf = cv.closest('.pxpc').getBoundingClientRect(), sp = cv.parentNode.getBoundingClientRect(), cell = +cv.dataset.cell, at = cv.dataset.at.split(',').map(Number); if (!pf.width) return;
  let g = 1; while (g < 20 && Math.abs(g * d - Math.round(g * d)) > 1e-6) g++;
  const f = (circle, box, off, scroll) => { const to = Math.round((circle + scroll) * d) + Math.round(off * d), base = Math.round(to / d / g) * g; return [base - box - scroll, (to - base * d) / d]; };
  const [l, x] = f(pf.left, sp.left, at[0], window.scrollX), [t, y] = f(pf.top, sp.top, at[1], window.scrollY);
  Object.assign(cv.style, { left: l + 'px', top: t + 'px', bottom: 'auto', width: cv.width * g + 'px', height: PX_H * g + 'px', transformOrigin: '0 0', transform: `translate(${x}px,${y}px) scale(${Math.round(cell * d) / d / g})` });
}
/* 레벨업 창(어두운 바탕)에 쓸 내 캐릭터 그림: 앞·지금·다음 단계를 미리 받아 둔다 */
function pxDarkPre(t, c) { const k = PX_CUTS.indexOf(c); [k - 1, k, k + 1].forEach(i => { if (PX_CUTS[i]) pxImg(pxLvP(t, PX_CUTS[i], true)); }); }
function pxMount(cv) {
  if (PX_RUN.has(cv)) return;
  const [t, c, e, kind, w] = cv.dataset.px.split('|'), ids = w ? w.split(',') : [], st = { t, c, e, kind, ids, timer: 0, tap: false }; PX_RUN.set(cv, st);
  const g = cv.getContext('2d'); st.g = g; g.setTransform(1, 0, 0, 1, (cv.width - PX_W) / 2, 0);   // 그리는 자리는 81칸 기준 그대로, 판만 좁다
  if (t === S.type && c === cutOf(S.level)) pxDarkPre(t, c);
  const need = pxNeed(t, c, e, kind, ids).map(pxImg), go = () => { if (!cv.isConnected) return pxDrop(cv); pxAlign(cv); pxStill(st); if (kind !== 'still' && !pxReduce()) pxPlay(cv, st); };
  if (need.every(x => x.ok)) go(); else { if (need[0].ok) pxStill(st); Promise.all(need.map(x => x.p)).then(go); }
}
function pxDrop(cv) { const s = PX_RUN.get(cv); if (s) { clearTimeout(s.timer); PX_RUN.delete(cv); } }
const pxClear = g => g.clearRect(0, 0, PX_W, PX_H);
function pxStill(s, up = 0, e = s.e) { pxClear(s.g); pxDrawBody(s.g, s.t, s.c, e, s.ids, up); }
function pxStrip(s, p, i, w, h, a, below = 0) { const im = pxImg(p); if (!im.ok) return false; pxClear(s.g); s.g.drawImage(im.img, i * w, 0, w, h, PX_L - a, PX_T + 1 - h + below, w, h); return true; }
function pxPlay(cv, s) {
  const { t, c, e, kind, ids } = s, wait = (ms, fn) => { clearTimeout(s.timer); s.timer = setTimeout(() => { if (!cv.isConnected) return pxDrop(cv); fn(); }, ms); };
  if (ids.length) {   // 입은 채: 정본 착용 움직임의 뛰는 칸 수·시간(칸 단위) + 졸린 눈 깜빡임. 정본 7종과 똑같이 입으면 그 장면 그대로
    const M = PXD.wm[t], rep = c === '50' && (!e || e === 'happy') && ids.length === PX_REP.length && PX_REP.every(i => ids.includes(i)), n = M.ms.length, hop = !pxGround(ids);
    if (rep) pxImg(pxWmP(t));
    const i0 = M.up.findIndex(u => u > 0), B = e === 'sleepy' ? [] : [1, n - 2];
    const step = i => {
      s.i = i; const ms = M.ms[i];
      if (rep && pxStrip(s, pxWmP(t), i, 81, 71, 40, 71 - 1 - PXD.floor.wear[t === 'shadow' ? 1 : 0])) return wait(ms, () => step((i + 1) % n));
      pxStill(s, hop ? M.up[i] : 0);
      if (B.includes(i) && ms > 260) return wait(ms - 120, () => { pxStill(s, 0, 'sleepy'); wait(120, () => step((i + 1) % n)); });
      wait(ms, () => step((i + 1) % n));
    };
    s.onTap = () => { if (i0 >= 0 && (rep || hop) && !(M.up[s.i] > 0)) step(i0); };
    return step(0);
  }
  const sw = PXD.swing[t][c], po = PXD.pose[t][c], Q = PXD.swingSeq, SM = PXD.swingMs, PM = PXD.poseMs;
  let next = performance.now() + 8000 + Math.random() * 4000, posing = false;
  const swing = i => {
    if (kind === 'home' && performance.now() >= next && Q[i] === 2) return pose(0);
    if (!sw) { pxStill(s); return wait(400, () => swing(2)); }   // 흔들기 그림이 없는 4칸은 가만히
    if (pxStrip(s, pxSwP(t, c), Q[i], sw[0], sw[1], sw[2]) && e) pxExprLay(s.g, t, c, e);
    wait(SM[i], () => swing((i + 1) % Q.length));
  };
  const pose = i => {
    posing = true; s.posing = true;
    if (i >= PM.length) { posing = s.posing = false; next = performance.now() + 8000 + Math.random() * 4000; return swing(2); }
    if (i === PM.length - 1) pxStill(s); else pxStrip(s, pxPoP(t, c), i, po[0], po[1], po[2], po[1] - 1 - po[3]);
    wait(PM[i], () => pose(i + 1));
  };
  if (kind === 'home') s.onTap = () => { if (!posing) pose(0); };
  swing(2);
}
function pxTapHome() { const cv = document.querySelector('#stageWrap canvas.pxc'), s = cv && PX_RUN.get(cv); if (s && s.onTap) s.onTap(); }
if (PX_ON) {
  const scan = () => { PX_RUN.forEach((_, cv) => { if (!cv.isConnected) pxDrop(cv); }); document.querySelectorAll('canvas.pxc').forEach(pxMount); };
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => PX_RUN.forEach((_, cv) => pxAlign(cv)), 120); });
}

/* ===== 진화 연출(어두운 바탕) ===== */
function pxEvoClip(t, ev) {
  if (!ev.big || pxReduce()) return null;
  const to = ev.to >= 99 ? 99 : Math.floor(ev.to / 10) * 10, key = to === 99 ? '98to99' : `${String(to - 1).padStart(2, '0')}to${to}`; if (to <= ev.from) return null;
  const E = PXD.evo, d = pxDpr(), cell = Math.max(1, Math.floor(Math.min(320, $('evoStage').clientHeight || 300) / E.size * d)) / d;
  return { px: `3_evolution/evo_darkbg/${t}/${key}`, w: E.size * cell / 2, h: E.size * cell / 2, ms: E.n * E.ms, bg: '#16161C', key, prev: [t, PX_CUTS[PX_CUTS.indexOf(cutOf(to)) - 1]] };
}
function pxEvoCanvas(box) { let c = box.querySelector('canvas'); if (!c) { c = document.createElement('canvas'); c.className = 'pxevo'; c.width = c.height = PXD.evo.size; box.appendChild(c); } return c; }
async function pxEvoPlay(box, clip, alive) {
  const c = pxEvoCanvas(box), g = c.getContext('2d'), N = PXD.evo.size, im = pxImg(clip.px + '_frames.png'); g.clearRect(0, 0, N, N); pxImg(clip.px + '_last.png');
  const [t, pc] = clip.prev, [, h, ax] = PXD.lv[t][pc], sh = t === 'shadow' ? 1 : 0; let ran = false;   // 장면 그림이 오기 전에도 무대가 비지 않게: 첫 장면과 같은 자리에 진화 전 모습
  const pre = i => { if (i && !ran && alive()) { g.clearRect(0, 0, N, N); g.drawImage(i, 35 - ax + sh, 58 - h + sh); } }, dk = pxImg(pxLvP(t, pc, true));   // 어두운 바탕용 그림만(밝은 바탕용을 먼저 보이면 테두리 색이 바뀌어 보인다). pxDarkPre 가 미리 받아 둠
  if (dk.ok) pre(dk.img); else dk.p.then(pre);
  const img = await im.p; ran = true; if (!img) throw new Error(clip.px); const t0 = performance.now(); let last = -1;
  const f = () => { if (!alive()) return; const i = Math.min(PXD.evo.n - 1, Math.floor((performance.now() - t0) / PXD.evo.ms)); if (i !== last) { last = i; g.clearRect(0, 0, N, N); g.drawImage(img, i * N, 0, N, N, 0, 0, N, N); } if (i < PXD.evo.n - 1) requestAnimationFrame(f); };
  f();
}
function pxEvoLast(box, clip) { const g = pxEvoCanvas(box).getContext('2d'), N = PXD.evo.size; pxImg(clip.px + '_last.png').p.then(i => { if (i) { g.clearRect(0, 0, N, N); g.drawImage(i, 0, 0); } }); }
function pxSetImg(el, t, lv, boxH) {
  const d = pxDpr(), cell = Math.max(1, Math.floor(Math.min(320, boxH) / PXD.evo.size * d)) / d, [w, h] = PXD.lv[t][cutOf(lv)]; el.src = pxFile(pxLvP(t, cutOf(lv), true)); el.style.width = pxN(w * cell) + 'px'; el.style.height = pxN(h * cell) + 'px';
  return { w: w * cell, h: h * cell };
}

/* ===== 먹는 장면 ===== */
/* 그림이 있는 칸(Lv.50 전부 · Lv.1·99 는 물·버거)은 정본 장면 그대로. 없는 레벨·음식이나 아이템을 입었을 때는 지금 픽셀 몸 + 상점 픽셀 음식으로 «받아먹기» */
const pxEatKey = (t, lv, id) => { const k = `${t}_lv${cutOf(lv)}_${id}`; return k in PXD.eat && !pxWorn(t, lv).length ? k : null; };
async function pxEatLoad(t, lv, id) {
  const key = id && pxEatKey(t, lv, id), c = cutOf(lv), L = key ? [`6_eat/frames/${key}.png`] : [pxLvP(t, c), pxExP(t, c, 'sleepy'), pxExP(t, c, 'excited'), pxExP(t, c, 'happy'), ...pxWorn(t, lv).map(w => pxWrP(t, c, w)), ...(id ? [`4_shop/grid/${id}.png`] : [])];
  const r = await Promise.all(L.map(p => pxImg(p).p)); if (r.some(x => !x)) throw new Error('px eat ' + L.join());
  return { px: 1, t, lv, id, key };
}
let PX_BUF = null;
function pxEatFrame(F) {
  const { C, t } = F, cv = EAT.cv, g = cv.getContext('2d'), d = cv.width / parseFloat(cv.style.width), Wc = cv.width / d, cut = cutOf(C.lv), n = Math.round(pxCell(C.t, C.lv, Wc, 207, { kind: 'eat' }) * d), cx = Math.round(cv.width / 2), by = Math.max(Math.round((BASE_Y + 2) * d), pxPC() ? pxExt(C.t, '50', 'eat')[2] * n : 0);   // PC 섀도: 빛 효과 윗줄이 안 잘리게 2px 내림
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
  const sh = C.t === 'shadow' ? 1 : 0; let topRow = PXD.lv[C.t][cut][1];
  if (C.key && !F.idle) {
    const ms = PXD.eatMs[PXD.eat[C.key]]; let i = 0, a = 0; while (i < ms.length - 1 && t >= a + ms[i]) a += ms[i++];
    g.drawImage(pxImg(`6_eat/frames/${C.key}.png`).img, i * 105, 0, 105, 79, cx - 52 * n, by - (PXD.floor.eat[sh] + 1) * n, 105 * n, 79 * n);
    cv.dataset.fr = i;
  } else {
    const ids = pxWorn(C.t, C.lv), eating = !F.idle && t >= ET.swapIn && t < ET.swapOut, te = t - ET.eat0, ph = te >= 0 && t < ET.eat1 ? te % ET.BITE : 999, fin = !F.idle && t >= ET.shiver1 && t < ET.deflate1;
    const e = F.idle ? null : ph < 400 && ph >= 200 ? 'sleepy' : fin ? 'excited' : eating ? 'happy' : null;
    const up = fin && !pxGround(ids) ? [0, 1, 2, 1, 0, 0, 1, 0][Math.min(7, Math.floor((t - ET.shiver1) / 110))] : 0;
    PX_BUF = PX_BUF || Object.assign(document.createElement('canvas'), { width: PX_W, height: PX_H }); const b = PX_BUF.getContext('2d'); pxClear(b); pxDrawBody(b, C.t, cut, e, ids, up);
    g.drawImage(PX_BUF, cx - PX_L * n, by - (PX_T + 1) * n, PX_W * n, PX_H * n);
    if (eating && C.id && t < ET.poof0 - 200) {   // 음식: 얼굴 옆에 떠 있다가 세 번 입으로 다녀온다(칸 단위로만 움직임)
      const f = Math.max(1, Math.round(n / 2)), ext = pxExt(C.t, cut, 'still', ids), q = ph < 100 ? .5 : ph < 300 ? 1 : ph < 400 ? .5 : 0, rx = ext[1] + 7, X = Math.round(rx + (4 - rx) * q), my = PXD.mouth[C.t][cut], Y = PXD.lv[C.t][cut][1] - my;
      g.drawImage(pxImg(`4_shop/grid/${C.id}.png`).img, cx + X * n - 16 * f, by - (Y + (q < 1 ? 1 : 0)) * n - 16 * f, 32 * f, 32 * f);
    }
  }
  if (F.label && t >= 3150 && t < 4350) {   // 받은 경험치 글자(옛 빛기둥·오라·반짝이는 픽셀 장면에 이미 있어 겹쳐 띄우지 않음)
    const u = (t - 3150) / 1200, fs = 22, R = F.R; g.setTransform(d, 0, 0, d, 0, 0); g.save(); g.globalAlpha = Math.min(1, u / .08) * (1 - c01((u - .85) / .15)); g.font = `900 ${fs}px Pretendard, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
    const y = 6; g.strokeStyle = '#16161C'; g.lineWidth = fs * .32; g.strokeText(F.label, Wc / 2, y); g.strokeStyle = R.col; g.lineWidth = fs * .18; g.strokeText(F.label, Wc / 2, y); g.fillStyle = '#fff'; g.fillText(F.label, Wc / 2, y); g.restore();
  }
}

/* ===== 공유 카드 — 정수배로만 키운다 ===== */
async function pxCardImg(t, lv, dark) { const i = await pxImg(pxLvP(t, cutOf(lv), dark)).p; if (!i) return null; const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); c.px = true; return c; }
const pxCardFit = (i, bw, bh, min = 1) => { const k = Math.max(min, Math.floor(Math.min(bw / i.width, bh / i.height) + 1e-6)); return [i.width * k, i.height * k]; };
function pxCardDraw(c, i, x, y, w, h) { const s = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; c.drawImage(i, Math.round(x), Math.round(y), w, h); c.imageSmoothingEnabled = s; }
