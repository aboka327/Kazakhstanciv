// Resource tokens on hexes and schematic landmark buildings beside cities.
const UI = '"Segoe UI", system-ui, sans-serif';
const lum = hex => { const v = parseInt(hex.slice(1), 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };

export function paintToken(ctx, x, y, r, type, count) {
  const g = type.glyph, bg = g === 'drop' ? '#ead9a6' : g === 'coal' ? '#d3d3d6' : type.color, ink = lum(bg) < 0.55 ? '#ffffff' : '#1c1408';
  ctx.fillStyle = 'rgba(10,8,4,0.35)'; ctx.beginPath(); ctx.arc(x + r * 0.08, y + r * 0.14, r * 1.06, 0, 6.3); ctx.fill();
  ctx.fillStyle = bg; ctx.strokeStyle = '#1c1408'; ctx.lineWidth = r * 0.13; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 3.4, 5.2); ctx.stroke();
  ctx.fillStyle = ink; ctx.lineJoin = 'round';
  if (g === 'drop') {
    ctx.fillStyle = '#17171c'; ctx.beginPath(); ctx.moveTo(x, y - r * 0.62);
    ctx.bezierCurveTo(x + r * 0.7, y + r * 0.1, x + r * 0.42, y + r * 0.62, x, y + r * 0.62);
    ctx.bezierCurveTo(x - r * 0.42, y + r * 0.62, x - r * 0.7, y + r * 0.1, x, y - r * 0.62); ctx.fill();
  } else if (g === 'coal') {
    ctx.fillStyle = '#1d1d21';
    for (const [dx, dy, s] of [[-0.3, 0.18, 0.34], [0.28, 0.2, 0.3], [0, -0.22, 0.36]]) {
      ctx.beginPath(); ctx.moveTo(x + (dx - s) * r, y + (dy + s * 0.6) * r); ctx.lineTo(x + (dx - s * 0.5) * r, y + (dy - s) * r);
      ctx.lineTo(x + (dx + s * 0.7) * r, y + (dy - s * 0.7) * r); ctx.lineTo(x + (dx + s) * r, y + (dy + s * 0.6) * r); ctx.closePath(); ctx.fill();
    }
  } else if (g === 'bolt') {
    ctx.beginPath(); ctx.moveTo(x + r * 0.18, y - r * 0.68); ctx.lineTo(x - r * 0.38, y + r * 0.1); ctx.lineTo(x - r * 0.02, y + r * 0.1); ctx.lineTo(x - r * 0.2, y + r * 0.7);
    ctx.lineTo(x + r * 0.4, y - r * 0.14); ctx.lineTo(x + r * 0.04, y - r * 0.14); ctx.closePath(); ctx.fill();
  } else if (g === 'factory') {
    ctx.beginPath(); ctx.moveTo(x - r * 0.58, y + r * 0.42); ctx.lineTo(x - r * 0.58, y - r * 0.5); ctx.lineTo(x - r * 0.34, y - r * 0.5); ctx.lineTo(x - r * 0.34, y - r * 0.02);
    ctx.lineTo(x - r * 0.02, y - r * 0.3); ctx.lineTo(x - r * 0.02, y - r * 0.02); ctx.lineTo(x + r * 0.3, y - r * 0.3); ctx.lineTo(x + r * 0.3, y - r * 0.02);
    ctx.lineTo(x + r * 0.6, y - r * 0.3); ctx.lineTo(x + r * 0.6, y + r * 0.42); ctx.closePath(); ctx.fill();
  } else {
    ctx.font = `700 ${r * (g.length > 1 ? 0.98 : 1.15)}px ${UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g, x, y + r * 0.06);
  }
  if (count > 1) {
    const bx = x + r * 0.78, by = y - r * 0.78, br = r * 0.44;
    ctx.fillStyle = '#17233a'; ctx.strokeStyle = '#e9c463'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `700 ${br * 1.3}px ${UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(count > 9 ? '9+' : String(count), bx, by + br * 0.08);
  }
}

// ---------- landmarks: base point (x, y) on the ground, unit u ----------
const OUT = 'rgba(40,28,18,0.75)';
function box(ctx, x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(x, y - h, w, h); ctx.strokeRect(x, y - h, w, h); }
function poly(ctx, pts, fill) { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
function disc(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); }
function line(ctx, ...p) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]); ctx.stroke(); }
function arch(ctx, x, y, w, h, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x - w, y - h * 0.6); ctx.quadraticCurveTo(x, y - h * 1.2, x + w, y - h * 0.6); ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill(); }
function onion(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.moveTo(x - r * 0.6, y); ctx.bezierCurveTo(x - r * 1.5, y - r * 1.1, x - r * 0.3, y - r * 1.5, x, y - r * 2.2);
  ctx.bezierCurveTo(x + r * 0.3, y - r * 1.5, x + r * 1.5, y - r * 1.1, x + r * 0.6, y); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
}
function smoke(ctx, x, y, u) {
  ctx.fillStyle = 'rgba(235,235,235,0.55)';
  for (const [dx, dy, r] of [[0.06, -0.12, 0.11], [0.2, -0.3, 0.15], [0.4, -0.46, 0.19]]) { ctx.beginPath(); ctx.arc(x + dx * u, y + dy * u, r * u, 0, 6.3); ctx.fill(); }
}

