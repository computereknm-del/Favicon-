'use strict';
/* ===== METRO RUSH – Neon Runner (Canvas 2D pseudo-3D, no libraries) ===== */
const $ = s => document.querySelector(s), rr = (a, b) => a + Math.random() * (b - a), ri = n => Math.floor(Math.random() * n);
const cv = $('#c'), X = cv.getContext('2d');
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
let W, H, U, HOR, best = +ls.get('mr_best') || 0, muted = ls.get('mr_mute') === '1', ac, g, state = 'menu', last = 0, shake = 0, flash = 0, T = 0, parts = [];
const CAM = 5, FAR = 70;

/* ---------- Sound ---------- */
function beep(f, d = .1, type = 'sine', f2) {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.value = f; if (f2) o.frequency.linearRampToValueAtTime(f2, ac.currentTime + d);
    v.gain.value = .07; v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d);
    o.connect(v); v.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
  } catch (e) {}
}
function sndUI() { document.querySelectorAll('.snd').forEach(b => b.textContent = b.classList.contains('round') ? (muted ? '🔇' : '🔊') : (muted ? '🔇 SOUND OFF' : '🔊 SOUND ON')); }
document.querySelectorAll('.snd').forEach(b => b.onclick = () => { muted = !muted; ls.set('mr_mute', muted ? '1' : '0'); sndUI(); beep(600); });
sndUI();

/* ---------- Projection helpers ---------- */
function size() {
  const r = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = W * r; cv.height = H * r; X.setTransform(r, 0, 0, r, 0, 0);
  U = Math.min(W * .2, H * .2); HOR = H * .36;
}
addEventListener('resize', size); size();
// world (x lanes, h height, d distance ahead) -> screen [x, y, scale]
const P = (x, h, d) => { const s = CAM / (Math.max(d, -CAM + .6) + CAM); return [W / 2 + x * U * s, HOR + (H * .88 - HOR) * s - h * U * s, s]; };
const Q = (pts, fill) => { X.beginPath(); pts.forEach((p, i) => i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1])); X.closePath(); X.fillStyle = fill; X.fill(); };
const line = (a, b, c, w) => { X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b[0], b[1]); X.strokeStyle = c; X.lineWidth = Math.max(.7, w); X.stroke(); };

/* ---------- Definitions ---------- */
const OB = {
  train:   { w: .46, y0: 0,  y1: 2.1, len: 5,  c: '#2f6bff', t: '#8fb0ff', extra: 6 },
  rail:    { w: .46, y0: 0,  y1: .75, len: .4, c: '#ffd400', t: '#fff176' },
  box:     { w: .4,  y0: 0,  y1: .8,  len: .8, c: '#a0622d', t: '#d69a58' },
  traffic: { w: .44, y0: 0,  y1: .95, len: .8, c: '#e6e6f2', t: '#ffffff' },
  cone:    { w: .46, y0: 0,  y1: .85, len: .3, c: '#ff7a1a', t: '#ffb070' },
  tunnel:  { w: .46, y0: 1,  y1: 2.3, len: .6, c: '#7b2cff', t: '#c19bff' }
};
const PU = { mag: { e: '🧲', t: 8 }, jet: { e: '🚀', t: 5 }, sj: { e: '👟', t: 10 }, shield: { e: '🛡️', t: 0 }, boost: { e: '⚡', t: 5 } };
const PUK = Object.keys(PU), OBK = Object.keys(OB);

/* ---------- Scenery data ---------- */
const mk = (n, a, b, c, d) => Array.from({ length: n }, () => ({ w: rr(a, b), h: rr(c, d), hue: [300, 190, 330, 260][ri(4)], sign: Math.random() < .35, sd: ri(1000) }));
const LAY = [{ b: mk(28, .05, .1, .1, .3), sp: .6, col: '#1d1042', win: '255,170,220' }, { b: mk(22, .07, .13, .06, .2), sp: 1.4, col: '#130829', win: '255,230,120' }];

