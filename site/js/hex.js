// Pointy-top hex grid, odd rows shifted right by half a hex.
export const CORN = Array.from({ length: 6 }, (_, k) => { const a = (60 * k - 30) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; });

export function makeGrid({ cols, rows, radius: R }) {
  const W = Math.sqrt(3) * R, n = cols * rows;
  const cx = new Float32Array(n), cy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = i % cols, r = (i / cols) | 0; cx[i] = (c + 0.5 * (r & 1)) * W + W / 2; cy[i] = r * 1.5 * R + R; }
  // neighbour k shares the edge between corners k and k+1: E, SE, SW, W, NW, NE
  const nb = new Int32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = (i / cols) | 0, o = r & 1;
    const d = [[1, 0], [o, 1], [o - 1, 1], [-1, 0], [o - 1, -1], [o, -1]];
    for (let k = 0; k < 6; k++) { const cc = c + d[k][0], rr = r + d[k][1]; nb[i * 6 + k] = cc >= 0 && cc < cols && rr >= 0 && rr < rows ? rr * cols + cc : -1; }
  }
  function cellAt(x, y) {
    const r0 = Math.round((y - R) / (1.5 * R));
    let best = -1, bd = Infinity;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= rows) continue;
      const c0 = Math.round((x - W / 2) / W - 0.5 * (r & 1));
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 0 || c >= cols) continue;
        const i = r * cols + c, d = (cx[i] - x) ** 2 + (cy[i] - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    return bd <= R * R ? best : -1;
  }
  return { cols, rows, R, W, n, cx, cy, nb, cellAt };
}

export function hexPath(ctx, x, y, r) {
  ctx.moveTo(x + CORN[0][0] * r, y + CORN[0][1] * r);
  for (let k = 1; k < 6; k++) ctx.lineTo(x + CORN[k][0] * r, y + CORN[k][1] * r);
  ctx.closePath();
}
