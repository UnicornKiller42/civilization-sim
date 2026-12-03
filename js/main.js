import { Sim, TICKS_PER_YEAR, TIERS } from './sim.js';
import { Renderer } from './render.js';
import { W, H } from './world.js';

const $ = (id) => document.getElementById(id);
const canvas = $('map');
const renderer = new Renderer(canvas);

const ICON = {
  found: '⛺', tier: '🏘️', tech: '💡', trade: '🤝', war: '⚔️', plague: '☠️',
  famine: '🌾', drought: '☀️', revolt: '✊', merge: '🏘️', collapse: '🔥',
};
const BIG = new Set(['war', 'plague', 'revolt', 'collapse', 'tech']);

let sim = null;
let playing = true;
let speed = 4;
let acc = 0;
let alpha = 1;
let lastYear = -1;
let logIdx = 0;
let lastUi = 0;

function seedFromHash() {
  const m = /seed=(\d+)/.exec(location.hash);
  return m ? Number(m[1]) >>> 0 : null;
}

function start(seed) {
  sim = new Sim(seed);
  renderer.setSim(sim);
  acc = 0; alpha = 1; lastYear = -1; logIdx = 0;
  $('chronicle').innerHTML = '';
  $('overlay').hidden = true;
  $('seed').textContent = `World #${seed}`;
  setPlaying(true);
  updateYearly();
  updateLive();
  pumpLog();
}

function newWorld() {
  const seed = 1 + Math.floor(Math.random() * 999999);
  history.replaceState(null, '', `#seed=${seed}`);
  start(seed);
}

function setPlaying(p) {
  playing = p;
  const b = $('play');
  b.textContent = p ? '⏸ Pause' : '▶ Play';
  b.setAttribute('aria-label', p ? 'Pause' : 'Play');
  $('badge').hidden = p || (sim && sim.ended);
}

function setSpeed(s) {
  speed = s;
  $('chronicle').classList.toggle('fast', s >= 16);
  for (const b of document.querySelectorAll('.speed button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s));
  }
}

function pumpLog() {
  const list = $('chronicle');
  let fresh = sim.log.slice(logIdx);
  logIdx = sim.log.length;
  if (fresh.length > 30) fresh = fresh.slice(-30);
  for (const e of fresh) {
    const li = document.createElement('li');
    if (BIG.has(e.kind)) li.className = 'big';
    const color = e.f >= 0 && sim.factions[e.f] ? sim.factions[e.f].color : '#58708a';
    li.style.setProperty('--c', color);
    li.innerHTML = `<span class="yr">Year ${e.year}</span><span class="tx"></span>`;
    li.lastChild.textContent = `${ICON[e.kind] || '•'} ${e.text}`;
    if (e.x !== undefined) li.addEventListener('click', () => renderer.ping(e.x, e.y));
    list.insertBefore(li, list.firstChild);
  }
  while (list.children.length > 120) list.removeChild(list.lastChild);
}

function updateLive() {
  const t = sim.totals();
  $('sYear').textContent = sim.year;
  $('sPop').textContent = t.pop.toLocaleString('en-US');
  $('sTowns').textContent = t.towns;
  $('sWars').textContent = t.wars;
  const alive = sim.factions.filter((f) => f.alive).sort((a, b) => b.pop - a.pop);
  const max = Math.max(1, ...alive.map((f) => f.pop));
  $('peoples').innerHTML = alive.map((f) =>
    `<li><i class="sw" style="background:${f.color}"></i><span>The ${f.name}</span><span class="n">${f.pop.toLocaleString('en-US')}</span>` +
    `<i class="bar" style="width:${Math.round((f.pop / max) * 100) * 0.9}%;background:${f.color}"></i></li>`).join('');
}

function drawChart() {
  const c = $('chart'), ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.clearRect(0, 0, w, h);
  const hist = sim.history;
  if (hist.length < 2) return;
  let max = 60;
  for (const row of hist) { let s = 0; for (const v of row) s += v; if (s > max) max = s; }
  max *= 1.08;
  const n = hist.length;
  const nf = sim.factions.length;
  const lower = new Float32Array(n);
  for (let f = 0; f < nf; f++) {
    const upper = new Float32Array(n);
    for (let i = 0; i < n; i++) upper[i] = lower[i] + (hist[i][f] || 0);
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.lineTo((i / (n - 1)) * w, h - (upper[i] / max) * (h - 6) - 2);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo((i / (n - 1)) * w, h - (lower[i] / max) * (h - 6) - 2);
    ctx.closePath();
    ctx.fillStyle = sim.factions[f].color;
    ctx.globalAlpha = 0.9;
    ctx.fill();
    lower.set(upper);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(232,238,245,.7)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('People over time', 8, 18);
}

function updateYearly() {
  renderer.updateTerritory();
  drawChart();
  lastYear = sim.year;
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (playing && !sim.ended) {
    acc += dt * speed * TICKS_PER_YEAR;
    let steps = Math.floor(acc);
    acc -= steps;
    const t0 = performance.now();
    while (steps > 0) {
      sim.step();
      steps--;
      if ((steps & 7) === 0 && performance.now() - t0 > 11) break;
    }
    alpha = acc;
    if (sim.year !== lastYear) { updateYearly(); }
    pumpLog();
    if (sim.ended) { updateLive(); $('overlay').hidden = false; setPlaying(false); }
  }
  if (t - lastUi > 250) { lastUi = t; updateLive(); }
  renderer.draw(alpha, t / 1000);
  requestAnimationFrame(frame);
}

// --- hover details ---
canvas.addEventListener('mousemove', (ev) => {
  const r = canvas.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width) * W, y = ((ev.clientY - r.top) / r.height) * H;
  const s = sim.nearestSettlement(x, y, () => true, 2.6);
  renderer.hover = s;
  const tip = $('tip');
  if (!s) { tip.hidden = true; return; }
  const f = sim.factions[s.faction];
  const tier = TIERS[s.tier].name;
  tip.innerHTML = `<i class="sw" style="background:${f.color}"></i><b></b> · ${tier} · ${s.pop} people · the ${f.name}`;
  tip.querySelector('b').textContent = s.name;
  tip.hidden = false;
  const wr = $('mapwrap').getBoundingClientRect();
  const left = Math.min(ev.clientX - wr.left + 14, wr.width - tip.offsetWidth - 6);
  tip.style.left = Math.max(6, left) + 'px';
  tip.style.top = Math.max(6, ev.clientY - wr.top - 38) + 'px';
});
canvas.addEventListener('mouseleave', () => { renderer.hover = null; $('tip').hidden = true; });

// --- controls ---
// Let Space always mean pause/play, even right after clicking a button.
for (const b of document.querySelectorAll('button')) {
  b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); });
}
$('play').addEventListener('click', () => setPlaying(!playing));
$('newWorld').addEventListener('click', newWorld);
$('overlayNew').addEventListener('click', newWorld);
for (const b of document.querySelectorAll('.speed button')) {
  b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
}
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
  if (e.code === 'Space') { e.preventDefault(); if (!sim.ended) setPlaying(!playing); }
  else if (e.key === 'n' || e.key === 'N') newWorld();
});
window.addEventListener('hashchange', () => {
  const s = seedFromHash();
  if (s !== null && (!sim || s !== sim.seed)) start(s);
});

let first = seedFromHash();
if (first === null) {
  first = 1 + Math.floor(Math.random() * 999999);
  history.replaceState(null, '', `#seed=${first}`);
}
start(first);
requestAnimationFrame(frame);