/* ---------- Game state ---------- */
function newGame(idle) {
  return { dist: 0, spd: 15, t: 0, coins: 0, ents: [], sp: 8, dead: 0, idle, inv: 0, lastScore: -1,
    p: { lane: 0, x: 0, y: 0, vy: 0, slide: 0, rot: 0, run: 0 }, pu: { mag: 0, jet: 0, sj: 0, shield: 0, boost: 0 } };
}
g = newGame(true);

function spawn() {
  const free = ri(3), e = g.ents;
  for (let l = 0; l < 3; l++) {
    if (l === free) continue;
    if (Math.random() < .72) e.push({ k: 'ob', t: OBK[ri(OBK.length)], x: l - 1, d: FAR });
  }
  if (Math.random() < .06) e.push({ k: 'pu', t: PUK[ri(PUK.length)], x: free - 1, d: FAR + 3, y: .7 });
  else if (Math.random() < .8) for (let i = 0; i < 5; i++) e.push({ k: 'coin', x: free - 1, d: FAR + i * 1.3, y: .6 });
}

function act(a) {
  if (state !== 'play' || g.dead) return;
  const p = g.p;
  if (a === 'L' && p.lane > -1) { p.lane--; beep(500, .06); }
  else if (a === 'R' && p.lane < 1) { p.lane++; beep(500, .06); }
  else if (a === 'U' && p.y <= .02 && g.pu.jet <= 0) { p.vy = g.pu.sj > 0 ? 15 : 9.5; p.slide = 0; beep(500, .15, 'square', 900); }
  else if (a === 'D') { p.slide = .7; if (p.y > .02) p.vy = -22; beep(300, .12, 'triangle', 150); }
}

function burst(x, y, col, n) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rr(-200, 200), vy: rr(-260, 60), l: rr(.4, .9), c: col }); }

