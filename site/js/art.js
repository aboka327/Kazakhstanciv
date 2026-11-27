// Draws the terrain: hex fills, then the little pictures on top (peaks, hills, trees, fields, dunes, waves).
import { hexPath } from './hex.js';
import { rand, css } from './world.js';

const lighten = (c, t) => [c[0] + (255 - c[0]) * t, c[1] + (255 - c[1]) * t, c[2] + (255 - c[2]) * t];
const darken = (c, t) => [c[0] * (1 - t), c[1] * (1 - t), c[2] * (1 - t)];
const INK = 'rgba(46,34,22,0.55)';

function peak(ctx, x, y, h, w, light, dark, snow) {
  const ax = x + w * 0.08, ay = y - h, mid = x + w * 0.16;
  ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(x - w, y); ctx.lineTo(mid, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mid, y); ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill();
  if (snow) {
    const t = 0.42, lx = ax + (x - w - ax) * t, rx = ax + (x + w - ax) * t, by = ay + h * t, mx = ax + (mid - ax) * t;
    ctx.fillStyle = '#fbfdff'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lx, by); ctx.lineTo(lx + (mx - lx) * 0.5, by - h * 0.09); ctx.lineTo(mx, by + h * 0.05); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c6d3e0'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mx, by + h * 0.05); ctx.lineTo(mx + (rx - mx) * 0.5, by - h * 0.08); ctx.lineTo(rx, by); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(ax, ay); ctx.lineTo(x + w, y); ctx.stroke();
}
function hill(ctx, x, y, w, h, base) {
  ctx.fillStyle = css(darken(base, 0.16)); ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y - h * 2, x + w, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = css(lighten(base, 0.13)); ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.25, y - h * 1.9, x + w * 0.35, y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(46,34,22,0.32)'; ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y - h * 2, x + w, y); ctx.stroke();
}
function tree(ctx, x, y, s, round) {
  ctx.fillStyle = 'rgba(30,40,20,0.22)'; ctx.beginPath(); ctx.ellipse(x + s * 0.2, y, s * 0.5, s * 0.16, 0, 0, 6.3); ctx.fill();
  if (round) {
    ctx.fillStyle = '#3f7a3a'; ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 0.46, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#62a04d'; ctx.beginPath(); ctx.arc(x - s * 0.13, y - s * 0.72, s * 0.26, 0, 6.3); ctx.fill();
  } else {
    ctx.fillStyle = '#2f6136'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.25); ctx.lineTo(x - s * 0.42, y); ctx.lineTo(x + s * 0.42, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f4728'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.25); ctx.lineTo(x + s * 0.08, y); ctx.lineTo(x + s * 0.42, y); ctx.closePath(); ctx.fill();
  }
}
function field(ctx, x, y, w, h, ang, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.transform(1, 0, -0.35, 1, 0, 0);
  ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(90,70,20,0.28)'; ctx.beginPath();
  for (let k = 1; k < 4; k++) { ctx.moveTo(-w / 2, -h / 2 + h * k / 4); ctx.lineTo(w / 2, -h / 2 + h * k / 4); }
  ctx.rect(-w / 2, -h / 2, w, h); ctx.stroke(); ctx.restore();
}

