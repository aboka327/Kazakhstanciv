// Small pictures drawn on hexes: natural wonders, animals, historic sites, trade points, farms and resource workings.
// Every painter takes the ground point (x, y) and a unit u (roughly half a hex).
import { box, poly, disc, line, arch, smoke, LANDMARKS, OUT } from './marks.js';

const ell = (ctx, x, y, rx, ry, fill, stroke = true) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); };
const shade = (hex, f) => { const v = parseInt(hex.slice(1), 16), c = k => Math.max(0, Math.min(255, Math.round(((v >> k) & 255) * f))); return `rgb(${c(16)},${c(8)},${c(0)})`; };
const ground = (ctx, x, y, u, w = 0.6) => { ctx.fillStyle = 'rgba(20,16,10,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + u * 0.04, u * w, u * 0.13, 0, 0, 6.3); ctx.fill(); };
function tri(ctx, x, y, w, h, light, dark) { poly(ctx, [[x - w, y], [x + w * 0.1, y - h], [x + w * 0.2, y]], light); poly(ctx, [[x + w * 0.2, y], [x + w * 0.1, y - h], [x + w, y]], dark); }
function pine(ctx, x, y, s) { ctx.fillStyle = '#5a4030'; ctx.fillRect(x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.2); poly(ctx, [[x, y - s * 1.3], [x - s * 0.36, y - s * 0.15], [x + s * 0.36, y - s * 0.15]], '#2f6136'); }

// ---------- four-legged animals, facing right ----------
function quad(ctx, x, y, u, o) {
  const L = (o.len || 1) * u * 0.62, H = (o.height || 1) * u * 0.3, leg = (o.leg || 1) * u * 0.36, by = y - leg - H / 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = o.legCol || o.col;
  for (const dx of [-0.36, -0.2, 0.2, 0.36]) ctx.fillRect(x + dx * L - u * 0.035, by, u * 0.07, leg + H / 2);
  const tl = u * (o.tail ?? 0.16);
  ctx.strokeStyle = o.tailCol || o.col; ctx.lineWidth = u * (o.tailW || 0.05); ctx.beginPath(); ctx.moveTo(x - L / 2, by - H * 0.15);
  if (o.tailUp) ctx.quadraticCurveTo(x - L / 2 - tl * 0.9, by + H * 0.6, x - L / 2 - tl * 1.1, by - H * 0.7);
  else ctx.quadraticCurveTo(x - L / 2 - tl * 0.5, by, x - L / 2 - tl * 0.4, by + tl);
  ctx.stroke();
  ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
  for (let k = 0; k < (o.humps || 0); k++) ell(ctx, x + (k - (o.humps - 1) / 2) * L * 0.42, by - H * 0.45, u * 0.13, u * 0.2, o.col);
  if (o.wool) { ctx.fillStyle = o.col; for (const [dx, dy] of [[-0.3, -0.1], [0, -0.25], [0.3, -0.1], [-0.15, 0.2], [0.18, 0.2]]) { ctx.beginPath(); ctx.arc(x + dx * L, by + dy * H, H * 0.52, 0, 6.3); ctx.fill(); ctx.stroke(); } }
  ell(ctx, x, by, L / 2, H / 2, o.col, !o.wool);
  if (o.belly) { ctx.save(); ctx.beginPath(); ctx.rect(x - L, by + H * 0.12, L * 2, H); ctx.clip(); ell(ctx, x, by, L / 2 - u * 0.02, H / 2 - u * 0.02, o.belly, false); ctx.restore(); }
  if (o.spots) { ctx.fillStyle = o.spots; for (const [dx, dy] of [[-0.3, -0.1], [-0.1, 0.12], [0.08, -0.16], [0.26, 0.06], [-0.2, 0.2], [0.18, -0.02]]) { ctx.beginPath(); ctx.arc(x + dx * L, by + dy * H, u * 0.028, 0, 6.3); ctx.fill(); } }
  if (o.stripes) { ctx.strokeStyle = o.stripes; ctx.lineWidth = u * 0.035; for (const dx of [-0.32, -0.16, 0, 0.16, 0.3]) line(ctx, x + dx * L, by - H * 0.42, x + (dx + 0.04) * L, by + H * 0.1); }
  if (o.patches) { ctx.fillStyle = o.patches; ctx.beginPath(); ctx.ellipse(x - L * 0.12, by - H * 0.05, L * 0.16, H * 0.3, 0.4, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + L * 0.24, by + H * 0.1, L * 0.1, H * 0.22, 0, 0, 6.3); ctx.fill(); }
  const nx = x + L * 0.42, ny = by - H * 0.15, hx = nx + u * (o.neckX ?? 0.14), hy = ny - u * (o.neck ?? 0.26), hc = o.headCol || o.col;
  ctx.strokeStyle = OUT; ctx.lineWidth = u * ((o.neckW || 0.13) + 0.07); line(ctx, nx, ny, hx, hy);
  ctx.strokeStyle = o.col; ctx.lineWidth = u * (o.neckW || 0.13); line(ctx, nx, ny, hx, hy);
  if (o.mane) { ctx.strokeStyle = o.mane; ctx.lineWidth = u * 0.06; line(ctx, nx - u * 0.05, ny - u * 0.02, hx - u * 0.06, hy - u * 0.02); }
  ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.04;
  const hr = u * (o.head || 0.12);
  ctx.beginPath(); ctx.ellipse(hx + hr * 0.6, hy + hr * 0.1, hr, hr * 0.62, 0.25, 0, 6.3); ctx.fillStyle = hc; ctx.fill(); ctx.stroke();
  if (o.nose) disc(ctx, hx + hr * 1.45, hy + hr * 0.45, hr * 0.42, o.nose);
  if (o.ears) poly(ctx, [[hx, hy - hr * 0.3], [hx - hr * 0.1, hy - hr * 1.2], [hx + hr * 0.5, hy - hr * 0.5]], hc);
  ctx.lineWidth = u * 0.05;
  if (o.horns === 'lyre') { ctx.strokeStyle = '#b8862e'; line(ctx, hx + hr * 0.2, hy - hr * 0.4, hx + hr * 0.05, hy - hr * 1.9); line(ctx, hx + hr * 0.6, hy - hr * 0.4, hx + hr * 0.75, hy - hr * 1.8); }
  else if (o.horns === 'thin') { ctx.strokeStyle = '#2b2018'; ctx.beginPath(); ctx.moveTo(hx + hr * 0.3, hy - hr * 0.4); ctx.quadraticCurveTo(hx - hr * 0.6, hy - hr * 1.6, hx + hr * 0.3, hy - hr * 2.3); ctx.stroke(); }
  else if (o.horns === 'curl') { ctx.strokeStyle = '#8a7250'; ctx.lineWidth = u * 0.09; ctx.beginPath(); ctx.arc(hx - hr * 0.1, hy - hr * 0.1, hr * 0.85, -2.2, 1.9); ctx.stroke(); }
  else if (o.horns === 'antler') { ctx.strokeStyle = '#6b4a2a'; for (const s of [-1, 1]) { const ax = hx + hr * 0.3 + s * hr * 0.25; line(ctx, ax, hy - hr * 0.4, ax + s * hr * 0.5, hy - hr * 2.2); line(ctx, ax + s * hr * 0.2, hy - hr * 1.1, ax + s * hr * 1.0, hy - hr * 1.5); line(ctx, ax + s * hr * 0.35, hy - hr * 1.6, ax - s * hr * 0.2, hy - hr * 2.3); } }
  else if (o.horns === 'cow') { ctx.strokeStyle = '#efe6d0'; line(ctx, hx + hr * 0.2, hy - hr * 0.5, hx - hr * 0.1, hy - hr * 1.1); line(ctx, hx + hr * 0.7, hy - hr * 0.5, hx + hr * 1.0, hy - hr * 1.1); }
  ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
}
const ANIMALS = {
  saiga: { col: '#dcbf90', belly: '#f3e6cf', len: 0.95, neck: 0.2, nose: '#b08f66', horns: 'lyre', tail: 0.08 },
  snowleopard: { col: '#dcdcd4', belly: '#f6f6f2', leg: 0.68, len: 1.2, neck: 0.1, neckX: 0.18, neckW: 0.15, tail: 0.5, tailW: 0.1, tailUp: true, spots: '#4c4c50', ears: true, head: 0.13 },
  tiger: { col: '#e58b2c', belly: '#fbf3e4', leg: 0.72, len: 1.25, neck: 0.1, neckX: 0.18, neckW: 0.16, tail: 0.45, tailW: 0.08, tailUp: true, stripes: '#2a1a10', ears: true, head: 0.14 },
  kulan: { col: '#d9ae76', belly: '#f6ead4', leg: 1.1, neck: 0.3, mane: '#6b4a2c', tail: 0.2, tailCol: '#6b4a2c', ears: true },
  horse: { col: '#cfa468', legCol: '#5a4030', belly: '#ecd9b6', neck: 0.3, mane: '#3a2a1c', tail: 0.3, tailCol: '#3a2a1c', tailW: 0.08, ears: true },
  gazelle: { col: '#d4a868', belly: '#fbf5ea', leg: 1.12, len: 0.82, neck: 0.3, neckW: 0.1, horns: 'thin', tail: 0.08, tailCol: '#2b2018' },
  argali: { col: '#b99a78', belly: '#ede2cf', leg: 1.0, neck: 0.22, horns: 'curl', tail: 0.07 },
  maral: { col: '#a8703e', belly: '#d9bb93', leg: 1.18, neck: 0.36, horns: 'antler', tail: 0.07 },
  cattle: { col: '#7a4a2e', patches: '#f3ecdf', leg: 0.75, len: 1.15, height: 1.3, neck: 0.06, neckX: 0.16, neckW: 0.17, head: 0.14, horns: 'cow', tail: 0.2 },
  sheep_goats: { col: '#f1ede3', wool: true, legCol: '#3a3028', headCol: '#3a3028', leg: 0.55, len: 0.8, height: 1.25, neck: 0.08, neckX: 0.12, head: 0.11, tail: 0.04 },
  horses: { col: '#6f4428', belly: null, neck: 0.3, mane: '#241810', tail: 0.32, tailCol: '#241810', tailW: 0.08, ears: true },
  camels: { col: '#c9a26a', humps: 2, leg: 1.25, len: 1.05, neck: 0.44, neckX: 0.1, neckW: 0.11, head: 0.11, tail: 0.12 },
  pigs: { col: '#eab0a6', leg: 0.45, len: 1.0, height: 1.3, neck: 0.0, neckX: 0.14, neckW: 0.2, head: 0.13, nose: '#d98f86', tail: 0.06, tailUp: true },
};

// ---------- everything else ----------
const SPRITES = {
  // natural wonders
  cliffs(ctx, x, y, u) { // chalk towers and fins
    for (const [dx, w, h] of [[-0.55, 0.2, 0.75], [-0.2, 0.26, 1.15], [0.2, 0.18, 0.9], [0.52, 0.24, 0.6]]) {
      poly(ctx, [[x + (dx - w) * u, y], [x + (dx - w * 0.6) * u, y - h * u], [x + (dx + w * 0.3) * u, y - h * 1.05 * u], [x + (dx + w * 0.4) * u, y]], '#f6f3e8');
      poly(ctx, [[x + (dx + w * 0.4) * u, y], [x + (dx + w * 0.3) * u, y - h * 1.05 * u], [x + (dx + w) * u, y - h * 0.8 * u], [x + (dx + w) * u, y]], '#cfc8b4');
      ctx.strokeStyle = 'rgba(120,105,80,0.45)'; for (const k of [0.3, 0.6]) line(ctx, x + (dx - w * 0.85) * u, y - h * k * u, x + (dx + w) * u, y - h * k * u); ctx.strokeStyle = OUT;
    }
  },
  colourhills(ctx, x, y, u) { // banded clay hills
    for (const [dx, w, h] of [[-0.4, 0.5, 0.6], [0.3, 0.55, 0.8], [0, 0.45, 0.45]]) {
      ctx.save(); ctx.beginPath(); ctx.moveTo(x + (dx - w) * u, y); ctx.quadraticCurveTo(x + dx * u, y - h * 2 * u, x + (dx + w) * u, y); ctx.closePath(); ctx.clip();
      ['#f1ead8', '#d9583a', '#e9b55a', '#c9472f', '#f1ead8'].forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(x + (dx - w) * u, y - (k + 1) * h * 0.21 * u, w * 2 * u, h * 0.22 * u); });
      ctx.restore(); ctx.beginPath(); ctx.moveTo(x + (dx - w) * u, y); ctx.quadraticCurveTo(x + dx * u, y - h * 2 * u, x + (dx + w) * u, y); ctx.stroke();
    }
  },
  peak(ctx, x, y, u) { // a great snow pyramid
    tri(ctx, x - 0.5 * u, y, 0.45 * u, 0.8 * u, '#b9ab98', '#7c6f60'); tri(ctx, x + 0.5 * u, y, 0.42 * u, 0.7 * u, '#b9ab98', '#7c6f60');
    tri(ctx, x, y, 0.72 * u, 1.75 * u, '#d9c7b8', '#8a7c70');
    poly(ctx, [[x + 0.072 * u, y - 1.75 * u], [x - 0.36 * u, y - 0.85 * u], [x - 0.18 * u, y - 0.98 * u], [x - 0.02 * u, y - 0.8 * u], [x + 0.14 * u, y - 0.95 * u]], '#ffffff');
    poly(ctx, [[x + 0.072 * u, y - 1.75 * u], [x + 0.14 * u, y - 0.95 * u], [x + 0.3 * u, y - 0.82 * u], [x + 0.44 * u, y - 0.9 * u]], '#cfdbe8');
  },
  lake(ctx, x, y, u) {
    pine(ctx, x - 0.5 * u, y - 0.25 * u, u * 0.5); pine(ctx, x + 0.45 * u, y - 0.3 * u, u * 0.55); pine(ctx, x + 0.1 * u, y - 0.36 * u, u * 0.45);
    ell(ctx, x, y - 0.12 * u, 0.62 * u, 0.26 * u, '#3fbdb6'); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; line(ctx, x - 0.3 * u, y - 0.18 * u, x + 0.1 * u, y - 0.18 * u); ctx.strokeStyle = OUT;
  },
  sunkenlake(ctx, x, y, u) { // drowned spruce trunks standing in turquoise water
    ell(ctx, x, y - 0.14 * u, 0.66 * u, 0.3 * u, '#2fb3ac');
    ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = u * 0.06; for (const [dx, h] of [[-0.36, 0.7], [-0.14, 0.95], [0.08, 0.8], [0.3, 1.0], [0.46, 0.6]]) line(ctx, x + dx * u, y - 0.12 * u, x + dx * u, y - (0.12 + h) * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
  },
  canyon(ctx, x, y, u) {
    poly(ctx, [[x - 0.75 * u, y], [x - 0.75 * u, y - 0.75 * u], [x - 0.45 * u, y - 0.8 * u], [x - 0.4 * u, y - 0.5 * u], [x - 0.2 * u, y - 0.45 * u], [x - 0.1 * u, y]], '#d06a3e');
    poly(ctx, [[x + 0.75 * u, y], [x + 0.75 * u, y - 0.9 * u], [x + 0.5 * u, y - 0.95 * u], [x + 0.42 * u, y - 0.6 * u], [x + 0.2 * u, y - 0.5 * u], [x + 0.1 * u, y]], '#a84c2c');
    ctx.strokeStyle = 'rgba(90,40,20,0.5)'; line(ctx, x - 0.75 * u, y - 0.4 * u, x - 0.22 * u, y - 0.26 * u); line(ctx, x + 0.75 * u, y - 0.5 * u, x + 0.22 * u, y - 0.3 * u);
    ctx.strokeStyle = '#5ca4d0'; ctx.lineWidth = u * 0.08; line(ctx, x - 0.06 * u, y, x + 0.04 * u, y - 0.3 * u); ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
  },
  dune(ctx, x, y, u) {
    ctx.beginPath(); ctx.moveTo(x - 0.85 * u, y); ctx.quadraticCurveTo(x - 0.1 * u, y - 1.1 * u, x + 0.3 * u, y - 0.75 * u); ctx.quadraticCurveTo(x + 0.6 * u, y - 0.4 * u, x + 0.85 * u, y); ctx.closePath(); ctx.fillStyle = '#efd48e'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 0.3 * u, y - 0.75 * u); ctx.quadraticCurveTo(x + 0.1 * u, y - 0.3 * u, x + 0.3 * u, y); ctx.lineTo(x + 0.85 * u, y); ctx.quadraticCurveTo(x + 0.6 * u, y - 0.4 * u, x + 0.3 * u, y - 0.75 * u); ctx.fillStyle = '#c9a65e'; ctx.fill(); ctx.stroke();
  },
  rocklake(ctx, x, y, u) { // granite outcrops, pines and a lake
    pine(ctx, x - 0.62 * u, y - 0.1 * u, u * 0.55); pine(ctx, x + 0.64 * u, y - 0.12 * u, u * 0.5);
    for (const [dx, w, h] of [[-0.25, 0.3, 0.75], [0.15, 0.36, 1.0], [0.42, 0.22, 0.55]]) { ctx.beginPath(); ctx.moveTo(x + (dx - w) * u, y - 0.15 * u); ctx.bezierCurveTo(x + (dx - w) * u, y - h * u, x + (dx + w * 0.4) * u, y - h * 1.2 * u, x + (dx + w) * u, y - 0.15 * u); ctx.closePath(); ctx.fillStyle = '#b3aaa0'; ctx.fill(); ctx.stroke(); }
    ell(ctx, x, y, 0.5 * u, 0.16 * u, '#4a9fc8');
  },
  mesa(ctx, x, y, u) { // a lone table mountain
    poly(ctx, [[x - 0.8 * u, y], [x - 0.5 * u, y - 0.45 * u], [x + 0.55 * u, y - 0.45 * u], [x + 0.85 * u, y]], '#cdbb98');
    poly(ctx, [[x - 0.48 * u, y - 0.45 * u], [x - 0.4 * u, y - 1.0 * u], [x + 0.42 * u, y - 1.05 * u], [x + 0.52 * u, y - 0.45 * u]], '#f1ead6');
    poly(ctx, [[x + 0.2 * u, y - 0.45 * u], [x + 0.24 * u, y - 1.04 * u], [x + 0.42 * u, y - 1.05 * u], [x + 0.52 * u, y - 0.45 * u]], '#c9c0a8');
    ctx.strokeStyle = 'rgba(120,105,80,0.45)'; line(ctx, x - 0.44 * u, y - 0.7 * u, x + 0.48 * u, y - 0.72 * u); ctx.strokeStyle = OUT;
  },
  balls(ctx, x, y, u) {
    for (const [dx, dy, r] of [[-0.45, -0.05, 0.24], [0.02, -0.02, 0.32], [0.48, -0.08, 0.2], [-0.15, 0.12, 0.14], [0.3, 0.14, 0.12]]) { disc(ctx, x + dx * u, y + (dy - r) * u, r * u, '#a9957c'); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(x + (dx - r * 0.3) * u, y + (dy - r * 1.3) * u, r * 0.35 * u, 0, 6.3); ctx.fill(); }
  },
  depression(ctx, x, y, u) { // a sunken basin with a salt floor
    ell(ctx, x, y - 0.2 * u, 0.8 * u, 0.36 * u, '#b89a6c'); ell(ctx, x, y - 0.14 * u, 0.6 * u, 0.25 * u, '#8f744e'); ell(ctx, x, y - 0.08 * u, 0.38 * u, 0.14 * u, '#f3efe6');
  },
  appletree(ctx, x, y, u) {
    ctx.fillStyle = '#5a4030'; ctx.fillRect(x - 0.07 * u, y - 0.5 * u, 0.14 * u, 0.5 * u);
    disc(ctx, x, y - 0.85 * u, 0.5 * u, '#4f8f3e'); disc(ctx, x - 0.3 * u, y - 0.65 * u, 0.3 * u, '#5a9c47'); disc(ctx, x + 0.32 * u, y - 0.68 * u, 0.28 * u, '#458338');
    ctx.fillStyle = '#d63a2f'; for (const [dx, dy] of [[-0.3, -0.7], [0.05, -1.0], [0.3, -0.72], [-0.05, -0.62], [0.18, -0.9], [-0.22, -0.95]]) { ctx.beginPath(); ctx.arc(x + dx * u, y + dy * u, 0.07 * u, 0, 6.3); ctx.fill(); }
  },
  // birds and sea mammals
  flamingo(ctx, x, y, u) {
    ell(ctx, x, y, 0.7 * u, 0.16 * u, 'rgba(90,160,200,0.7)', false);
    for (const [dx, s] of [[-0.25, 1], [0.28, 0.82]]) {
      const bx = x + dx * u, by = y - 0.62 * s * u;
      ctx.strokeStyle = '#e07c94'; ctx.lineWidth = u * 0.035; line(ctx, bx - 0.04 * u, by, bx - 0.04 * u, y); line(ctx, bx + 0.05 * u, by, bx + 0.08 * u, y);
      ctx.lineWidth = u * 0.07; ctx.beginPath(); ctx.moveTo(bx + 0.14 * s * u, by - 0.05 * u); ctx.bezierCurveTo(bx + 0.4 * s * u, by - 0.2 * u, bx + 0.02 * u, by - 0.42 * s * u, bx + 0.26 * s * u, by - 0.62 * s * u); ctx.stroke();
      ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.04; ell(ctx, bx, by, 0.2 * s * u, 0.13 * s * u, '#f3a1b6'); disc(ctx, bx + 0.28 * s * u, by - 0.64 * s * u, 0.055 * u, '#f3a1b6');
      ctx.strokeStyle = '#222'; ctx.lineWidth = u * 0.045; line(ctx, bx + 0.32 * s * u, by - 0.62 * s * u, bx + 0.4 * s * u, by - 0.54 * s * u); ctx.strokeStyle = OUT;
    }
  },
  pelican(ctx, x, y, u) {
    ell(ctx, x, y, 0.65 * u, 0.15 * u, 'rgba(90,160,200,0.7)', false);
    ell(ctx, x - 0.05 * u, y - 0.32 * u, 0.36 * u, 0.24 * u, '#f8f6f0');
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.17; line(ctx, x + 0.22 * u, y - 0.4 * u, x + 0.3 * u, y - 0.85 * u); ctx.strokeStyle = '#f8f6f0'; ctx.lineWidth = u * 0.11; line(ctx, x + 0.22 * u, y - 0.4 * u, x + 0.3 * u, y - 0.85 * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.04; disc(ctx, x + 0.31 * u, y - 0.88 * u, 0.1 * u, '#f8f6f0'); poly(ctx, [[x + 0.36 * u, y - 0.93 * u], [x + 0.85 * u, y - 0.7 * u], [x + 0.42 * u, y - 0.72 * u]], '#f0a23a');
  },
  eagle(ctx, x, y, u) { // soaring, seen from below
    ground(ctx, x, y, u, 0.45); const cy = y - 0.85 * u;
    poly(ctx, [[x, cy], [x - 0.95 * u, cy - 0.35 * u], [x - 0.8 * u, cy + 0.05 * u], [x - 0.3 * u, cy + 0.16 * u]], '#5a3d26'); poly(ctx, [[x, cy], [x + 0.95 * u, cy - 0.35 * u], [x + 0.8 * u, cy + 0.05 * u], [x + 0.3 * u, cy + 0.16 * u]], '#4a301c');
    ell(ctx, x, cy + 0.06 * u, 0.12 * u, 0.24 * u, '#3a2616'); poly(ctx, [[x - 0.1 * u, cy + 0.24 * u], [x + 0.1 * u, cy + 0.24 * u], [x + 0.16 * u, cy + 0.48 * u], [x - 0.16 * u, cy + 0.48 * u]], '#f3ead6'); disc(ctx, x, cy - 0.2 * u, 0.08 * u, '#e9d9b0');
  },
  seal(ctx, x, y, u) {
    ell(ctx, x, y - 0.06 * u, 0.75 * u, 0.2 * u, '#eaf4fa');
    ctx.beginPath(); ctx.moveTo(x - 0.55 * u, y - 0.16 * u); ctx.bezierCurveTo(x - 0.2 * u, y - 0.5 * u, x + 0.15 * u, y - 0.4 * u, x + 0.3 * u, y - 0.62 * u); ctx.bezierCurveTo(x + 0.52 * u, y - 0.74 * u, x + 0.6 * u, y - 0.5 * u, x + 0.44 * u, y - 0.42 * u); ctx.bezierCurveTo(x + 0.34 * u, y - 0.2 * u, x + 0.1 * u, y - 0.1 * u, x - 0.55 * u, y - 0.16 * u); ctx.fillStyle = '#8b939c'; ctx.fill(); ctx.stroke();
    poly(ctx, [[x - 0.55 * u, y - 0.16 * u], [x - 0.78 * u, y - 0.3 * u], [x - 0.74 * u, y - 0.08 * u]], '#757d86'); ctx.fillStyle = '#15171a'; ctx.beginPath(); ctx.arc(x + 0.44 * u, y - 0.6 * u, 0.03 * u, 0, 6.3); ctx.fill();
  },
  // historic sites
  kurgan(ctx, x, y, u) { // burial mound ringed with stones
    ctx.beginPath(); ctx.moveTo(x - 0.8 * u, y); ctx.quadraticCurveTo(x, y - 1.25 * u, x + 0.8 * u, y); ctx.closePath(); ctx.fillStyle = '#a8a35c'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 0.1 * u, y - 0.6 * u); ctx.quadraticCurveTo(x + 0.5 * u, y - 0.45 * u, x + 0.8 * u, y); ctx.lineTo(x + 0.1 * u, y); ctx.closePath(); ctx.fillStyle = 'rgba(70,70,30,0.3)'; ctx.fill();
    for (const dx of [-0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.78]) disc(ctx, x + dx * u, y + 0.03 * u, 0.06 * u, '#cfc8ba');
    box(ctx, x - 1.02 * u, y, 0.1 * u, 0.36 * u, '#b5aea0');
  },
  petroglyph(ctx, x, y, u) { // sun-headed figure and animals cut into dark rock
    poly(ctx, [[x - 0.7 * u, y], [x - 0.6 * u, y - 0.8 * u], [x - 0.1 * u, y - 1.05 * u], [x + 0.55 * u, y - 0.9 * u], [x + 0.72 * u, y]], '#5b4638');
    ctx.strokeStyle = '#f0dfbf'; ctx.lineWidth = u * 0.045;
    ctx.beginPath(); ctx.arc(x - 0.25 * u, y - 0.72 * u, 0.11 * u, 0, 6.3); ctx.stroke(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; line(ctx, x - 0.25 * u + Math.cos(a) * 0.14 * u, y - 0.72 * u + Math.sin(a) * 0.14 * u, x - 0.25 * u + Math.cos(a) * 0.2 * u, y - 0.72 * u + Math.sin(a) * 0.2 * u); }
    line(ctx, x - 0.25 * u, y - 0.6 * u, x - 0.25 * u, y - 0.3 * u); line(ctx, x - 0.38 * u, y - 0.45 * u, x - 0.12 * u, y - 0.45 * u); line(ctx, x - 0.25 * u, y - 0.3 * u, x - 0.35 * u, y - 0.14 * u); line(ctx, x - 0.25 * u, y - 0.3 * u, x - 0.15 * u, y - 0.14 * u);
    line(ctx, x + 0.1 * u, y - 0.4 * u, x + 0.45 * u, y - 0.4 * u); line(ctx, x + 0.14 * u, y - 0.4 * u, x + 0.14 * u, y - 0.22 * u); line(ctx, x + 0.4 * u, y - 0.4 * u, x + 0.4 * u, y - 0.22 * u); line(ctx, x + 0.45 * u, y - 0.4 * u, x + 0.52 * u, y - 0.56 * u, x + 0.42 * u, y - 0.66 * u);
    ctx.strokeStyle = OUT;
  },
  ruins(ctx, x, y, u) { // weathered mud-brick walls
    box(ctx, x - 0.75 * u, y, 0.3 * u, 0.55 * u, '#d6bc90'); box(ctx, x - 0.45 * u, y, 0.35 * u, 0.3 * u, '#cbb084');
    poly(ctx, [[x - 0.1 * u, y], [x - 0.1 * u, y - 0.75 * u], [x + 0.05 * u, y - 0.9 * u], [x + 0.2 * u, y - 0.7 * u], [x + 0.2 * u, y]], '#dcc49a'); arch(ctx, x + 0.05 * u, y, 0.08 * u, 0.42 * u, '#6b5238');
    box(ctx, x + 0.2 * u, y, 0.28 * u, 0.4 * u, '#cbb084'); poly(ctx, [[x + 0.48 * u, y], [x + 0.48 * u, y - 0.62 * u], [x + 0.62 * u, y - 0.5 * u], [x + 0.8 * u, y - 0.2 * u], [x + 0.8 * u, y]], '#d6bc90');
  },
  mausoleum(ctx, x, y, u) { LANDMARKS.mausoleum(ctx, x, y, u * 1.3); },
  cavemosque(ctx, x, y, u) { // a doorway cut into a chalk cliff
    poly(ctx, [[x - 0.8 * u, y], [x - 0.7 * u, y - 0.7 * u], [x - 0.3 * u, y - 1.1 * u], [x + 0.35 * u, y - 1.0 * u], [x + 0.8 * u, y - 0.5 * u], [x + 0.85 * u, y]], '#efe9d8');
    ctx.strokeStyle = 'rgba(120,105,80,0.45)'; line(ctx, x - 0.72 * u, y - 0.5 * u, x + 0.8 * u, y - 0.42 * u); ctx.strokeStyle = OUT;
    arch(ctx, x, y, 0.16 * u, 0.5 * u, '#3a2c20'); ctx.strokeStyle = '#d8a93a'; ctx.lineWidth = u * 0.05; ctx.beginPath(); ctx.arc(x, y - 0.75 * u, 0.09 * u, 0.6, 5.2); ctx.stroke(); ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
  },
  settlement(ctx, x, y, u) { // sunken round houses
    for (const [dx, r] of [[-0.38, 0.36], [0.34, 0.42]]) { ctx.beginPath(); ctx.arc(x + dx * u, y, r * u, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#b89a66'; ctx.fill(); ctx.stroke(); arch(ctx, x + dx * u, y, 0.08 * u, 0.22 * u, '#4a3826'); }
    ctx.strokeStyle = '#6b5238'; for (let k = 0; k < 6; k++) line(ctx, x + (-0.9 + k * 0.08) * u, y, x + (-0.9 + k * 0.08) * u, y - 0.22 * u); line(ctx, x - 0.92 * u, y - 0.14 * u, x - 0.48 * u, y - 0.14 * u); ctx.strokeStyle = OUT;
  },
  memorial(ctx, x, y, u) { // a tall memorial arch
    ctx.beginPath(); ctx.moveTo(x - 0.5 * u, y); ctx.lineTo(x - 0.4 * u, y - 0.9 * u); ctx.quadraticCurveTo(x, y - 1.6 * u, x + 0.4 * u, y - 0.9 * u); ctx.lineTo(x + 0.5 * u, y); ctx.lineTo(x + 0.26 * u, y); ctx.lineTo(x + 0.2 * u, y - 0.8 * u); ctx.quadraticCurveTo(x, y - 1.2 * u, x - 0.2 * u, y - 0.8 * u); ctx.lineTo(x - 0.26 * u, y); ctx.closePath(); ctx.fillStyle = '#b9bcc2'; ctx.fill(); ctx.stroke();
    box(ctx, x - 0.07 * u, y, 0.14 * u, 0.3 * u, '#6b6f78');
  },
  testsite(ctx, x, y, u) { // a blast-scarred concrete tower beside a warning sign
    ell(ctx, x - 0.1 * u, y - 0.04 * u, 0.75 * u, 0.2 * u, '#8f8674');
    poly(ctx, [[x - 0.5 * u, y - 0.05 * u], [x - 0.42 * u, y - 0.95 * u], [x - 0.18 * u, y - 1.05 * u], [x - 0.02 * u, y - 0.85 * u], [x - 0.1 * u, y - 0.05 * u]], '#a9a9a4');
    poly(ctx, [[x + 0.42 * u, y - 0.1 * u], [x + 0.62 * u, y - 0.5 * u], [x + 0.82 * u, y - 0.1 * u]], '#f2cf3a'); ctx.fillStyle = '#1c1408'; ctx.beginPath(); ctx.arc(x + 0.62 * u, y - 0.24 * u, 0.06 * u, 0, 6.3); ctx.fill();
  },
  rocket(ctx, x, y, u) { LANDMARKS.rocket(ctx, x - 0.15 * u, y, u * 1.1); },
  // trade and transport
  gate(ctx, x, y, u) { // border post with a striped barrier
    box(ctx, x - 0.75 * u, y, 0.36 * u, 0.5 * u, '#e9e2d2'); poly(ctx, [[x - 0.82 * u, y - 0.5 * u], [x - 0.57 * u, y - 0.72 * u], [x - 0.32 * u, y - 0.5 * u]], '#3f7fb5');
    box(ctx, x - 0.2 * u, y, 0.1 * u, 0.5 * u, '#8b8f96');
    for (let k = 0; k < 5; k++) { ctx.fillStyle = k % 2 ? '#f4f4f0' : '#d0392b'; ctx.fillRect(x + (-0.1 + k * 0.18) * u, y - 0.46 * u, 0.18 * u, 0.1 * u); } ctx.strokeRect(x - 0.1 * u, y - 0.46 * u, 0.9 * u, 0.1 * u);
    line(ctx, x - 0.57 * u, y - 0.72 * u, x - 0.57 * u, y - 1.25 * u); poly(ctx, [[x - 0.57 * u, y - 1.25 * u], [x - 0.2 * u, y - 1.14 * u], [x - 0.57 * u, y - 1.0 * u]], '#27a9c9');
  },
  railgate(ctx, x, y, u) { // a container train at the frontier
    ctx.strokeStyle = '#3a3026'; ctx.lineWidth = u * 0.05; line(ctx, x - 0.9 * u, y, x + 0.9 * u, y); for (let k = 0; k < 9; k++) line(ctx, x + (-0.85 + k * 0.21) * u, y - 0.05 * u, x + (-0.85 + k * 0.21) * u, y + 0.05 * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
    ['#d0392b', '#2f7fb8', '#e2a93a'].forEach((c, k) => box(ctx, x + (-0.82 + k * 0.42) * u, y - 0.06 * u, 0.38 * u, 0.32 * u, c));
    box(ctx, x + 0.46 * u, y - 0.06 * u, 0.36 * u, 0.42 * u, '#3a6b4a'); ctx.fillStyle = '#cfe6f2'; ctx.fillRect(x + 0.64 * u, y - 0.42 * u, 0.13 * u, 0.13 * u);
    line(ctx, x - 0.95 * u, y, x - 0.95 * u, y - 1.0 * u); poly(ctx, [[x - 0.95 * u, y - 1.0 * u], [x - 0.62 * u, y - 0.9 * u], [x - 0.95 * u, y - 0.78 * u]], '#27a9c9');
  },
  port(ctx, x, y, u) { // quay crane and a loaded ship
    ell(ctx, x + 0.1 * u, y + 0.02 * u, 0.85 * u, 0.16 * u, 'rgba(70,140,190,0.8)', false);
    ctx.strokeStyle = '#c9412f'; ctx.lineWidth = u * 0.07; line(ctx, x - 0.75 * u, y, x - 0.75 * u, y - 1.0 * u); line(ctx, x - 0.45 * u, y, x - 0.45 * u, y - 1.0 * u); line(ctx, x - 0.9 * u, y - 1.0 * u, x + 0.1 * u, y - 1.0 * u); line(ctx, x - 0.6 * u, y - 1.0 * u, x - 0.6 * u, y - 1.3 * u, x + 0.1 * u, y - 1.0 * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.03; line(ctx, x - 0.1 * u, y - 1.0 * u, x - 0.1 * u, y - 0.6 * u); ctx.lineWidth = u * 0.045;
    poly(ctx, [[x - 0.3 * u, y - 0.3 * u], [x + 0.9 * u, y - 0.3 * u], [x + 0.72 * u, y], [x - 0.18 * u, y]], '#2d3f5c');
    ['#e2a93a', '#d0392b', '#2f9fb8'].forEach((c, k) => box(ctx, x + (-0.14 + k * 0.24) * u, y - 0.3 * u, 0.22 * u, 0.2 * u, c)); box(ctx, x + 0.62 * u, y - 0.3 * u, 0.18 * u, 0.34 * u, '#f4f4f0');
  },
  airport(ctx, x, y, u) { // an airliner on a runway, from above
    ctx.save(); ctx.translate(x, y - 0.3 * u); ctx.rotate(-0.5);
    ctx.fillStyle = '#5c6066'; ctx.fillRect(-0.8 * u, -0.13 * u, 1.6 * u, 0.26 * u); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = u * 0.03; ctx.setLineDash([u * 0.12, u * 0.1]); line(ctx, -0.72 * u, 0, 0.72 * u, 0); ctx.setLineDash([]);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.04;
    poly(ctx, [[-0.02 * u, 0], [-0.2 * u, -0.5 * u], [-0.06 * u, -0.5 * u], [0.2 * u, 0], [-0.06 * u, 0.5 * u], [-0.2 * u, 0.5 * u]], '#f4f4f0');
    poly(ctx, [[-0.42 * u, 0], [-0.52 * u, -0.2 * u], [-0.43 * u, -0.2 * u], [-0.32 * u, 0], [-0.43 * u, 0.2 * u], [-0.52 * u, 0.2 * u]], '#f4f4f0');
    ctx.beginPath(); ctx.ellipse(0, 0, 0.55 * u, 0.075 * u, 0, 0, 6.3); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
    ctx.restore();
  },
  // farming
  grain(ctx, x, y, u) { // sheaves of wheat
    for (const [dx, s] of [[-0.4, 0.85], [0.1, 1.05], [0.52, 0.8]]) {
      const bx = x + dx * u, h = s * u;
      poly(ctx, [[bx - 0.2 * h, y], [bx - 0.08 * h, y - 0.5 * h], [bx - 0.3 * h, y - 0.95 * h], [bx, y - 1.1 * h], [bx + 0.3 * h, y - 0.95 * h], [bx + 0.08 * h, y - 0.5 * h], [bx + 0.2 * h, y]], '#e6bd3f');
      ctx.strokeStyle = '#a8792a'; line(ctx, bx - 0.1 * h, y - 0.5 * h, bx + 0.1 * h, y - 0.5 * h); line(ctx, bx, y - 0.5 * h, bx, y - 1.0 * h); line(ctx, bx - 0.05 * h, y - 0.5 * h, bx - 0.18 * h, y - 0.92 * h); line(ctx, bx + 0.05 * h, y - 0.5 * h, bx + 0.18 * h, y - 0.92 * h); ctx.strokeStyle = OUT;
    }
  },
  // resource workings
  pit(ctx, x, y, u, o) { // open-cast mine: terraces stepping down, with a heap of ore beside it
    const c = o.color || '#b08a60';
    ell(ctx, x - 0.12 * u, y - 0.3 * u, 0.78 * u, 0.36 * u, shade(c, 1.05)); ell(ctx, x - 0.12 * u, y - 0.24 * u, 0.58 * u, 0.26 * u, shade(c, 0.82)); ell(ctx, x - 0.12 * u, y - 0.18 * u, 0.38 * u, 0.16 * u, shade(c, 0.62)); ell(ctx, x - 0.12 * u, y - 0.13 * u, 0.18 * u, 0.07 * u, shade(c, 0.42));
    poly(ctx, [[x + 0.45 * u, y], [x + 0.72 * u, y - 0.42 * u], [x + 0.98 * u, y]], c);
  },
  coalpit(ctx, x, y, u) { SPRITES.pit(ctx, x, y, u, { color: '#4a4a50' }); LANDMARKS.headframe(ctx, x - 0.75 * u, y - 0.1 * u, u * 0.6); },
  oilfield(ctx, x, y, u) {
    box(ctx, x + 0.42 * u, y, 0.42 * u, 0.4 * u, '#c9cdd3'); ell(ctx, x + 0.63 * u, y - 0.4 * u, 0.21 * u, 0.07 * u, '#e3e6ea');
    LANDMARKS.pumpjack(ctx, x - 0.22 * u, y, u * 0.95);
  },
  wellfield(ctx, x, y, u) { // rows of leaching wells and a drum of yellowcake
    ctx.strokeStyle = '#6b6f78'; ctx.lineWidth = u * 0.05; line(ctx, x - 0.8 * u, y - 0.12 * u, x + 0.3 * u, y - 0.12 * u); line(ctx, x - 0.6 * u, y - 0.36 * u, x + 0.3 * u, y - 0.36 * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = u * 0.045;
    for (const [dx, dy] of [[-0.7, 0], [-0.35, 0], [0, 0], [-0.5, -0.24], [-0.15, -0.24], [0.2, -0.24]]) { box(ctx, x + dx * u, y + dy * u, 0.12 * u, 0.24 * u, '#e9e2d2'); ctx.fillStyle = '#3f7fb5'; ctx.fillRect(x + dx * u, y + (dy - 0.3) * u, 0.12 * u, 0.07 * u); }
    box(ctx, x + 0.5 * u, y, 0.34 * u, 0.46 * u, '#f2cf3a'); ctx.fillStyle = '#1c1408'; ctx.beginPath(); ctx.arc(x + 0.67 * u, y - 0.23 * u, 0.08 * u, 0, 6.3); ctx.fill();
  },
  coalplant(ctx, x, y, u) { LANDMARKS.chimney(ctx, x, y, u * 0.62); },
  works(ctx, x, y, u) { LANDMARKS.works(ctx, x, y, u * 1.05); },
  dam(ctx, x, y, u) {
    ell(ctx, x - 0.3 * u, y - 0.5 * u, 0.6 * u, 0.2 * u, '#4a9fc8', false);
    poly(ctx, [[x - 0.8 * u, y], [x - 0.6 * u, y - 0.7 * u], [x + 0.6 * u, y - 0.7 * u], [x + 0.8 * u, y]], '#b9bcc2');
    ctx.fillStyle = '#eaf4fa'; for (const dx of [-0.35, -0.05, 0.25]) ctx.fillRect(x + dx * u, y - 0.6 * u, 0.14 * u, 0.6 * u);
    ctx.strokeStyle = OUT; line(ctx, x - 0.6 * u, y - 0.7 * u, x + 0.6 * u, y - 0.7 * u);
  },
  solar(ctx, x, y, u) {
    for (const [dx, dy] of [[-0.6, 0], [-0.05, 0], [0.5, 0], [-0.32, -0.34], [0.24, -0.34]]) { const px = x + dx * u, py = y + dy * u; line(ctx, px, py, px, py - 0.14 * u); poly(ctx, [[px - 0.24 * u, py - 0.1 * u], [px + 0.14 * u, py - 0.1 * u], [px + 0.26 * u, py - 0.36 * u], [px - 0.12 * u, py - 0.36 * u]], '#2f5fa8'); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; line(ctx, px - 0.05 * u, py - 0.1 * u, px + 0.07 * u, py - 0.36 * u); ctx.strokeStyle = OUT; }
  },
  wind(ctx, x, y, u) {
    for (const [dx, s, a0] of [[-0.4, 1, 0.3], [0.38, 0.8, 1.2]]) {
      const tx = x + dx * u, top = y - 1.25 * s * u; poly(ctx, [[tx - 0.05 * u, y], [tx + 0.05 * u, y], [tx + 0.02 * u, top], [tx - 0.02 * u, top]], '#f4f4f0');
      for (let k = 0; k < 3; k++) { const a = a0 + k * 2.094; poly(ctx, [[tx, top], [tx + Math.cos(a - 0.12) * 0.3 * s * u, top + Math.sin(a - 0.12) * 0.3 * s * u], [tx + Math.cos(a) * 0.62 * s * u, top + Math.sin(a) * 0.62 * s * u]], '#ffffff'); }
      disc(ctx, tx, top, 0.045 * u, '#c9cdd3');
    }
  },
};

// which working to draw for each resource type
const RES_ART = { oil_gas: 'oilfield', uranium: 'wellfield', coal: 'coalpit', power_coal: 'coalplant', power_gas: 'works', power_oil: 'works', power_hydro: 'dam', power_solar: 'solar', power_wind: 'wind', plant: 'works' };
export const resourceArt = type => RES_ART[type.id] || 'pit';

export function paintSprite(ctx, kind, x, y, u, opt = {}) {
  ctx.lineWidth = u * 0.045; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (ANIMALS[kind]) {
    const o = ANIMALS[kind];
    if (opt.herd) { ground(ctx, x, y, u, 0.8); quad(ctx, x - 0.42 * u, y - 0.22 * u, u * 0.62, o); quad(ctx, x + 0.5 * u, y - 0.16 * u, u * 0.58, o); quad(ctx, x + 0.02 * u, y + 0.08 * u, u * 0.78, o); }
    else { ground(ctx, x, y, u, 0.55); quad(ctx, x, y, u * 1.15, o); }
    return;
  }
  const fn = SPRITES[kind]; if (!fn) return;
  if (!/lake|flamingo|pelican|seal|port|depression|eagle/.test(kind)) ground(ctx, x, y, u, 0.75);
  ctx.lineWidth = u * 0.045; ctx.strokeStyle = OUT;
  fn(ctx, x, y, u, opt);
}