function update(dt) {
  const p = g.p, pu = g.pu;
  p.run += dt * (8 + g.spd * .35);
  if (g.idle) { g.dist += 12 * dt; return; }
  if (g.dead) { g.dead += dt; p.rot += dt * 9; if (g.dead > 1) gameOver(); return; }
  g.t += dt; g.spd = Math.min(15 + g.t * .3, 38);
  const mv = g.spd * (pu.boost > 0 ? 1.55 : 1) * dt; g.dist += mv; g.sp -= mv;
  if (g.sp <= 0) { spawn(); g.sp += Math.max(8, 16 - g.spd * .22) * rr(.9, 1.35); }
  p.x += (p.lane - p.x) * Math.min(1, dt * 14);
  if (pu.jet > 0) { p.y += (2.9 - p.y) * Math.min(1, dt * 5); p.vy = 0; }
  else { p.vy -= 28 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
  if (p.slide > 0) p.slide -= dt;
  for (const k in pu) if (k !== 'shield' && pu[k] > 0) { pu[k] -= dt; if (k === 'jet' && pu[k] <= 0) g.inv = 1.2; }
  if (g.inv > 0) g.inv -= dt;
  const ph = p.slide > 0 ? .5 : 1.2, py0 = p.y, py1 = p.y + ph;
  for (const e of g.ents) {
    e.d -= mv / (pu.boost > 0 ? 1 : 1) + (e.k === 'ob' ? (OB[e.t].extra || 0) * dt : 0);
    if (e.dead) continue;
    if (e.k === 'ob') {
      const o = OB[e.t];
      if (Math.abs(e.x - p.x) < o.w + .25 && e.d < .3 && e.d + o.len > -.3 && py0 < o.y1 && py1 > o.y0) {
        if (pu.jet > 0 || g.inv > 0) continue;
        if (pu.shield) { pu.shield = 0; e.dead = 1; g.inv = 1; flash = .6; shake = .3; beep(200, .3, 'sawtooth', 600); burst(W / 2, H * .7, '#00e5ff', 25); }
        else { g.dead = .01; flash = 1; shake = .6; beep(180, .6, 'sawtooth', 50); burst(W / 2, H * .7, '#ff2e93', 40); }
      }
    } else {
      if (pu.mag > 0 && e.k === 'coin' && e.d < 10 && e.d > -1) { e.x += (p.x - e.x) * dt * 9; e.y += (p.y + .6 - e.y) * dt * 9; }
      if (Math.abs(e.x - p.x) < .6 && Math.abs(e.d) < 1 && Math.abs(e.y - (p.y + .6)) < 1.1) {
        e.dead = 1;
        if (e.k === 'coin') { g.coins++; beep(900 + (g.coins % 5) * 80, .08, 'square'); const q = P(e.x, e.y, 0); burst(q[0], q[1], '#ffd400', 6); }
        else { if (e.t === 'shield') pu.shield = 1; else pu[e.t] = PU[e.t].t; beep(500, .35, 'triangle', 1200); flash = .25; }
      }
    }
  }
  g.ents = g.ents.filter(e => !e.dead && e.d + (e.k === 'ob' ? OB[e.t].len : 0) > -4);
  const sc = Math.floor(g.dist);
  if (sc !== g.lastScore) { g.lastScore = sc; $('#sc').textContent = sc; $('#co').textContent = g.coins; }
  $('#pw').innerHTML = PUK.filter(k => k === 'shield' ? pu.shield : pu[k] > 0).map(k => `<span class="badge">${PU[k].e} ${k === 'shield' ? 'ON' : Math.ceil(pu[k]) + 's'}</span>`).join('');
}

/* ---------- Drawing ---------- */
function sky() {
  const gr = X.createLinearGradient(0, 0, 0, HOR); [[0, '#12063a'], [.45, '#6a1b9a'], [.8, '#ff4d8d'], [1, '#ffb347']].forEach(s => gr.addColorStop(s[0], s[1]));
  X.fillStyle = gr; X.fillRect(0, 0, W, HOR + 2);
  X.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 40; i++) X.fillRect((i * 97.3) % W, (i * 53.7) % (HOR * .5), 1.5, 1.5);
  const sr = Math.min(W, H) * .17, sg = X.createLinearGradient(0, HOR - sr * 2, 0, HOR);
  sg.addColorStop(0, '#fff176'); sg.addColorStop(1, '#ff2e93');
  X.fillStyle = sg; X.beginPath(); X.arc(W * .5, HOR - sr * .7, sr, 0, 7); X.fill();
  X.fillStyle = 'rgba(80,10,100,.55)'; for (let i = 0; i < 6; i++) X.fillRect(W * .5 - sr, HOR - sr * 1.7 + sr * (.9 + i * .15) , sr * 2, 2 + i * 1.6);
}
function city() {
  LAY.forEach((L, li) => {
    const tw = L.b.reduce((a, b) => a + b.w * W + 6, 0), off = (g.dist * L.sp * 3) % tw; let x = -off, i = 0;
    while (x < W) {
      const b = L.b[i % L.b.length], bw = b.w * W, bh = b.h * H, top = HOR + 3 - bh;
      X.fillStyle = L.col; X.fillRect(x, top, bw, bh);
      const cw = 9, ch = 12;
      for (let c = 0; c < Math.floor(bw / cw) - 1; c++) for (let r = 0; r < Math.floor(bh / ch) - 1; r++) {
        const h = (b.sd + c * 31 + r * 17 + i * 7) % 5;
        if (h < 2 && !(h === 0 && Math.sin(T * 3 + b.sd + r) > .93)) { X.fillStyle = `rgba(${L.win},${h ? .75 : .45})`; X.fillRect(x + 5 + c * cw, top + 6 + r * ch, 4, 6); }
      }
      if (b.sign) { X.fillStyle = `hsl(${b.hue},100%,62%)`; X.shadowColor = X.fillStyle; X.shadowBlur = 14; X.fillRect(x + bw * .15, top + bh * .25, bw * .7, 6 + li * 2); X.shadowBlur = 0; }
      x += bw + 6; i++;
    }
  });
}
function track() {
  const gr = X.createLinearGradient(0, HOR, 0, H); gr.addColorStop(0, '#2a1050'); gr.addColorStop(1, '#0c0620');
  X.fillStyle = gr; X.fillRect(0, HOR, W, H - HOR);
  Q([P(-1.6, 0, FAR), P(1.6, 0, FAR), P(1.6, 0, -3), P(-1.6, 0, -3)], '#1a1535');
  for (let d = -(g.dist % 2.5); d < FAR; d += 2.5) { const a = P(-1.6, 0, d), b = P(1.6, 0, d); line(a, b, '#3b2f66', .09 * U * a[2] * 2.5); }
  for (let l = -1; l <= 1; l++) for (const o of [-.22, .22]) line(P(l + o, 0, FAR), P(l + o, 0, -3), '#8fd7ff', 2.2);
  line(P(-1.6, 0, FAR), P(-1.6, 0, -3), '#ff2e93', 3); line(P(1.6, 0, FAR), P(1.6, 0, -3), '#00e5ff', 3);
  for (let d = -(g.dist % 30); d < FAR; d += 30) {
    if (d < -2) continue;
    const a = P(-1.9, 0, d), b = P(-1.9, 3.2, d), c = P(1.9, 3.2, d), e = P(1.9, 0, d), w = 5 * a[2];
    const col = Math.round((g.dist + d) / 30) % 2 ? '#00e5ff' : '#ff2e93';
    X.shadowColor = col; X.shadowBlur = 10; line(a, b, col, w); line(b, c, col, w); line(c, e, col, w); X.shadowBlur = 0;
  }
}
function drawOb(e) {
  const o = OB[e.t], a = P(e.x - o.w, o.y1, e.d), b = P(e.x + o.w, o.y1, e.d), c = P(e.x + o.w, o.y0, e.d), q = P(e.x - o.w, o.y0, e.d);
  if (e.t === 'tunnel') { line(q, P(e.x - o.w, 0, e.d), '#b27dff', 6 * q[2]); line(c, P(e.x + o.w, 0, e.d), '#b27dff', 6 * q[2]); }
  const f = P(e.x - o.w, o.y1, e.d + o.len), k = P(e.x + o.w, o.y1, e.d + o.len);
  Q([a, b, k, f], o.t); Q([a, b, c, q], o.c);
  const x = a[0], y = a[1], w = b[0] - a[0], h = q[1] - a[1], s = a[2];
  if (e.t === 'train') {
    X.fillStyle = '#00e5ff'; X.fillRect(x + w * .08, y + h * .2, w * .84, h * .3);
    X.fillStyle = '#0b1b4a'; for (let i = 0; i < 3; i++) X.fillRect(x + w * (.12 + i * .3), y + h * .24, w * .2, h * .22);
    X.fillStyle = '#fff176'; X.beginPath(); X.arc(x + w * .2, y + h * .8, w * .07, 0, 7); X.arc(x + w * .8, y + h * .8, w * .07, 0, 7); X.fill();
    X.fillStyle = '#ff2e93'; X.fillRect(x, y + h * .56, w, h * .06);
  } else if (e.t === 'rail' || e.t === 'cone') {
    X.fillStyle = e.t === 'rail' ? '#222' : '#fff'; for (let i = 0; i < 6; i += 2) X.fillRect(x + w * i / 6, y, w / 6, h);
  } else if (e.t === 'box') { X.strokeStyle = '#5c3414'; X.lineWidth = 3 * s; X.strokeRect(x + 3, y + 3, w - 6, h - 6); line([x, y], [x + w, y + h], '#5c3414', 3 * s); line([x + w, y], [x, y + h], '#5c3414', 3 * s);
  } else if (e.t === 'traffic') { X.fillStyle = '#e53935'; X.fillRect(x, y + h * .35, w, h * .22);
  } else { X.fillStyle = '#00e5ff'; X.fillRect(x, y + h * .4, w, h * .2); X.fillStyle = '#fff'; X.font = `${Math.max(8, h * .3)}px Arial Black`; X.textAlign = 'center'; X.fillText('▼ SLIDE ▼', x + w / 2, y + h * .3); }
}
function drawItem(e) {
  const [sx, sy, s] = P(e.x, e.y, e.d);
  if (e.k === 'coin') {
    const r = .2 * U * s, sq = Math.abs(Math.cos(T * 5 + e.d)); X.fillStyle = '#ffd400'; X.beginPath(); X.ellipse(sx, sy, Math.max(1, r * sq), r, 0, 0, 7); X.fill();
    X.strokeStyle = '#ff9800'; X.lineWidth = 2 * s; X.stroke();
  } else {
    const r = .34 * U * s; X.fillStyle = 'rgba(0,229,255,.25)'; X.beginPath(); X.arc(sx, sy, r * (1.2 + Math.sin(T * 6) * .1), 0, 7); X.fill();
    X.strokeStyle = '#00e5ff'; X.lineWidth = 3 * s; X.stroke(); X.font = `${r * 1.3}px serif`; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(PU[e.t].e, sx, sy + 2); X.textBaseline = 'alphabetic';
  }
}
function drawPlayer() {
  const p = g.p, [sx, sy] = P(p.x, 0, 0), u = U, run = p.run, air = p.y > .05;
  X.fillStyle = 'rgba(0,0,0,.45)'; X.beginPath(); X.ellipse(sx, sy, u * .3 * Math.max(.4, 1 - p.y * .2), u * .08, 0, 0, 7); X.fill();
  X.save(); X.translate(sx, sy - p.y * u);
  if (g.dead) { X.translate(0, -u * .5); X.rotate(p.rot); X.translate(0, u * .5); }
  const sl = p.slide > 0 && !air; if (sl) { X.translate(0, 0); X.scale(1.15, .5); }
  if (g.pu.jet > 0) { X.fillStyle = `rgba(255,${120 + ri(100)},0,.9)`; X.beginPath(); X.moveTo(-u * .2, 0); X.lineTo(-u * .1, u * (.5 + Math.random() * .3)); X.lineTo(0, 0); X.moveTo(u * .2, 0); X.lineTo(u * .1, u * (.5 + Math.random() * .3)); X.lineTo(0, 0); X.fill(); }
  X.lineCap = 'round'; X.lineWidth = u * .13;
  const sw = Math.sin(run), l1 = air ? .25 : Math.max(0, sw) * .28, l2 = air ? .12 : Math.max(0, -sw) * .28;
  X.strokeStyle = '#2b2d6e'; X.beginPath(); X.moveTo(-u * .1, -u * .55); X.lineTo(-u * .1, -u * l1 - u * .04); X.moveTo(u * .1, -u * .55); X.lineTo(u * .1, -u * l2 - u * .04); X.stroke();
  X.strokeStyle = '#00e5ff'; X.lineWidth = u * .15; X.beginPath(); X.moveTo(-u * .1, -u * l1 - u * .02); X.lineTo(-u * .1, -u * l1); X.moveTo(u * .1, -u * l2 - u * .02); X.lineTo(u * .1, -u * l2); X.stroke();
  X.lineWidth = u * .1; X.strokeStyle = '#ff2e93'; const a1 = air ? -.3 : sw * .2;
  X.beginPath(); X.moveTo(-u * .24, -u * .9); X.lineTo(-u * .3, -u * (.62 + a1)); X.moveTo(u * .24, -u * .9); X.lineTo(u * .3, -u * (.62 - a1)); X.stroke();
  X.fillStyle = '#ff2e93'; X.beginPath(); X.roundRect ? X.roundRect(-u * .22, -u * .98, u * .44, u * .5, u * .1) : X.rect(-u * .22, -u * .98, u * .44, u * .5); X.fill();
  X.fillStyle = '#00e5ff'; X.fillRect(-u * .12, -u * .9, u * .24, u * .3);
  X.fillStyle = '#ffd400'; X.fillRect(-u * .22, -u * .72, u * .44, u * .05);
  X.fillStyle = '#ffd1a8'; X.beginPath(); X.arc(0, -u * 1.12, u * .15, 0, 7); X.fill();
  X.fillStyle = '#7b2cff'; X.beginPath(); X.arc(0, -u * 1.15, u * .17, Math.PI, 0); X.fill(); X.fillRect(-u * .17, -u * 1.16, u * .34, u * .06);
  X.fillStyle = '#ffd400'; X.fillRect(-u * .03, -u * 1.33, u * .06, u * .14);
  if (g.pu.shield) { X.strokeStyle = 'rgba(0,229,255,.9)'; X.lineWidth = 3; X.fillStyle = 'rgba(0,229,255,.15)'; X.beginPath(); X.arc(0, -u * .7, u * .8, 0, 7); X.fill(); X.stroke(); }
  if (g.pu.mag > 0) { X.strokeStyle = 'rgba(255,46,147,.7)'; X.lineWidth = 2; X.beginPath(); X.arc(0, -u * .7, u * (.9 + Math.sin(T * 8) * .1), 0, 7); X.stroke(); }
  X.restore();
}
function render() {
  X.save(); if (shake > 0) X.translate(rr(-1, 1) * shake * 18, rr(-1, 1) * shake * 18);
  sky(); city(); track();
  const list = g.ents.slice().sort((a, b) => b.d - a.d); let done = false;
  for (const e of list) {
    if (!done && e.d <= 0) { drawPlayer(); done = true; }
    e.k === 'ob' ? drawOb(e) : drawItem(e);
  }
  if (!done) drawPlayer();
  if (g.pu.boost > 0 && !g.idle) { X.strokeStyle = 'rgba(255,255,255,.35)'; X.lineWidth = 2; for (let i = 0; i < 14; i++) { const x = rr(0, W), y = rr(HOR, H); X.beginPath(); X.moveTo(x, y); X.lineTo(x + (x - W / 2) * .1, y + 40); X.stroke(); } }
  parts.forEach(q => { X.globalAlpha = Math.max(0, q.l); X.fillStyle = q.c; X.fillRect(q.x, q.y, 5, 5); }); X.globalAlpha = 1;
  X.restore();
  const v = X.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .9); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); X.fillStyle = v; X.fillRect(0, 0, W, H);
  if (flash > 0) { X.fillStyle = `rgba(255,46,100,${flash * .35})`; X.fillRect(0, 0, W, H); }
}