// level 1: far view (large features only); level 2: close view (everything)
function decorate(ctx, w, i, level) {
  const { grid: { cx, cy, R }, pct, relief, elev_max } = w;
  const x = cx[i], y = cy[i], rnd = rand(i + 7919), base = w.natural[i];
  ctx.lineWidth = R * 0.045; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (w.water[i]) {
    if (level < 2) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.17)'; ctx.lineWidth = R * 0.05;
    for (let k = 0, m = 1 + (rnd() * 2 | 0); k < m; k++) {
      const wx = x + (rnd() - 0.5) * R, wy = y + (rnd() - 0.5) * R * 0.9, s = R * (0.16 + rnd() * 0.1);
      ctx.beginPath(); ctx.moveTo(wx - s, wy); ctx.quadraticCurveTo(wx - s / 2, wy - s * 0.5, wx, wy); ctx.quadraticCurveTo(wx + s / 2, wy + s * 0.5, wx + s, wy); ctx.stroke();
    }
    return;
  }
  const things = []; // [sortY, draw]
  const rel = relief[i], forest = pct.forest[i], crop = pct.crop[i], barren = pct.barren[i], snowy = elev_max[i] > 3000 || pct.snow[i] > 20;
  if (rel >= 2) {
    const big = rel === 3, m = big ? 3 : 2;
    const rock = big ? [186, 172, 152] : lighten(base, 0.16), rockDark = big ? [118, 104, 90] : darken(base, 0.3);
    for (let k = 0; k < m; k++) {
      const px = x + ((k - (m - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.2) * R, py = y + (0.42 - (k % 2) * 0.34 + (rnd() - 0.5) * 0.12) * R;
      const h = R * (big ? 0.82 + rnd() * 0.3 : 0.5 + rnd() * 0.2), hw = h * (big ? 0.6 : 0.78);
      things.push([py, () => peak(ctx, px, py, h, hw, css(rock), css(rockDark), snowy && (big || rnd() < 0.5))]);
    }
  } else if (rel === 1) {
    for (let k = 0, m = 2 + (rnd() * 2 | 0); k < m; k++) {
      const px = x + (rnd() - 0.5) * R * 1.1, py = y + (rnd() - 0.35) * R * 0.9;
      things.push([py, () => hill(ctx, px, py, R * (0.26 + rnd() * 0.12), R * (0.13 + rnd() * 0.06), base)]);
    }
  }
  if (forest >= 18) {
    const m = Math.max(1, Math.round(forest / 100 * (rel >= 2 ? 4 : 8) * (level < 2 ? 0.6 : 1)));
    for (let k = 0; k < m; k++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.74 * R, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.9 + R * 0.12, round = rnd() < 0.3, s = R * (0.2 + rnd() * 0.08);
      things.push([py, () => tree(ctx, px, py, s, round)]);
    }
  }
  if (crop >= 35 && rel < 2) {
    const fills = ['#dcc763', '#b9c468', '#cdae52', '#e3d683'];
    for (let k = 0, m = crop > 70 ? 3 : 2; k < m; k++) {
      const px = x + (rnd() - 0.5) * R * 0.95, py = y + (rnd() - 0.5) * R * 0.85, ang = (rnd() - 0.5) * 0.9, f = fills[rnd() * 4 | 0], fw = R * (0.42 + rnd() * 0.2), fh = R * (0.26 + rnd() * 0.1);
      things.push([py - R, () => field(ctx, px, py, fw, fh, ang, f)]);
    }
  }
  if (level >= 2 && rel < 2) {
    if (barren >= 50) {
      for (let k = 0, m = 2 + (rnd() * 2 | 0); k < m; k++) {
        const px = x + (rnd() - 0.5) * R * 1.1, py = y + (rnd() - 0.5) * R, s = R * (0.2 + rnd() * 0.14);
        things.push([py - R, () => {
          ctx.lineWidth = R * 0.05;
          ctx.strokeStyle = 'rgba(255,244,214,0.6)'; ctx.beginPath(); ctx.moveTo(px - s, py + s * 0.12); ctx.quadraticCurveTo(px, py - s * 0.62, px + s, py + s * 0.12); ctx.stroke();
          ctx.strokeStyle = 'rgba(150,112,62,0.5)'; ctx.beginPath(); ctx.moveTo(px - s, py + s * 0.3); ctx.quadraticCurveTo(px, py - s * 0.42, px + s, py + s * 0.3); ctx.stroke();
        }]);
      }
    } else if (pct.wetland[i] >= 30) {
      for (let k = 0; k < 3; k++) {
        const px = x + (rnd() - 0.5) * R, py = y + (rnd() - 0.5) * R * 0.9;
        things.push([py - R, () => {
          ctx.fillStyle = 'rgba(70,140,180,0.55)'; ctx.beginPath(); ctx.ellipse(px, py, R * 0.17, R * 0.07, 0, 0, 6.3); ctx.fill();
          ctx.strokeStyle = 'rgba(52,92,58,0.7)'; ctx.lineWidth = R * 0.04; ctx.beginPath();
          for (let q = -1; q <= 1; q++) { ctx.moveTo(px + q * R * 0.07, py); ctx.lineTo(px + q * R * 0.1, py - R * 0.2); }
          ctx.stroke();
        }]);
      }
    } else if (forest < 18 && crop < 35) {
      const shrub = pct.shrub[i] >= 30;
      for (let k = 0, m = 2 + (rnd() * 3 | 0); k < m; k++) {
        const px = x + (rnd() - 0.5) * R * 1.2, py = y + (rnd() - 0.5) * R * 1.05, s = R * 0.085;
        things.push([py - R, () => {
          if (shrub) { ctx.fillStyle = 'rgba(96,108,58,0.6)'; ctx.beginPath(); ctx.arc(px, py, s * 0.9, 0, 6.3); ctx.arc(px + s * 1.3, py + s * 0.3, s * 0.7, 0, 6.3); ctx.fill(); return; }
          ctx.strokeStyle = 'rgba(96,108,52,0.5)'; ctx.lineWidth = R * 0.035; ctx.beginPath();
          ctx.moveTo(px - s, py - s); ctx.lineTo(px, py); ctx.lineTo(px + s, py - s); ctx.moveTo(px, py); ctx.lineTo(px, py - s * 1.3); ctx.stroke();
        }]);
      }
    }
  }
  things.sort((a, b) => a[0] - b[0]);
  for (const t of things) { ctx.lineWidth = R * 0.045; t[1](); }
}

// Paints the hexes in the given column/row range, in world units.
export function paintTerrain(ctx, w, lens, c0, c1, r0, r1, level) {
  const { grid: { cols, rows, cx, cy, R }, fog } = w, colours = w.colours[lens];
  c0 = Math.max(0, c0); r0 = Math.max(0, r0); c1 = Math.min(cols - 1, c1); r1 = Math.min(rows - 1, r1);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * cols + c;
    ctx.fillStyle = colours[i]; ctx.beginPath(); hexPath(ctx, cx[i], cy[i], R + 0.35); ctx.fill();
  }
  if (level >= 2) { // faint hex grid
    ctx.strokeStyle = 'rgba(30,24,12,0.09)'; ctx.lineWidth = R * 0.03; ctx.beginPath();
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * cols + c; hexPath(ctx, cx[i], cy[i], R); }
    ctx.stroke();
  }
  if (lens === 'terrain' && level >= 1)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * cols + c; if (level >= 2 && w.clearUnder && w.clearUnder[i] && !w.water[i]) continue;
      if (fog[i] > 0.7 || (fog[i] && level < 2 && w.relief[i] < 2)) continue; // far view: abroad, only mountains are drawn
      ctx.globalAlpha = fog[i] ? (1 - fog[i]) * 0.55 : 1; decorate(ctx, w, i, level);
    }
  ctx.globalAlpha = 1;
}