const LANDMARKS = {
  baiterek(ctx, x, y, u) { // white trunk opening into a crown that holds a golden sphere
    poly(ctx, [[x - 0.1 * u, y], [x + 0.1 * u, y], [x + 0.07 * u, y - 1.0 * u], [x + 0.32 * u, y - 1.5 * u], [x - 0.32 * u, y - 1.5 * u], [x - 0.07 * u, y - 1.0 * u]], '#f4f4f0');
    line(ctx, x - 0.2 * u, y - 1.25 * u, x + 0.2 * u, y - 1.25 * u);
    disc(ctx, x, y - 1.62 * u, 0.27 * u, '#e8b93a');
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(x - 0.09 * u, y - 1.7 * u, 0.08 * u, 0, 6.3); ctx.fill();
  },
  khanshatyr(ctx, x, y, u) { // leaning translucent tent
    poly(ctx, [[x - 0.62 * u, y], [x + 0.2 * u, y - 1.1 * u], [x + 0.1 * u, y]], '#d6ecea');
    poly(ctx, [[x + 0.1 * u, y], [x + 0.2 * u, y - 1.1 * u], [x + 0.62 * u, y]], '#9cc6c4');
    line(ctx, x + 0.2 * u, y - 1.1 * u, x + 0.27 * u, y - 1.42 * u);
  },
  cathedral(ctx, x, y, u) {
    box(ctx, x - 0.4 * u, y, 0.8 * u, 0.5 * u, '#ecd36a'); box(ctx, x - 0.13 * u, y, 0.26 * u, 0.95 * u, '#f3dc7e');
    onion(ctx, x - 0.28 * u, y - 0.5 * u, 0.1 * u, '#4f9a5c'); onion(ctx, x + 0.28 * u, y - 0.5 * u, 0.1 * u, '#c9553f'); onion(ctx, x, y - 0.95 * u, 0.14 * u, '#e8b93a');
    line(ctx, x, y - 1.26 * u, x, y - 1.48 * u); line(ctx, x - 0.06 * u, y - 1.4 * u, x + 0.06 * u, y - 1.4 * u);
  },
  tvtower(ctx, x, y, u) {
    poly(ctx, [[x - 0.13 * u, y], [x + 0.13 * u, y], [x + 0.03 * u, y - 1.7 * u], [x - 0.03 * u, y - 1.7 * u]], '#e3e3e0');
    box(ctx, x - 0.12 * u, y - 1.05 * u, 0.24 * u, 0.2 * u, '#b9c4cf');
    ctx.strokeStyle = '#c9412f'; line(ctx, x, y - 1.7 * u, x, y - 2.2 * u); ctx.strokeStyle = OUT;
  },
  yasawi(ctx, x, y, u) { // tall arched portal with a ribbed turquoise dome behind
    box(ctx, x - 0.1 * u, y, 0.7 * u, 0.6 * u, '#cdb087');
    disc(ctx, x + 0.3 * u, y - 0.72 * u, 0.28 * u, '#35b2ae'); box(ctx, x + 0.08 * u, y - 0.58 * u, 0.44 * u, 0.12 * u, '#bfe3df');
    box(ctx, x - 0.62 * u, y, 0.56 * u, 1.0 * u, '#dcc097'); arch(ctx, x - 0.34 * u, y, 0.16 * u, 0.75 * u, '#5a4630');
  },
  mausoleum(ctx, x, y, u) {
    disc(ctx, x, y - 0.6 * u, 0.24 * u, '#ddcba4'); box(ctx, x - 0.36 * u, y, 0.72 * u, 0.55 * u, '#c98d5f'); arch(ctx, x, y, 0.12 * u, 0.4 * u, '#5a3b26');
  },
  mosque(ctx, x, y, u, o) {
    const dome = o.dome || '#3f8fd0';
    for (const dx of [-0.5, 0.42]) { box(ctx, x + dx * u, y, 0.09 * u, 1.15 * u, '#f6f3ea'); poly(ctx, [[x + (dx - 0.03) * u, y - 1.15 * u], [x + (dx + 0.045) * u, y - 1.42 * u], [x + (dx + 0.12) * u, y - 1.15 * u]], dome); }
    disc(ctx, x, y - 0.48 * u, 0.3 * u, dome); box(ctx, x - 0.36 * u, y, 0.72 * u, 0.44 * u, '#f6f3ea'); line(ctx, x, y - 0.78 * u, x, y - 0.95 * u);
  },
  monument(ctx, x, y, u) { // two figures lifting a block, on a plinth
    box(ctx, x - 0.3 * u, y, 0.6 * u, 0.4 * u, '#a9a49b');
    poly(ctx, [[x - 0.24 * u, y - 0.4 * u], [x - 0.12 * u, y - 1.05 * u], [x, y - 0.4 * u]], '#6b4f36'); poly(ctx, [[x, y - 0.4 * u], [x + 0.12 * u, y - 1.05 * u], [x + 0.24 * u, y - 0.4 * u]], '#7c5c3f');
    poly(ctx, [[x - 0.16 * u, y - 1.05 * u], [x + 0.16 * u, y - 1.05 * u], [x + 0.1 * u, y - 1.28 * u], [x - 0.1 * u, y - 1.28 * u]], '#2a2a2e');
  },
  works(ctx, x, y, u) { // chimneys and a saw-tooth shed
    smoke(ctx, x - 0.24 * u, y - 1.05 * u, u);
    for (const [dx, h] of [[-0.3, 1.05], [-0.08, 0.82]]) { box(ctx, x + dx * u, y, 0.12 * u, h * u, '#e9e2d6'); ctx.fillStyle = '#c9412f'; ctx.fillRect(x + dx * u, y - h * u, 0.12 * u, 0.14 * u); }
    poly(ctx, [[x - 0.5 * u, y], [x - 0.5 * u, y - 0.36 * u], [x - 0.2 * u, y - 0.52 * u], [x - 0.2 * u, y - 0.36 * u], [x + 0.1 * u, y - 0.52 * u], [x + 0.1 * u, y - 0.36 * u], [x + 0.4 * u, y - 0.52 * u], [x + 0.55 * u, y - 0.36 * u], [x + 0.55 * u, y]], '#8b8f96');
  },
  chimney(ctx, x, y, u) { // one very tall stack beside a cooling tower
    smoke(ctx, x, y - 2.1 * u, u);
    poly(ctx, [[x - 0.1 * u, y], [x + 0.1 * u, y], [x + 0.05 * u, y - 2.1 * u], [x - 0.05 * u, y - 2.1 * u]], '#e9e2d6');
    ctx.fillStyle = '#c9412f'; ctx.fillRect(x - 0.06 * u, y - 2.1 * u, 0.12 * u, 0.16 * u); ctx.fillRect(x - 0.07 * u, y - 1.7 * u, 0.14 * u, 0.14 * u);
    box(ctx, x + 0.14 * u, y, 0.5 * u, 0.42 * u, '#8b8f96'); poly(ctx, [[x - 0.62 * u, y], [x - 0.52 * u, y - 0.5 * u], [x - 0.24 * u, y - 0.5 * u], [x - 0.14 * u, y]], '#c9cbd0');
  },
  rocket(ctx, x, y, u) {
    ctx.strokeStyle = '#7a3b2b'; line(ctx, x + 0.3 * u, y, x + 0.3 * u, y - 1.3 * u); line(ctx, x + 0.46 * u, y, x + 0.46 * u, y - 1.3 * u);
    for (let k = 0; k < 5; k++) line(ctx, x + 0.3 * u, y - k * 0.26 * u, x + 0.46 * u, y - (k + 1) * 0.26 * u);
    ctx.strokeStyle = OUT;
    for (const dx of [-0.2, 0.08]) poly(ctx, [[x + dx * u, y], [x + (dx + 0.12) * u, y], [x + (dx + 0.06) * u, y - 0.62 * u]], '#e0843c');
    box(ctx, x - 0.08 * u, y, 0.16 * u, 1.15 * u, '#f4f4f0'); poly(ctx, [[x - 0.08 * u, y - 1.15 * u], [x, y - 1.5 * u], [x + 0.08 * u, y - 1.15 * u]], '#d7dbe0');
  },
  lighthouse(ctx, x, y, u) { // a lighthouse on the roof of an apartment block
    box(ctx, x - 0.3 * u, y, 0.6 * u, 0.95 * u, '#cfd3d8'); ctx.fillStyle = '#5c6d80';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) ctx.fillRect(x + (-0.22 + c * 0.17) * u, y - (0.2 + r * 0.2) * u, 0.09 * u, 0.09 * u);
    box(ctx, x - 0.08 * u, y - 0.95 * u, 0.16 * u, 0.4 * u, '#f4f4f0'); ctx.fillStyle = '#c9412f'; ctx.fillRect(x - 0.08 * u, y - 1.2 * u, 0.16 * u, 0.1 * u);
    disc(ctx, x, y - 1.43 * u, 0.1 * u, '#ffe27a');
  },
  bridge(ctx, x, y, u) {
    const lw = ctx.lineWidth; ctx.lineWidth = lw * 1.6; line(ctx, x - 0.9 * u, y - 0.18 * u, x + 0.9 * u, y - 0.18 * u); ctx.lineWidth = lw * 0.7;
    for (const dx of [-0.4, 0.4]) for (const k of [0.2, 0.36, 0.5]) { line(ctx, x + dx * u, y - 0.85 * u, x + (dx - k) * u, y - 0.18 * u); line(ctx, x + dx * u, y - 0.85 * u, x + (dx + k) * u, y - 0.18 * u); }
    ctx.lineWidth = lw; for (const dx of [-0.4, 0.4]) box(ctx, x + (dx - 0.04) * u, y, 0.08 * u, 0.85 * u, '#e9e2d6');
  },
  citadel(ctx, x, y, u) {
    box(ctx, x - 0.55 * u, y, 1.1 * u, 0.36 * u, '#d9bd8c');
    for (let k = 0; k < 5; k++) box(ctx, x + (-0.5 + k * 0.23) * u, y - 0.36 * u, 0.1 * u, 0.09 * u, '#d9bd8c');
    for (const dx of [-0.66, 0.44]) { box(ctx, x + dx * u, y, 0.22 * u, 0.62 * u, '#e6cc9d'); poly(ctx, [[x + (dx - 0.03) * u, y - 0.62 * u], [x + (dx + 0.11) * u, y - 0.86 * u], [x + (dx + 0.25) * u, y - 0.62 * u]], '#a8623f'); }
  },
  pumpjack(ctx, x, y, u) {
    const lw = ctx.lineWidth; ctx.lineWidth = lw * 1.5; ctx.strokeStyle = '#2b2b30';
    line(ctx, x - 0.2 * u, y, x, y - 0.62 * u, x + 0.2 * u, y); line(ctx, x - 0.55 * u, y - 0.5 * u, x + 0.5 * u, y - 0.76 * u); line(ctx, x + 0.5 * u, y - 0.76 * u, x + 0.5 * u, y);
    ctx.strokeStyle = OUT; ctx.lineWidth = lw;
    disc(ctx, x - 0.5 * u, y - 0.42 * u, 0.15 * u, '#c9412f');
    poly(ctx, [[x + 0.4 * u, y - 0.86 * u], [x + 0.62 * u, y - 0.8 * u], [x + 0.56 * u, y - 0.56 * u], [x + 0.44 * u, y - 0.62 * u]], '#2b2b30');
  },
  headframe(ctx, x, y, u) { // pit-head winding tower
    box(ctx, x + 0.12 * u, y, 0.46 * u, 0.3 * u, '#a39a8e');
    const lw = ctx.lineWidth; ctx.lineWidth = lw * 1.4; ctx.strokeStyle = '#3a3026';
    line(ctx, x - 0.36 * u, y, x - 0.12 * u, y - 1.0 * u, x + 0.02 * u, y); line(ctx, x - 0.12 * u, y - 1.0 * u, x + 0.5 * u, y - 0.3 * u);
    for (const k of [0.3, 0.6]) line(ctx, x - (0.36 - 0.24 * k) * u, y - k * u, x + (0.02 - 0.14 * k) * u, y - k * u);
    ctx.strokeStyle = OUT; ctx.lineWidth = lw; disc(ctx, x - 0.12 * u, y - 1.02 * u, 0.13 * u, '#d9d2c5');
  },
  ship(ctx, x, y, u) { // rusting hull aground
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.16);
    poly(ctx, [[-0.7 * u, -0.34 * u], [0.72 * u, -0.34 * u], [0.5 * u, 0], [-0.52 * u, 0]], '#9a5a3c'); box(ctx, -0.3 * u, -0.34 * u, 0.42 * u, 0.26 * u, '#d9d2c5'); line(ctx, 0.3 * u, -0.34 * u, 0.3 * u, -0.86 * u);
    ctx.restore();
  },
};

export function paintLandmark(ctx, mark, x, y, u) {
  const fn = LANDMARKS[mark.kind]; if (!fn) return;
  ctx.fillStyle = 'rgba(20,16,10,0.28)'; ctx.beginPath(); ctx.ellipse(x, y + u * 0.06, u * 0.62, u * 0.14, 0, 0, 6.3); ctx.fill();
  ctx.lineWidth = u * 0.05; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  fn(ctx, x, y, u, mark);
}

export { box, poly, disc, line, arch, smoke, LANDMARKS, OUT };