/* ---------- Loop & flow ---------- */
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; T = t / 1000;
  update(dt); shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 1.5);
  parts.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 600 * dt; q.l -= dt; }); parts = parts.filter(q => q.l > 0);
  render(); requestAnimationFrame(loop);
}
const show = id => ['menu', 'how', 'over'].forEach(s => $('#' + s).classList.toggle('hide', s !== id));
function startGame() { g = newGame(false); state = 'play'; show(''); $('#hud').classList.remove('hide'); $('#bs').textContent = best; $('#sc').textContent = 0; $('#co').textContent = 0; $('#pw').innerHTML = ''; beep(600, .2, 'triangle', 1000); }
function gameOver() {
  state = 'over'; const sc = Math.floor(g.dist), nb = sc > best;
  if (nb) { best = sc; ls.set('mr_best', best); }
  $('#fs').textContent = sc; $('#fc').textContent = g.coins; $('#fb').textContent = best; $('#newbest').classList.toggle('hide', !nb);
  $('#hud').classList.add('hide'); show('over'); if (nb) [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .2), i * 110));
}
function home() { g = newGame(true); state = 'menu'; $('#mbest').textContent = best; $('#hud').classList.add('hide'); show('menu'); }
$('#play').onclick = $('#again').onclick = startGame; $('#home').onclick = $('#back').onclick = home;
$('#howb').onclick = () => { show('how'); beep(400); };

/* ---------- Controls ---------- */
const KEYS = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', ' ': 'U', a: 'L', d: 'R', w: 'U', s: 'D' };
addEventListener('keydown', e => { const a = KEYS[e.key]; if (a) { e.preventDefault(); if (state === 'play') act(a); else if (e.key === ' ' && state !== 'play' && !$('#how').offsetParent) { /* space does not auto-start */ } } });
let tx, ty, fired = false;
cv.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; fired = false; }, { passive: true });
cv.addEventListener('touchmove', e => {
  e.preventDefault(); if (fired) return;
  const dx = e.touches[0].clientX - tx, dy = e.touches[0].clientY - ty;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 28) { fired = true; act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U')); }
}, { passive: false });
cv.addEventListener('touchend', () => { if (!fired) act('U'); });
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

$('#mbest').textContent = best;
requestAnimationFrame(loop);