// A small cluster of buildings; size class 0–3.
export function paintCity(ctx, x, y, s, size, capital) {
  ctx.fillStyle = 'rgba(20,16,10,0.3)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.1, s * (0.75 + size * 0.14), s * 0.24, 0, 0, 6.3); ctx.fill();
  const blocks = [[-0.42, 0.42, 0.34], [0.12, 0.5, 0.3], [-0.12, 0.72, 0.3], [0.44, 0.36, 0.26], [-0.7, 0.3, 0.24]].slice(0, 2 + size);
  ctx.lineWidth = s * 0.05; ctx.strokeStyle = 'rgba(40,28,18,0.7)';
  blocks.sort((a, b) => a[1] - b[1]);
  for (const [bx, bh, bw] of blocks) {
    const px = x + bx * s, h = bh * s * (1 + size * 0.16), wd = bw * s;
    ctx.fillStyle = '#efe5cc'; ctx.fillRect(px - wd / 2, y - h, wd, h);
    ctx.fillStyle = '#cfc2a2'; ctx.fillRect(px, y - h, wd / 2, h);
    ctx.strokeRect(px - wd / 2, y - h, wd, h);
    ctx.fillStyle = capital ? '#e2b53c' : '#b4553d'; ctx.beginPath(); ctx.moveTo(px - wd * 0.62, y - h); ctx.lineTo(px, y - h - wd * 0.55); ctx.lineTo(px + wd * 0.62, y - h); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
