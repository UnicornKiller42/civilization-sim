import { W, H, WATER } from './world.js';
import { TIERS } from './sim.js';

export const T = 10; // canvas pixels per tile
const U = T / 8;     // size unit so drawings scale with T

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }

function grain(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 255) / 255;
}

// Paint the land once: smooth coastlines, forests, mountains, snow and soft shading.
function paintTerrain(world) {
  const cw = W * T, ch = H * T;
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(cw, ch);
  const d = img.data;
  const { elev, moist, sea, mtn, forestThr } = world;

  const gx = new Float32Array(W * H), gy = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(W - 1, x + 1);
      const ym = Math.max(0, y - 1), yp = Math.min(H - 1, y + 1);
      gx[y * W + x] = (elev[y * W + xp] - elev[y * W + xm]) * 0.5;
      gy[y * W + x] = (elev[yp * W + x] - elev[ym * W + x]) * 0.5;
    }
  }

  for (let py = 0; py < ch; py++) {
    const fy = (py + 0.5) / T - 0.5;
    const y0 = Math.floor(fy), ty = fy - y0;
    const ya = clamp(y0, 0, H - 1) * W, yb = clamp(y0 + 1, 0, H - 1) * W;
    for (let px = 0; px < cw; px++) {
      const fx = (px + 0.5) / T - 0.5;
      const x0 = Math.floor(fx), tx = fx - x0;
      const xa = clamp(x0, 0, W - 1), xb = clamp(x0 + 1, 0, W - 1);
      const i00 = ya + xa, i10 = ya + xb, i01 = yb + xa, i11 = yb + xb;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const e = elev[i00] * w00 + elev[i10] * w10 + elev[i01] * w01 + elev[i11] * w11;
      const m = moist[i00] * w00 + moist[i10] * w10 + moist[i01] * w01 + moist[i11] * w11;
      const n = grain(px, py);
      let r, g, b;
      if (e < sea) {
        const depth = sea - e;
        const k = Math.pow(Math.min(1, depth / 0.22), 0.6);
        r = lerp(74, 14, k); g = lerp(178, 52, k); b = lerp(206, 104, k);
        const foam = 1 - ss(0, 0.016, depth);
        r += (228 - r) * foam * 0.6; g += (240 - g) * foam * 0.6; b += (244 - b) * foam * 0.6;
        const ripple = 1 + (n - 0.5) * 0.05;
        r *= ripple; g *= ripple; b *= ripple;
      } else {
        const g1 = gx[i00] * w00 + gx[i10] * w10 + gx[i01] * w01 + gx[i11] * w11;
        const g2 = gy[i00] * w00 + gy[i10] * w10 + gy[i01] * w01 + gy[i11] * w11;
        const lush = ss(0.25, 0.75, m);
        r = lerp(190, 120, lush); g = lerp(190, 170, lush); b = lerp(110, 86, lush);
        const wf = ss(forestThr - 0.04, forestThr + 0.04, m) * (1 - ss(mtn - 0.03, mtn, e));
        if (wf > 0) {
          const speck = grain(px >> 1, py >> 1);
          const fr = lerp(58, 38, speck), fg = lerp(116, 90, speck), fb = lerp(62, 46, speck);
          r = lerp(r, fr, wf); g = lerp(g, fg, wf); b = lerp(b, fb, wf);
        }
        const sand = 1 - ss(0, 0.022, e - sea);
        r = lerp(r, 226, sand); g = lerp(g, 210, sand); b = lerp(b, 154, sand);
        const wm = ss(mtn - 0.015, mtn + 0.03, e);
        if (wm > 0) {
          const rock = 0.9 + n * 0.2;
          r = lerp(r, 124 * rock, wm); g = lerp(g, 116 * rock, wm); b = lerp(b, 106 * rock, wm);
          const snow = ss(mtn + 0.075, mtn + 0.115, e);
          r = lerp(r, 244, snow); g = lerp(g, 246, snow); b = lerp(b, 251, snow);
        }
        const shade = clamp(1 + (g1 + g2) * (14 + 40 * wm), 0.62, 1.38);
        const tex = 1 + (n - 0.5) * 0.06;
        r *= shade * tex; g *= shade * tex; b *= shade * tex;
      }
      const o = (py * cw + px) * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = W * T; canvas.height = H * T;
    this.terr = document.createElement('canvas');
    this.terr.width = W; this.terr.height = H;
    this.effects = [];
    this.hover = null;
    this.focus = null;
  }

  setSim(sim) {
    this.sim = sim;
    this.terrain = paintTerrain(sim.world);
    this.fidx = new Int16Array(sim.cap);
    this.xs = new Float32Array(sim.cap);
    this.ys = new Float32Array(sim.cap);
    this.effects = [];
    this.focus = null;
    this.updateTerritory();
  }

  ping(x, y) { this.effects.push({ k: 'ping', x, y, t0: performance.now() / 1000, life: 2.4 }); }

  updateTerritory() {
    const sim = this.sim, ctx = this.terr.getContext('2d');
    const img = ctx.createImageData(W, H), d = img.data;
    const cols = sim.factions.map((f) => hex(f.color));
    const type = sim.world.type, own = sim.owner;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = y * W + x, o = own[t];
        if (o < 0) continue;
        const c = cols[sim.settlements[o].faction];
        let border = false;
        if (x > 0 && type[t - 1] !== WATER && own[t - 1] !== o) border = true;
        else if (x < W - 1 && type[t + 1] !== WATER && own[t + 1] !== o) border = true;
        else if (y > 0 && type[t - W] !== WATER && own[t - W] !== o) border = true;
        else if (y < H - 1 && type[t + W] !== WATER && own[t + W] !== o) border = true;
        const p = t * 4;
        d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = border ? 190 : 70;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  draw(alpha, now) {
    const sim = this.sim, ctx = this.ctx, cw = W * T, ch = H * T;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.terrain, 0, 0);

    // seasons: a gentle tint
    const f = sim.yearFrac;
    const winter = Math.pow(Math.max(0, Math.cos(f * Math.PI * 2)), 2) * 0.17;
    const autumn = Math.pow(Math.max(0, Math.cos((f - 0.72) * Math.PI * 2)), 2) * 0.08;
    if (winter > 0.002) { ctx.fillStyle = `rgba(214,230,255,${winter})`; ctx.fillRect(0, 0, cw, ch); }
    if (autumn > 0.002) { ctx.fillStyle = `rgba(255,150,60,${autumn})`; ctx.fillRect(0, 0, cw, ch); }

    for (const dr of sim.droughts) {
      const g = ctx.createRadialGradient(dr.x * T, dr.y * T, 0, dr.x * T, dr.y * T, dr.r * T);
      g.addColorStop(0, 'rgba(176,112,40,0.30)');
      g.addColorStop(1, 'rgba(176,112,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }

    ctx.drawImage(this.terr, 0, 0, cw, ch);
    this.drawRoutes(now);
    for (const s of sim.settlements) if (s.alive) this.drawSettlement(s);
    this.drawPeople(alpha);
    this.drawEffects(now);
    this.drawFocus(alpha, now);
    this.drawLabels();
  }

  drawRoutes(now) {
    const sim = this.sim, ctx = this.ctx;
    if (!sim.routes.length) return;
    ctx.save();
    ctx.lineWidth = 1.6 * U;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,236,190,0.55)';
    ctx.setLineDash([4 * U, 5 * U]);
    ctx.lineDashOffset = -((now * 14) % (9 * U));
    ctx.beginPath();
    for (const r of sim.routes) {
      const t = r.path.t;
      for (let k = 0; k < t.length; k += 2) {
        const x = ((t[k] % W) + 0.5) * T, y = (((t[k] / W) | 0) + 0.5) * T;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const l = t[t.length - 1];
      ctx.lineTo(((l % W) + 0.5) * T, (((l / W) | 0) + 0.5) * T);
    }
    ctx.stroke();
    ctx.restore();
  }

  layout(s) {
    let a = (s.id * 2654435761) >>> 0;
    const rnd = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
    const pts = [];
    for (let k = 0; k < 16; k++) {
      const ang = k * 2.399 + rnd() * 0.6;
      const rad = 0.3 * T * Math.sqrt(k + 0.6);
      pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad * 0.8]);
    }
    s.hs = pts;
  }

  drawSettlement(s) {
    const ctx = this.ctx, sim = this.sim;
    if (!s.hs) this.layout(s);
    const color = sim.factions[s.faction].color;
    const x = s.x * T, y = s.y * T;
    if (s.tier === 0) {
      const nt = 1 + (s.pop > 5 ? 1 : 0) + (s.pop > 10 ? 1 : 0);
      for (let k = 0; k < nt; k++) {
        const [dx, dy] = s.hs[k];
        const cx = x + dx * 0.7, cy = y + dy * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3.6 * U); ctx.lineTo(cx + 3.4 * U, cy + 2.4 * U); ctx.lineTo(cx - 3.4 * U, cy + 2.4 * U);
        ctx.closePath();
        ctx.fillStyle = color; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(30,20,12,0.9)'; ctx.stroke();
      }
      return;
    }
    const nh = Math.min(16, 3 + Math.floor(s.pop / 7));
    const sz = s.tier >= 3 ? 1.25 : 1;
    for (let k = 0; k < nh; k++) {
      const [dx, dy] = s.hs[k];
      const hx = Math.round(x + dx), hy = Math.round(y + dy);
      const w = 4.6 * U * sz, h = 3.4 * U * sz;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(hx - w / 2 + 1, hy - h / 2 + 1.5, w, h);
      ctx.fillStyle = '#efe4cb';
      ctx.fillRect(hx - w / 2, hy - h / 2, w, h);
      ctx.fillStyle = color;
      ctx.fillRect(hx - w / 2 - 0.5, hy - h / 2 - 1.2 * U, w + 1, h * 0.55);
    }
    if (s.tier >= 2) {
      ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 1.4 * U;
      ctx.beginPath(); ctx.moveTo(x, y + 1 * U); ctx.lineTo(x, y - 10 * U); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x, y - 10 * U); ctx.lineTo(x + 6 * U, y - 8 * U); ctx.lineTo(x, y - 6 * U); ctx.fill();
    }
    if (s.tier >= 3) {
      ctx.fillStyle = '#d8ccb2';
      ctx.fillRect(x - 2.2 * U, y - 4.5 * U, 4.4 * U, 5.5 * U);
      ctx.fillStyle = color;
      ctx.fillRect(x - 2.8 * U, y - 5.7 * U, 5.6 * U, 1.8 * U);
    }
  }

  drawPeople(alpha) {
    const sim = this.sim, ctx = this.ctx, n = sim.n;
    const { px, py, ox, oy, home, role } = sim;
    const xs = this.xs, ys = this.ys, fidx = this.fidx, S = sim.settlements;
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      xs[i] = (ox[i] + (px[i] - ox[i]) * alpha) * T;
      ys[i] = (oy[i] + (py[i] - oy[i]) * alpha) * T;
      fidx[i] = S[home[i]].faction;
      counts[role[i]]++;
    }
    const nf = sim.factions.length;
    // outline pass for ordinary folk
    const dark = 'rgba(8,10,16,0.7)';
    const passes = [
      { roles: [0, 4], out: 4.8 * U, outColor: dark, size: 3.2 * U },
      { roles: [1], out: 6 * U, outColor: '#ffd24a', size: 3.6 * U },
      { roles: [3], out: 6 * U, outColor: '#ffffff', size: 3.6 * U },
      { roles: [2], out: 7.6 * U, outColor: '#1a0000', size: 5.2 * U },
    ];
    for (const p of passes) {
      let any = 0;
      for (const r of p.roles) any += counts[r];
      if (!any) continue;
      ctx.fillStyle = p.outColor;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (p.roles.indexOf(role[i]) < 0) continue;
        ctx.rect(xs[i] - p.out / 2, ys[i] - p.out / 2, p.out, p.out);
      }
      ctx.fill();
      for (let fi = 0; fi < nf; fi++) {
        ctx.fillStyle = sim.factions[fi].color;
        ctx.beginPath();
        let has = false;
        for (let i = 0; i < n; i++) {
          if (fidx[i] !== fi || p.roles.indexOf(role[i]) < 0) continue;
          ctx.rect(xs[i] - p.size / 2, ys[i] - p.size / 2, p.size, p.size);
          has = true;
        }
        if (has) ctx.fill();
      }
    }
  }

  drawEffects(now) {
    const sim = this.sim, ctx = this.ctx;
    for (const e of sim.fx) {
      if (this.effects.length < 220) this.effects.push({ ...e, t0: now, life: { fight: 0.5, fire: 4, found: 1.3, plague: 1.6, capture: 1.5 }[e.k] || 1 });
    }
    sim.fx.length = 0;
    const keep = [];
    for (const e of this.effects) {
      const u = (now - e.t0) / e.life;
      if (u >= 1) continue;
      keep.push(e);
      const x = e.x * T, y = e.y * T, a = 1 - u;
      ctx.save();
      if (e.k === 'fight') {
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.6 * U;
        const s = (2 + 3 * u) * U;
        ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke();
        ctx.strokeStyle = `rgba(255,80,50,${a * 0.9})`;
        ctx.beginPath(); ctx.arc(x, y, (3 + 7 * u) * U, 0, 6.283); ctx.stroke();
      } else if (e.k === 'fire') {
        for (let k = 0; k < 4; k++) {
          const wob = Math.sin(now * 9 + k * 2.1) * 2.2 * U;
          const rise = u * 14 * U * (0.5 + k * 0.3);
          ctx.fillStyle = k < 3 ? `rgba(255,${110 + k * 40},30,${a * 0.85})` : `rgba(70,70,76,${a * 0.5})`;
          ctx.beginPath(); ctx.arc(x + wob + (k - 1.5) * 2.4 * U, y - rise - k * 1.5 * U, (4.5 - k) * U * (1 - u * 0.5), 0, 6.283); ctx.fill();
        }
      } else if (e.k === 'found') {
        ctx.strokeStyle = `rgba(190,255,150,${a})`; ctx.lineWidth = 2 * U;
        ctx.beginPath(); ctx.arc(x, y, (3 + 14 * u) * U, 0, 6.283); ctx.stroke();
      } else if (e.k === 'plague') {
        ctx.fillStyle = `rgba(170,100,230,${a * 0.28})`; ctx.strokeStyle = `rgba(200,140,255,${a})`; ctx.lineWidth = 1.6 * U;
        ctx.beginPath(); ctx.arc(x, y, (4 + 18 * u) * U, 0, 6.283); ctx.fill(); ctx.stroke();
      } else if (e.k === 'capture') {
        const c = sim.factions[e.f] ? sim.factions[e.f].color : '#fff';
        ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = 3 * U;
        ctx.beginPath(); ctx.arc(x, y, (4 + 16 * u) * U, 0, 6.283); ctx.stroke();
      } else if (e.k === 'ping') {
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 2.4 * U;
        for (let k = 0; k < 2; k++) {
          const uu = (u * 2 + k * 0.5) % 1;
          ctx.globalAlpha = a * (1 - uu);
          ctx.beginPath(); ctx.arc(x, y, (4 + 20 * uu) * U, 0, 6.283); ctx.stroke();
        }
      }
      ctx.restore();
    }
    this.effects = keep;
  }

  drawFocus(alpha, now) {
    const fo = this.focus, sim = this.sim, ctx = this.ctx;
    if (!fo || !sim) return;
    let x, y, color, gone = false, rad = 10;
    if (fo.k === 's') {
      const s = sim.settlements[fo.id];
      if (!s) return;
      x = s.x * T; y = s.y * T;
      color = sim.factions[s.faction] ? sim.factions[s.faction].color : '#fff';
      gone = !s.alive;
      rad = 11 + s.tier * 3;
    } else {
      const i = sim.personByUid(fo.uid);
      if (i < 0) {
        if (fo.x == null) return;
        x = fo.x; y = fo.y; color = fo.color || '#fff'; gone = true;
      } else {
        x = this.xs[i]; y = this.ys[i];
        color = sim.factions[this.fidx[i]].color;
        fo.x = x; fo.y = y; fo.color = color;
      }
      rad = 8;
    }
    const pulse = 0.55 + 0.45 * Math.sin(now * 4.2);
    ctx.save();
    ctx.strokeStyle = gone ? 'rgba(255,255,255,0.55)' : color;
    ctx.globalAlpha = gone ? 0.5 : 0.95;
    ctx.lineWidth = 2.2 * U;
    ctx.beginPath();
    ctx.arc(x, y, (rad + 3.5 * pulse) * U, 0, 6.283);
    ctx.stroke();
    ctx.globalAlpha = gone ? 0.25 : 0.35;
    ctx.lineWidth = 1.2 * U;
    ctx.beginPath();
    ctx.arc(x, y, (rad + 7 + 2 * pulse) * U, 0, 6.283);
    ctx.stroke();
    ctx.restore();
  }

  drawLabels() {
    const sim = this.sim, ctx = this.ctx;
    ctx.save();
    ctx.font = `600 ${Math.round(12 * U)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2 * U;
    for (const s of sim.settlements) {
      if (!s.alive) continue;
      const show = s.tier >= 2 || s === this.hover || (this.focus && this.focus.k === 's' && this.focus.id === s.id);
      if (!show) continue;
      const y = s.y * T - (s.tier >= 2 ? 12 : 8) * U - (s.tier >= 3 ? 2 * U : 0);
      ctx.strokeStyle = 'rgba(8,12,18,0.85)';
      ctx.strokeText(s.name, s.x * T, y);
      ctx.fillStyle = s.tier >= 3 ? '#ffe9a8' : '#ffffff';
      ctx.fillText(s.name, s.x * T, y);
    }
    ctx.restore();
  }
}

