// SALTWAKE app: a voxel 3D shallow brine ocean seen in centred third person behind the courier.
// The sea returned, but it is salt water: white salt islands and causeways cross a
// turquoise brine ocean, while sweet water still lives only at the oasis and well.
// Custom software voxel renderer on canvas 2D (no library, no network): terrain columns,
// cube-built towns, oasis palms, a red-sail sand boat and voxel people, with fog and
// directional shading. Gameplay rules live in world.js; this file renders and drives input.
// WASD + mouse, E to board/talk/fill/deliver, M for the route map.
'use strict';
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 800;
const g = newGame();
const keys = {}, mouse = { x: W/2, y: H/2, down:false };
let last = performance.now(), audio = null;
// Camera: over-the-shoulder third person. yaw = heading the camera looks along (world angle,
// x east / y south), smoothed toward travel direction; mouse drag orbits it by hand.
let camYaw = -0.6, camYawTarget = -0.6, camPitch = 0.44, camDist = 0, camFocal = 720;
let lookout = false; // standing on the Saltspire balcony, gazing over the salt sea
const WATER_Z = -24; // brine surface: hulls sit in it, islands rise clear of it
const crystals = scatter(4242, 90, 60), tufts = scatter(991, 110, 50), cracks = scatter(1234, 260, 40), rocks = scatter(5150, 70, 60);
const pans = scatter(777, 90, 90); // coloured salt pans off the road: free-roam detail, not corridor walls
const pools = scatter(31337, 34, 220), ruins = scatter(2718, 15, 260),
      shrubs = scatter(1618, 64, 120), ridgeSpines = scatter(57721, 30, 240);
const shot = new URLSearchParams(location.search).get('shot');

function beep(freq, dur, type){
  try{
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), gn = audio.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    gn.gain.setValueAtTime(0.08, audio.currentTime);
    gn.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(gn).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  }catch(e){ /* sound is optional */ }
}
function toast(text){ g.toast = { text, until: g.t + 3.2 }; }
function handleEvents(ev){
  for (const e of ev){
    if (e === 'rose'){ toast('Salt rose collected  +5 shells'); beep(880, .18); }
    if (e === 'storm-warning'){ toast('The Saltspire bell rings — white storm coming!'); beep(392, .5, 'triangle'); }
    if (e === 'storm-start'){ toast('SALT STORM — shelter at a landmark!'); beep(196, .8, 'sawtooth'); }
    if (e === 'storm-end'){ toast('The storm has passed. The brine is calm and bright.'); beep(523, .4); }
    if (e === 'parched'){ toast('PARCHED — you drag until you drink at water'); beep(233, .5, 'triangle'); }
  }
}
function doInteract(){
  const e = interact(g);
  if (!e) return;
  g.dialog = e === 'talk' ? g.dialog : null;
  if (e === 'filled'){ toast('Jars filled with sweet water'); beep(659, .25); }
  if (e === 'delivered'){ toast('Water delivered — the town drinks tonight'); beep(784, .35); }
  if (e === 'board-boat'){ toast('Aboard the red sail — WASD to sail the brine'); beep(440, .2, 'triangle'); }
  if (e === 'leave-boat') toast('On foot again');
  if (e === 'drink'){ toast('You drink deep. Thirst restored.'); beep(587, .2); }
  if (e === 'won'){ toast('Route complete — every town has water'); beep(1046, .7); }
}
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (!g.started && (e.key === 'Enter' || e.key === ' ')){ g.started = true; beep(523, .2); }
  else if (e.key.toLowerCase() === 'e'){ if (g.dialog) g.dialog = null; else doInteract(); }
  else if (e.key.toLowerCase() === 'm') g.mapOpen = !g.mapOpen;
  else if (e.key.toLowerCase() === 'r' && g.won) location.reload();
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect();
  const nx = (e.clientX - r.left) * W / r.width, ny = (e.clientY - r.top) * H / r.height;
  if (mouse.down){ camYawTarget += (nx - mouse.x) * 0.006; camPitch = Math.max(0.18, Math.min(0.75, camPitch + (ny - mouse.y) * 0.003)); }
  mouse.x = nx; mouse.y = ny; });
cv.addEventListener('mousedown', () => mouse.down = true);
addEventListener('mouseup', () => mouse.down = false);
cv.addEventListener('click', () => {
  if (!g.started){ g.started = true; return; }
  if (g.dialog){ g.dialog = null; return; } // visual-novel box: click to continue
  // Route marker: ground point ahead of the courier, steered by where the mouse sits.
  const body = g.mode==='sail' ? g.boat : g.player;
  const fx = Math.cos(camYaw), fy = Math.sin(camYaw), rx = -fy, ry = fx;
  const ahead = 420 + (H - mouse.y), side = (mouse.x - W/2) * 1.4;
  g.marker = { x: Math.max(60, Math.min(WORLD.w-60, body.x + fx*ahead + rx*side)),
               y: Math.max(60, Math.min(WORLD.h-60, body.y + fy*ahead + ry*side)) };
  beep(700, .08);
});
function inputVec(){
  // Camera-relative movement: W sails/walks away from the viewer (up-screen),
  // D moves screen-right, whatever compass direction the camera faces.
  const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
  const side = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  const fx = Math.cos(camYaw), fy = Math.sin(camYaw), rx = -fy, ry = fx;
  let x = fx*fwd + rx*side, y = fy*fwd + ry*side;
  const m = Math.hypot(x, y); if (m > 1){ x/=m; y/=m; }
  return { x, y, sprint: !!keys.shift, trim: !!keys.shift && g.mode==='sail' };
}
// ---------- colour helpers ----------
function rgb(hex){ const n = parseInt(hex.slice(1), 16); return [n>>16 & 255, n>>8 & 255, n & 255]; }
function mix(a, b, t){ return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
function css(c, alpha){ return 'rgba(' + (c[0]|0) + ',' + (c[1]|0) + ',' + (c[2]|0) + ',' + (alpha==null?1:alpha) + ')'; }
function shade(hex, f){ const c = rgb(hex); return [c[0]*f, c[1]*f, c[2]*f]; }
// ---------- terrain height (deterministic value noise, flattened at landmarks) ----------
function hash2(ix, iy){ let h = (ix*374761393 + iy*668265263) >>> 0; h = (h ^ (h>>13)) * 1274126177 >>> 0; return ((h ^ (h>>16)) >>> 0) / 4294967296; }
function noise(x, y){
  const ix = Math.floor(x), iy = Math.floor(y), fx = x-ix, fy = y-iy;
  const sx = fx*fx*(3-2*fx), sy = fy*fy*(3-2*fy);
  return hash2(ix,iy)*(1-sx)*(1-sy) + hash2(ix+1,iy)*sx*(1-sy) + hash2(ix,iy+1)*(1-sx)*sy + hash2(ix+1,iy+1)*sx*sy;
}
const ROADS = [['port','oasis'],['oasis','spire'],['spire','well'],['well','light'],['oasis','chapel'],['chapel','gate'],['oasis','dunes'],['dunes','light']];
// THE WHALE RIBS stand on their own gold sand island. The sailing route does
// NOT enter the ribcage: buoys and chevrons bend through the open brine
// channel south of the island, so boat, island and route read separately.
const WHALE = { x: 1640, y: 2110, yaw: -0.23 };
const WHALE_CHANNEL = { x: 1660, y: 2760 }; // buoy waypoint in open water, south of the island
function whaleNorm(x, y){ // <1 inside the whale island ellipse (560 x 300, rotated)
  const dx=x-WHALE.x, dy=y-WHALE.y, c=Math.cos(-WHALE.yaw), sn=Math.sin(-WHALE.yaw);
  const lx=dx*c-dy*sn, ly=dx*sn+dy*c;
  return Math.hypot(lx/560, ly/300);
}
function roadPoints(a, b){ // port<->oasis bends around the whale island, never through it
  const A=landmark(a), B=landmark(b);
  return (a==='port'&&b==='oasis')||(a==='oasis'&&b==='port') ? [A, WHALE_CHANNEL, B] : [A, B];
}
function roadDist(x, y){
  let best = 1e9;
  for (const [a,b] of ROADS){ const A = landmark(a), B = landmark(b);
    const vx = B.x-A.x, vy = B.y-A.y, t = Math.max(0, Math.min(1, ((x-A.x)*vx+(y-A.y)*vy)/(vx*vx+vy*vy)));
    best = Math.min(best, Math.hypot(x-(A.x+vx*t), y-(A.y+vy*t))); }
  return best;
}
function groundH(x, y){
  // A broad, shallow brine ocean: almost flat, with low voxel swells and shoals.
  let h = -30 + noise(x/520, y/520)*13 + noise(x/190, y/190)*5;
  h += Math.max(0, noise(x/880+4, y/880+1)-0.66) * 46;      // pale salt shoals
  const dunes = landmark('dunes'), dd = Math.hypot(x-dunes.x, y-dunes.y);
  if (dd < 950) h = Math.max(h, -18 + (1-dd/950) * 150);    // amber glass island
  const gate = landmark('gate'), gd = Math.hypot(x-gate.x, y-gate.y);
  if (gd < 760) h = Math.max(h, -14 + (1-gd/760) * 105);    // red rock island
  const chapel = landmark('chapel'), cd = Math.hypot(x-chapel.x, y-chapel.y);
  if (cd < 620) h = Math.max(h, -10 + (1-cd/620) * 72);     // chapel island
  for (const l of LANDMARKS){
    const d = Math.hypot(x-l.x, y-l.y);
    if (d < 620){
      const island = 82*Math.pow(Math.max(0,1-d/620),1.12) - 18;
      h = Math.max(h, island);                                // white salt island plateau
    }
  }
  // Whale island: a flat gold sand plateau the ribcage stands on, ringed by
  // foam, with a clear deep-brine channel between its shore and the route.
  const wn = whaleNorm(x, y);
  if (wn < 0.88) h = Math.max(h, 44);
  else if (wn < 1.06) h = Math.max(h, 44 - (wn-0.88)/0.18*76); // shore slopes into the brine
  // No causeway: the brine itself is the route, marked only by floating buoys.
  return Math.round(h/8)*8;
}
// ---------- 3D projection ----------
let CAM = null;
function setupCamera(){
  const body = g.mode==='sail' ? g.boat : g.player;
  // Follow travel direction; when still, keep the last heading (mouse drag can orbit).
  const sp = Math.hypot(body.vx, body.vy);
  // Follow only while driving forward; strafing with A/D must not swing the camera.
  if (sp > 60 && !mouse.down && (keys.w || keys.arrowup)) camYawTarget = Math.atan2(body.vy, body.vx);
  let d = camYawTarget - camYaw;
  while (d > Math.PI) d -= Math.PI*2; while (d < -Math.PI) d += Math.PI*2;
  camYaw += d * 0.06;
  const dist = camDist || (g.mode==='sail' ? 1180 : 980);
  const fx = Math.cos(camYaw), fy = Math.sin(camYaw);
  const gz = lookout ? groundH(landmark('spire').x, landmark('spire').y) + 628
                     : groundH(body.x, body.y);
  // Centred third person: courier/boat whole in the middle-lower frame,
  // facing up-screen, road and objective ahead in the same lane.
  const side = lookout ? 330 : g.mode==='sail' ? 130 : 0; // vista: courier left foreground, landscape open
  CAM = {
    x: body.x - fx*dist - fy*side, y: body.y - fy*dist + fx*side,
    z: gz + dist*Math.tan(camPitch) + 70,
    fx, fy, rx: -fy, ry: fx, focal: camFocal, horizon: H*0.32,
    body, gz,
  };
  if (lookout) CAM.horizon = H*0.30;
}
// Project world point (x east, y south, z up). Returns [screenX, screenY, depth] or null behind.
function proj(x, y, z){
  const dx = x - CAM.x, dy = y - CAM.y;
  const f = dx*CAM.fx + dy*CAM.fy;
  if (f < 46) return null;
  const r = dx*CAM.rx + dy*CAM.ry;
  const s = CAM.focal / f;
  return [W/2 + r*s, CAM.horizon - (z - CAM.z)*s, f];
}
function dayMix(){
  const d = g.dayT; // 0 dawn .25 noon .5 dusk .75 night
  const sun = Math.sin(d*Math.PI*2 - Math.PI/2); // -1 midnight .. 1 noon-ish
  const warm = Math.max(0, 1 - Math.abs(d-0.5)*3.4) + Math.max(0, 1-Math.abs(d)*3.4)*0.7;
  const night = Math.max(0, -sun - 0.15);
  return { sun, warm: Math.min(1, warm), night: Math.min(1, night) };
}
let FOG = [246, 222, 180], LIGHT = 1, FOG_SCALE = 1, OUTLINE = 0;
function fogged(colorArr, depth){
  // Vista clarity in every frame: fog stays thin and blue-grey, capped low,
  // so distant gold islands and deep brine never melt into one cream blur.
  const t = Math.max(0, Math.min(0.34, (depth - 900) / 6200 * FOG_SCALE));
  return mix(colorArr, FOG, t);
}
// Draw one axis-aligned voxel box. Faces shaded by direction (sun from the south-east),
// fogged by depth. Optional yaw rotates the footprint (boat, sail, people).
function drawBox(cx, cy, z0, w, d, h, hex, yaw, alpha, outline){
  const c = Math.cos(yaw||0), s = Math.sin(yaw||0);
  const corner = (lx, ly, z) => [cx + lx*c - ly*s, cy + lx*s + ly*c, z];
  const hw = w/2, hd = d/2, z1 = z0 + h;
  const faces = [
    { n:[0,0,1],  f:1.0,  pts:[corner(-hw,-hd,z1),corner(hw,-hd,z1),corner(hw,hd,z1),corner(-hw,hd,z1)] }, // top
    { n:[0,-1,0], f:0.72, pts:[corner(-hw,-hd,z0),corner(hw,-hd,z0),corner(hw,-hd,z1),corner(-hw,-hd,z1)] }, // north
    { n:[0,1,0],  f:0.92, pts:[corner(hw,hd,z0),corner(-hw,hd,z0),corner(-hw,hd,z1),corner(hw,hd,z1)] }, // south
    { n:[1,0,0],  f:0.84, pts:[corner(hw,-hd,z0),corner(hw,hd,z0),corner(hw,hd,z1),corner(hw,-hd,z1)] }, // east
    { n:[-1,0,0], f:0.62, pts:[corner(-hw,hd,z0),corner(-hw,-hd,z0),corner(-hw,-hd,z1),corner(-hw,hd,z1)] }, // west
  ];
  const base = rgb(hex);
  const items = [];
  for (const face of faces){
    // world normal after yaw; skip faces pointing away from camera
    const nx = face.n[0]*c - face.n[1]*s, ny = face.n[0]*s + face.n[1]*c, nz = face.n[2];
    const toCamX = CAM.x - cx, toCamY = CAM.y - cy, toCamZ = CAM.z - (z0+h/2);
    if (nx*toCamX + ny*toCamY + nz*toCamZ <= 0 && nz === 0) continue;
    if (nz > 0 && toCamZ <= 0) continue;
    const pts = [];
    let depth = 0, ok = true;
    for (const p of face.pts){ const q = proj(p[0], p[1], p[2]); if (!q){ ok = false; break; } pts.push(q); depth += q[2]; }
    if (!ok) continue;
    items.push({ pts, depth: depth/4, f: face.f });
  }
  items.sort((a,b) => b.depth - a.depth);
  for (const it of items){
    const col = fogged([base[0]*it.f*LIGHT, base[1]*it.f*LIGHT, base[2]*it.f*LIGHT], it.depth);
    ctx.beginPath();
    it.pts.forEach((p,i) => i ? ctx.lineTo(p[0],p[1]) : ctx.moveTo(p[0],p[1]));
    ctx.closePath(); ctx.fillStyle = css(col, alpha); ctx.fill();
    const ol = outline || OUTLINE;
    ctx.strokeStyle = ol ? 'rgba(24,16,28,'+ol+')' : 'rgba(74,44,28,.05)'; ctx.lineWidth = ol ? 2.2 : 1; ctx.stroke();
  }
}
// Scene items are collected with a depth, then painted far -> near.
let scene = [];
function addItem(x, y, fn, fogScale, outline){
  const dx = x - CAM.x, dy = y - CAM.y;
  const f = dx*CAM.fx + dy*CAM.fy;
  if (f < 150 || f > 5400) return; // nothing looms over the camera
  const r = dx*CAM.rx + dy*CAM.ry;
  if (Math.abs(r) > f*1.35 + 500) return;
  scene.push({ f, fn, fogScale: fogScale==null?1:fogScale, outline: outline||0 });
}
function drawSky(){
  const { warm, night } = dayMix();
  let top = mix([30,102,178], [24,28,72], night), mid = mix([96,186,226], [70,66,110], night);
  let low = mix([250,228,178], [120,84,84], night);
  low = mix(low, [255,150,84], warm*0.55); mid = mix(mid, [255,190,130], warm*0.3);
  FOG = mix([150,208,226], low, g.storm.phase==='storm' ? 0.30 : 0.16);
  LIGHT = 1 - night*0.45;
  const grad = ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0, css(top)); grad.addColorStop(0.42, css(mid));
  grad.addColorStop(0.58, css(low)); grad.addColorStop(0.62, css(FOG));
  grad.addColorStop(1, css(mix(FOG, [8,105,132], 0.58)));
  ctx.fillStyle = grad; ctx.fillRect(0,0,W,H);
  // sun / moon disc, placed by time of day against camera heading
  const ang = g.dayT*Math.PI*2;
  const sunYaw = Math.PI*0.75 + Math.cos(ang)*1.4;
  let rel = sunYaw - camYaw; while (rel > Math.PI) rel -= Math.PI*2; while (rel < -Math.PI) rel += Math.PI*2;
  if (Math.abs(rel) < 1.1){
    const sxp = W/2 + Math.tan(rel)*CAM.focal;
    const syp = CAM.horizon - (120 + Math.sin(ang)*260);
    const glow = ctx.createRadialGradient(sxp,syp,4,sxp,syp,150);
    glow.addColorStop(0, night>0.4 ? 'rgba(230,238,255,.9)' : 'rgba(255,240,190,.95)');
    glow.addColorStop(0.25, night>0.4 ? 'rgba(190,205,255,.35)' : 'rgba(255,200,110,.45)');
    glow.addColorStop(1,'rgba(255,200,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(sxp-160,syp-160,320,320);
    ctx.beginPath(); ctx.arc(sxp,syp,night>0.4?22:34,0,7);
    ctx.fillStyle = night>0.4 ? '#e8efff' : '#fff3c4'; ctx.fill();
  }
  // soft rounded clouds drifting (not cube rafts)
  for (let i=0;i<6;i++){
    const cxp = ((i*431 + g.t*7) % (W+420)) - 210, cyp = 34 + (i%3)*30;
    ctx.fillStyle = 'rgba(255,255,255,' + (0.3-night*0.16) + ')';
    for (let j=0;j<5;j++){ ctx.beginPath();
      ctx.ellipse(cxp + j*36 - 70, cyp + Math.sin(j*1.7+i)*6, 46-j*4, 13-(j%2)*3, 0, 0, 7); ctx.fill(); }
  }
}
function terrainColor(x, y, h, nearestKnown){
  let nearest = nearestKnown==null ? 1e9 : nearestKnown, waterNear = 1e9;
  for (const l of LANDMARKS){
    const d = Math.hypot(x-l.x, y-l.y);
    nearest = Math.min(nearest, d);
    if (l.kind==='water') waterNear = Math.min(waterNear, d);
  }
  // Sweet-water springs glow inside their sand islands.
  if (waterNear < 250) return waterNear < 188 ? '#00a8c8' : '#eec27a';
  const v = hash2(Math.round(x/115), Math.round(y/115));
  const wn = whaleNorm(x, y);
  if (wn < 0.84) return v > 0.42 ? '#f0c96e' : '#e7b95c';   // whale island dry gold sand
  if (wn < 0.96) return v > 0.5 ? '#dfae54' : '#d29f45';    // whale island shore
  if (wn < 1.05) return '#ffffff';                          // foam ring around the island
  if (wn < 1.20) return '#0b7d9b';                          // shallow band, still clearly water
  // Sand islands are warm gold, unmistakably land; a white foam ring and a
  // bright shallow band separate them from the deep blue brine.
  if (nearest < 255) return v > 0.42 ? '#f0c96e' : '#e7b95c';   // dry gold sand crown
  if (nearest < 335) return v > 0.5 ? '#dfae54' : '#d29f45';    // shore gold sand
  if (nearest < 370) return '#ffffff';                          // foam ring
  if (nearest < 424) return '#0b7d9b';                          // shallow band, still clearly water
  if (h > 8) return v > 0.45 ? '#e2b45e' : '#d6a44c';           // stray sandbars read as sand
  const swell = noise(x/640+9, y/640+3), grain = noise(x/260+31, y/260+17);
  const vSea = hash2(Math.round(x/276), Math.round(y/276));
  if (swell > 0.78) return vSea > 0.48 ? '#086f92' : '#076584';    // sunlit wave facets
  if (swell < 0.2) return vSea > 0.5 ? '#054e78' : '#064a72';      // deep brine channels
  if (grain > 0.94) return '#2f9db8';                           // sparse foam flecks, never pale checker
  return vSea > 0.62 ? '#065f8c' : vSea > 0.3 ? '#05567f' : '#06527a'; // deep blue brine
}
function buildTerrain(){
  const CELL = 92, R = lookout ? 31 : 25;
  const cxw = CAM.body.x + CAM.fx*(lookout ? 950 : 700), cyw = CAM.body.y + CAM.fy*(lookout ? 950 : 700);
  const bx = Math.round(cxw/CELL), by = Math.round(cyw/CELL);
  for (let iy = by-R; iy <= by+R; iy++) for (let ix = bx-R; ix <= bx+R; ix++){
    const x = ix*CELL, y = iy*CELL;
    if (x < -200 || y < -200 || x > WORLD.w+200 || y > WORLD.h+200) continue;
    const fD = (x-CAM.x)*CAM.fx + (y-CAM.y)*CAM.fy, rD = (x-CAM.x)*CAM.rx + (y-CAM.y)*CAM.ry;
    if (fD < 120 || fD > 5400 || Math.abs(rD) > fD*1.35 + 500) continue; // frustum cull before height work
    let h = groundH(x, y);
    // One fixed waterline: every open-brine cell tops out exactly at WATER_Z,
    // so terrain can never painter-cover a hull or make the boat look sunk.
    let nearest = 1e9; for (const l of LANDMARKS) nearest = Math.min(nearest, Math.hypot(x-l.x, y-l.y));
    const wn = whaleNorm(x, y);
    if (wn < 1.0) { /* whale island stands clear of the brine */ }
    else if (wn < 1.08) h = Math.min(h, WATER_Z + 5); // foam ring laps the whale shore
    else if (nearest >= 370) h = WATER_Z;
    else if (nearest >= 335) h = Math.min(h, WATER_Z + 5); // foam ring laps the shore
    const fDepth = (x-CAM.x)*CAM.fx + (y-CAM.y)*CAM.fy;
    if (fDepth < 720 && nearest < 335) h = Math.min(h, CAM.gz - 34 + fDepth*0.13); // foreground apron stays below the actor
    addItem(x, y, () => drawBox(x, y, h-90, CELL+3, CELL+3, 90, terrainColor(x,y,h,nearest)), 0.75);
  }
}
function groundQuad(x, y, yaw, len, wid, z, fill, stroke){
  const c=Math.cos(yaw), sn=Math.sin(yaw), hl=len/2, hw=wid/2;
  const pts=[[-hl,-hw],[hl,-hw],[hl,hw],[-hl,hw]].map(([lx,ly])=>
    proj(x+lx*c-ly*sn, y+lx*sn+ly*c, z));
  if (pts.some(q=>!q)) return;
  ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.closePath();
  ctx.fillStyle=fill; ctx.fill();
  if (stroke){ ctx.strokeStyle=stroke; ctx.lineWidth=2; ctx.stroke(); }
}
function buildRoads(){
  // No path on the water: the brine is the route. Small red-and-white buoys
  // bob along each sailing line so the way reads without a road surface.
  for (const [a,b] of ROADS){ const pts=roadPoints(a,b);
   for (let seg=0; seg<pts.length-1; seg++){ const A=pts[seg], B=pts[seg+1];
    const d=Math.hypot(B.x-A.x,B.y-A.y), n=Math.max(2,Math.floor(d/430));
    for(let i=1;i<n;i++){ const t=i/n, x=A.x+(B.x-A.x)*t, y=A.y+(B.y-A.y)*t;
      if (Math.hypot(x-CAM.body.x,y-CAM.body.y)>2500) continue;
      if (Math.hypot(x-CAM.x,y-CAM.y)<760) continue;
      addItem(x,y,()=>{ const bob=Math.sin(g.t*2.1+i*1.7)*6;
        const q=proj(x,y,WATER_Z+6);
        if (q){ const sc=CAM.focal/q[2];
          ctx.beginPath(); ctx.ellipse(q[0],q[1],64*sc,20*sc,0,0,7);
          ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=Math.max(2,5*sc); ctx.stroke(); }
        drawBox(x,y,WATER_Z+bob,44,44,30,'#d90429');
        drawBox(x,y,WATER_Z+30+bob,32,32,26,'#ffffff');
        drawBox(x,y,WATER_Z+56+bob,18,18,34,'#d90429');
        drawBox(x,y,WATER_Z+90+bob,22,22,18,'#ffd400'); // lamp
      },0.7,0.3);
    }
   }
  }
}
function groundShadow(x,y,rx,ry){
  addItem(x,y,()=>{ const q=proj(x+34,y+26,groundH(x,y)+12); if(!q) return;
    const sc=CAM.focal/q[2];
    ctx.beginPath(); ctx.ellipse(q[0],q[1],rx*sc,ry*sc,0,0,7);
    ctx.fillStyle='rgba(20,18,32,.26)'; ctx.fill(); });
}
function voxelPalm(x, y, s, lean){
  if (Math.hypot(x-CAM.x, y-CAM.y) < 980) return;
  const gz = groundH(x,y);
  addItem(x, y, () => {
    for (let i=0;i<5;i++) drawBox(x + lean*i*13*s, y, gz + i*30*s, 20*s, 20*s, 32*s, '#7a4a2b');
    const tx = x + lean*62*s, ty = y, tz = gz + 158*s;
    for (let i=0;i<8;i++){
      const a = i/8*Math.PI*2 + 0.4;
      for (let j=1;j<=4;j++)
        drawBox(tx + Math.cos(a)*j*34*s, ty + Math.sin(a)*j*34*s, tz + (j===1?16:0)*s - j*j*9*s, 34*s, 15*s, 9*s, j%2 ? '#077a5c' : '#0a9a72', a);
    }
    drawBox(tx, ty, tz-14*s, 16*s, 16*s, 16*s, '#a8743c');
  });
}
function voxelHouse(x, y, s, wall, roof, yaw){
  if (Math.hypot(x-CAM.x, y-CAM.y) < 1080) return;
  const gz = groundH(x,y);
  addItem(x, y, () => {
    // clear sand pad under every house: buildings stand on land, never on water
    drawBox(x, y, gz-26, 238*s, 208*s, 30, '#e9c47c', yaw);
    drawBox(x, y, gz-4, 196*s, 168*s, 10, '#f6dc9f', yaw);
    drawBox(x, y, gz, 150*s, 130*s, 96*s, wall, yaw);
    // stepped voxel roof
    drawBox(x, y, gz+96*s, 172*s, 150*s, 26*s, roof, yaw);
    drawBox(x, y, gz+122*s, 128*s, 108*s, 24*s, roof, yaw);
    drawBox(x, y, gz+146*s, 76*s, 62*s, 22*s, roof, yaw);
    // door + lit windows on the south face
    const c = Math.cos(yaw||0), sn = Math.sin(yaw||0);
    const put = (lx, ly, z, w, d, h, col) =>
      drawBox(x + lx*c - ly*sn, y + lx*sn + ly*c, z, w, d, h, col, yaw);
    put(0, 67*s, gz, 34*s, 6, 62*s, '#5b3423');
    put(-46*s, 67*s, gz+44*s, 24*s, 6, 24*s, '#ffe9a8');
    put(46*s, 67*s, gz+44*s, 24*s, 6, 24*s, '#ffe9a8');
  }, 0.85, 0.4);
}
function voxelPerson(x, y, s, cloak, walkPhase, yaw, hat, hero, zBase, pose){
  const gz = zBase==null ? groundH(x,y) : zBase;
  const moving = pose!=='sail' && Math.abs(Math.sin(walkPhase))>0.02;
  const bob = pose==='sail' ? Math.sin(g.t*2.2)*3*s : Math.abs(Math.sin(walkPhase))*7*s;
  const sw = pose==='sail' ? 0 : Math.sin(walkPhase)*17*s;
  addItem(x, y, () => {
    const c = Math.cos(yaw||0), sn = Math.sin(yaw||0);
    const put = (lx, ly, z, w, d, h, col) =>
      drawBox(x + lx*c - ly*sn, y + lx*sn + ly*c, z, w, d, h, col, yaw);
    if (!hero){
      put(sw*0.4, -14*s, gz, 19*s, 19*s, 42*s, '#4a2c1c');
      put(-sw*0.4, 14*s, gz, 19*s, 19*s, 42*s, '#5b3a24');
      put(0, 0, gz+38*s+bob, 50*s, 46*s, 56*s, cloak);
      put(0, 0, gz+74*s+bob, 52*s, 48*s, 15*s, '#e8b04b');
      put(6*s, -30*s, gz+44*s+bob, 15*s, 15*s, 42*s, cloak);
      put(6*s, 30*s, gz+44*s+bob, 15*s, 15*s, 42*s, cloak);
      put(0, 0, gz+92*s+bob, 34*s, 34*s, 34*s, '#c98a5e');
      put(-8*s, 0, gz+112*s+bob, 24*s, 36*s, 20*s, '#3a2418');       // hair mass at back
      put(17*s, -8*s, gz+104*s+bob, 6*s, 7*s, 7*s, '#241a2e');      // eye, side of face
      if (hat !== false){
        put(0, 0, gz+124*s+bob, 50*s, 50*s, 9*s, '#e8d9ae');
        put(0, 0, gz+132*s+bob, 36*s, 36*s, 22*s, '#d9a441');
      }
      put(28*s, 36*s, gz+38*s+bob, 19*s, 19*s, 28*s, '#2a7fbf');
      return;
    }
    // HERO courier: tapered indigo cloak, gold belt, white sash, flowing red
    // scarf, backpack jars, staff, wide hat, side face with hair and eye.
    // Boots stride opposite the arms; on the boat one hand holds the sail rope.
    put(sw, -15*s, gz, 21*s, 20*s, 16*s, '#17122b');                 // boots
    put(-sw, 15*s, gz, 21*s, 20*s, 16*s, '#241a44');
    put(sw*0.75, -14*s, gz+13*s, 18*s, 18*s, 34*s, '#2c2450');       // legs
    put(-sw*0.75, 14*s, gz+13*s, 18*s, 18*s, 34*s, '#3a2f66');
    put(0, 0, gz+40*s+bob, 58*s, 54*s, 30*s, '#2326b8');             // cloak skirt, widest
    put(1*s, 0, gz+66*s+bob, 50*s, 47*s, 28*s, '#2b2fd6');           // torso
    put(2*s, 0, gz+90*s+bob, 42*s, 40*s, 22*s, '#3d42e8');           // shoulders
    put(2*s, 0, gz+62*s+bob, 54*s, 50*s, 11*s, '#ffd400');           // gold belt
    const backView = Math.cos((yaw||0)-camYaw) > 0.25;
    if (!backView) for (let i=0;i<3;i++) put(24*s, (-16+i*16)*s, gz+(96-i*15)*s+bob, 7*s, 15*s, 15*s, '#ffffff'); // sash, front only
    put(-27*s, -13*s, gz+66*s+bob, 17*s, 17*s, 34*s, '#00a8b5');     // backpack water jars
    put(-27*s, 13*s, gz+66*s+bob, 17*s, 17*s, 34*s, '#00c2ff');
    put(-27*s, -13*s, gz+100*s+bob, 11*s, 11*s, 8*s, '#ffffff');
    put(-27*s, 13*s, gz+100*s+bob, 11*s, 11*s, 8*s, '#ffffff');
    const armSwing = pose==='sail' ? 0 : Math.sin(walkPhase)*14*s;
    put(-armSwing, -31*s, gz+52*s+bob, 16*s, 16*s, 46*s, '#2326b8'); // left arm swings
    put(-armSwing+4*s, -31*s, gz+42*s+bob, 15*s, 15*s, 14*s, '#c98a5e'); // hand
    if (pose==='sail'){
      put(-30*s, 34*s, gz+94*s+bob, 44*s, 15*s, 15*s, '#2b2fd6');    // right arm aft to the sheet
      put(-56*s, 36*s, gz+98*s+bob, 14*s, 14*s, 14*s, '#c98a5e');
    } else {
      put(armSwing, 31*s, gz+52*s+bob, 16*s, 16*s, 46*s, '#2b2fd6');
      put(armSwing+4*s, 31*s, gz+42*s+bob, 15*s, 15*s, 14*s, '#c98a5e');
      put(30*s, 40*s, gz, 9*s, 9*s, 150*s, '#6e4026');               // courier staff
      put(30*s, 40*s, gz+150*s, 11*s, 11*s, 16*s, '#ffd400');
    }
    // flowing red scarf behind the neck, animated wave
    for (let i=0;i<5;i++)
      put((-20-i*16)*s, (-18-i*11+Math.sin(g.t*6-i*1.2)*6)*s, gz+(118-i*5+Math.sin(g.t*6-i)*4)*s+bob,
          22*s, 18*s, 12*s, i%2?'#d90429':'#ef476f');
    put(3*s, 0, gz+110*s+bob, 36*s, 35*s, 36*s, '#d99a68');          // head
    put(-11*s, 0, gz+122*s+bob, 18*s, 34*s, 28*s, '#2c1a12');        // hair back/sides
    if (!backView){
      put(19*s, -9*s, gz+126*s+bob, 6*s, 7*s, 7*s, '#17122b');       // eye (side face)
      put(22*s, 2*s, gz+118*s+bob, 8*s, 9*s, 10*s, '#c98a5e');       // nose profile
    }
    put(14*s, 17*s, gz+112*s+bob, 10*s, 10*s, 10*s, '#b03224');      // scarf knot at neck side
    if (hat !== false){
      put(2*s, 0, gz+144*s+bob, 86*s, 86*s, 8*s, '#ffe066');         // wide brim
      put(2*s, 0, gz+151*s+bob, 38*s, 38*s, 22*s, '#e8a33c');        // crown
      put(2*s, 0, gz+150*s+bob, 41*s, 41*s, 7*s, '#2326b8');         // hat band
    }
  }, hero?0.05:0.5, hero?0.9:0.4);
}
function buildLandmark(l){
  const x = l.x, y = l.y, gz = groundH(x,y);
  // identity ring + tall pennant in the landmark's own colour: readable far away,
  // before any label, and each place owns a different hue/silhouette.
  if (Math.hypot(x-CAM.x, y-CAM.y) > 900) addItem(x, y, () => {
    const q = proj(x, y, gz+18);
    if (q){ const sc = CAM.focal/q[2];
      ctx.beginPath(); ctx.ellipse(q[0],q[1],225*sc,70*sc,0,0,7);
      ctx.strokeStyle = l.color; ctx.lineWidth = Math.max(3, 9*sc); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(q[0],q[1],225*sc,70*sc,0,0,7);
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1.5, 3*sc); ctx.stroke(); }
    if (l.kind !== 'water'){
      const fx = x + (l.kind==='tower'||l.kind==='light' ? 150 : 0);
      drawBox(fx, y-40, gz, 12, 12, 470, '#241a2e');
      drawBox(fx+58, y-40, gz+408, 108, 10, 52, l.color);
      drawBox(fx+126, y-40, gz+408, 30, 10, 52, '#ffffff'); }
  }, 1.3, 0.5);
  if (l.kind === 'water'){
    voxelPalm(x-245, y+85, 1.72, 1); voxelPalm(x+255, y+70, 1.55, -1);
    voxelPalm(x-180, y-180, 1.38, 1); voxelPalm(x+195, y-170, 1.3, -1);
    voxelPalm(x+45, y+255, 1.0, 1);
    if (l.id === 'well'){
      for (let i=0;i<5;i++){ const a = i/5*Math.PI*2+0.5, px = x+Math.cos(a)*265, py = y+Math.sin(a)*265;
        addItem(px, py, () => { // ring of red sail tents
          drawBox(px, py, groundH(px,py), 74, 74, 54, '#f2dfc2', a);
          drawBox(px, py, groundH(px,py)+54, 60, 60, 44, i%2 ? '#c73e2e' : '#e8e0cc', a);
          drawBox(px, py, groundH(px,py)+98, 34, 34, 36, i%2 ? '#e2574c' : '#c73e2e', a);
        }); }
    }
    addItem(x, y, () => { // sparkling voxel water surface cubes
      for (let i=0;i<7;i++){
        const a = i*2.4 + g.t*0.35, r = 60 + (i%3)*58;
        drawBox(x+Math.cos(a)*r, y+Math.sin(a)*r*0.8, 14, 58, 58, 12, l.id==='well' ? (i%2?'#0066cc':'#33aaff') : (i%2?'#00c2b8':'#7ff5e8'));
      }
    });
  } else if (l.kind === 'town'){
    const chapel = l.id==='chapel';
    const roofA = chapel ? '#6d28d9' : '#ea580c', roofB = chapel ? '#4c1d95' : '#c2410c';
    const dome = chapel ? '#7c3aed' : '#008b8b', dome2 = chapel ? '#a78bfa' : '#00b3a6';
    voxelHouse(x-190, y+90, 1.0, '#ffffff', roofA, 0.25);
    voxelHouse(x+195, y+105, 0.9, '#fff7e8', roofB, -0.3);
    voxelHouse(x-30, y-150, 1.25, '#ffffff', roofA, 0.1);
    voxelHouse(x+240, y-120, 0.8, '#ffffff', dome, 0.5);
    voxelHouse(x-265, y-95, 0.75, '#fff7e8', roofB, -0.45);
    if (Math.hypot(x-CAM.x, y-CAM.y) > 1050) addItem(x, y, () => { // identity dome
      drawBox(x, y-150, gz+205, 120, 110, 34, dome, 0.1);
      drawBox(x, y-150, gz+239, 84, 76, 30, dome2, 0.1);
      drawBox(x, y-150, gz+269, 44, 40, 28, dome2, 0.1);
      if (chapel){ drawBox(x, y-150, gz+297, 26, 26, 210, '#4c1d95');
                   drawBox(x, y-150, gz+492, 72, 16, 20, '#ffd400');
                   drawBox(x, y-150, gz+462, 20, 16, 68, '#ffd400'); }
      else { drawBox(x, y-150, gz+297, 18, 18, 42, '#ffd400');
             for (let i=0;i<3;i++){ const mx2=x-260+i*250; // port masts with furled sails
               drawBox(mx2, y+210, groundH(mx2,y+210), 13, 13, 330-i*40, '#5b3423');
               drawBox(mx2+42, y+210, groundH(mx2,y+210)+238-i*30, 78, 9, 44, i%2?'#ffffff':'#ea580c'); }
             drawBox(x+300, y-40, gz, 20, 20, 300, '#6e4026');       // harbour crane
             drawBox(x+190, y-40, gz+292, 240, 16, 18, '#6e4026');
             drawBox(x+92, y-40, gz+196, 10, 10, 96, '#241a2e');
             drawBox(x+92, y-40, gz+140, 54, 54, 56, '#2a7fbf'); }
      for (let i=0;i<6;i++) drawBox(x-95+i*38, y+190, groundH(x-95+i*38,y+190), 17, 17, 34, '#2a7fbf');
    }, 1.35, 0.4);
    voxelPalm(x-300, y+150, 0.85, 1); voxelPalm(x+310, y+140, 0.85, -1);
  } else if (l.kind === 'tower' || l.kind === 'light'){
    addItem(x, y, () => {
      const tiers = 12;
      for (let i=0;i<tiers;i++){
        const wdt = 176 - i*10;
        const col = l.kind==='light' ? (i%2 ? '#d90429' : '#ffffff') : (i%3===1 ? '#008b8b' : '#ffffff');
        drawBox(x, y, gz + i*62, wdt, wdt, 64, col);
      }
      drawBox(x, y, gz+tiers*62, 112, 112, 34, l.kind==='light' ? '#17122b' : '#005f63');
      const glow = l.kind==='light' ? '#00c2ff' : '#ffd400';
      drawBox(x, y, gz+tiers*62+34, 66, 66, 66, glow);            // lamp cube
      drawBox(x, y, gz+tiers*62+100, 92, 92, 26, '#8f4a34');
      drawBox(x, y, gz+tiers*62+126, 48, 48, 46, '#6e3a28');
      if (l.kind==='light'){ const q=proj(x,y,gz+tiers*62+66);
        if (q){ const bx=q[0]+Math.cos(g.t*0.7)*520, by=q[1]+Math.sin(g.t*0.7)*60;
          ctx.beginPath(); ctx.moveTo(q[0],q[1]); ctx.lineTo(bx,by-46); ctx.lineTo(bx,by+46); ctx.closePath();
          ctx.fillStyle='rgba(120,220,255,.16)'; ctx.fill(); } }
      else { drawBox(x, y, gz+tiers*62+172, 30, 30, 40, '#ffd400'); } // storm bell
      drawBox(x, y+88, gz, 44, 8, 96, '#4a2c1c');                  // door
      // lookout balcony near the top: slab, corbels and railing to stand behind
      drawBox(x, y, gz+600, 352, 352, 28, '#8f4a34');
      drawBox(x, y, gz+628, 318, 318, 10, '#c98a5e');
      for (const [cx2,cy2] of [[-130,-130],[130,-130],[-130,130],[130,130]])
        drawBox(x+cx2, y+cy2, gz+548, 34, 34, 54, '#6e3a28');
      for (let i=-3;i<=3;i++){
        drawBox(x-168, y+i*48, gz+638, 12, 12, 42, '#5b3423');     // west rail posts
        drawBox(x+i*48, y-168, gz+638, 12, 12, 42, '#5b3423');
        drawBox(x+i*48, y+168, gz+638, 12, 12, 42, '#5b3423'); }
      drawBox(x-168, y, gz+678, 16, 352, 14, '#6e4026');           // west handrail
      drawBox(x, y-168, gz+678, 352, 16, 14, '#6e4026');
      drawBox(x, y+168, gz+678, 352, 16, 14, '#6e4026');
    }, 0.9, 0.45);
    voxelHouse(x-215, y+130, 0.75, '#f2dfc2', '#b6543f', 0.35);
    voxelHouse(x+225, y+140, 0.7, '#ecd3ae', '#177e89', -0.35);
  } else if (l.kind === 'gate'){
    if (Math.hypot(x-CAM.x, y-CAM.y) > 1150) addItem(x, y, () => {
      for (const side of [-1,1]) for (let i=0;i<8;i++)
        drawBox(x + side*(175+i*15), y, gz + i*62, 175-i*13, 195-i*10, 64, i%2 ? '#8f1020' : '#c1121f');
      drawBox(x, y, gz+496, 560, 170, 64, '#5f0a16');
      drawBox(x, y, gz+560, 430, 135, 48, '#ffd400');
      drawBox(x, y, gz+428, 54, 54, 54, '#ffd400');
    }, 1.5, 0.4);
    voxelHouse(x-330, y+170, 0.75, '#f2dfc2', '#8f4a34', 0.4);
    voxelHouse(x+335, y+170, 0.75, '#f2dfc2', '#177e89', -0.4);
  } else if (l.kind === 'dunes'){
    if (Math.hypot(x-CAM.x, y-CAM.y) > 1150) addItem(x, y, () => {
      for (let i=0;i<5;i++){
        const px = x-320+i*165, py = y+((i%2)*130-60);
        for (let j=0;j<4;j++)
          drawBox(px, py, groundH(px,py)+j*44, 260-j*52, 230-j*44, 46, j%2 ? '#f59e0b' : '#ffb703');
      }
      for (let i=0;i<6;i++){ const px=x-300+i*125, py=y+((i%2)*170-85);
        drawBox(px, py, groundH(px,py), 34, 34, 230+(i%3)*80, '#00c2b8', i*0.6);
        drawBox(px, py, groundH(px,py)+230+(i%3)*80, 19, 19, 90, '#7ff5e8', i*0.6); }
    }, 0.95, 0.45);
  }
}

// THE WHALE RIBS: a colossal beached whale on its own sand island. The courier
// sails the open channel beside the island — never into the ribcage — so the
// dried sea reads in one frame, before any label or HUD text.
function buildWhale(){
  const { x, y, yaw } = WHALE;
  if (Math.hypot(x-CAM.body.x, y-CAM.body.y) > 2800) return;
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  const gz = groundH(x, y);
  addItem(x, y, () => {
    const P = (lx, ly, z) => proj(x + lx*c - ly*sn, y + lx*sn + ly*c, z);
    const bone = (pts, w) => {
      for (const [col, ww, dy] of [['rgba(43,32,44,.92)', w+7, 0], ['#f7efdc', w, 0], ['rgba(255,255,255,.85)', Math.max(2,w*0.34), -w*0.22]]){
        ctx.strokeStyle = col; ctx.lineWidth = ww; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((q,i) => { if(!q) return; i ? ctx.lineTo(q[0], q[1]+dy) : ctx.moveTo(q[0], q[1]+dy); });
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    };
    // seven ribs arching over the road, tallest amidships
    for (let i=0;i<7;i++){
      const lx = -330 + i*110, tall = 405 - Math.abs(i-3)*46, span = 540 - Math.abs(i-3)*34;
      const pts = [];
      for (let j=0;j<=14;j++){
        const a = j/14*Math.PI;
        pts.push(P(lx, Math.cos(a)*span/2, gz + 6 + Math.sin(a)*tall));
      }
      bone(pts, 13 - Math.abs(i-3)*1.2);
    }
    // spine along the rib tops, vertebra knobs, tail fluke bones west
    const spine = [];
    for (let i=0;i<=10;i++){ const lx = -370 + i*80;
      spine.push(P(lx, 0, gz + 420 - Math.abs(i-5)*20)); }
    bone(spine, 14);
    for (const side of [-1,1]){ // tail bones fanning west, half-buried
      const pts = [];
      for (let j=0;j<=6;j++){ const t=j/6;
        pts.push(P(-380 - t*160, side*t*130, gz + 250*(1-t)*(1-t) + 8)); }
      bone(pts, 11);
    }
    // skull east: long jaw, dark eye socket, teeth of salt
    const skull = [P(440,-70,gz+105), P(545,-42,gz+155), P(655,-12,gz+132), P(680,22,gz+84),
                   P(575,56,gz+48), P(462,58,gz+42)];
    if (skull.every(q=>q)){
      ctx.beginPath(); skull.forEach((q,i)=> i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.closePath();
      ctx.fillStyle = '#f3e9d2'; ctx.fill();
      ctx.strokeStyle = 'rgba(43,32,44,.92)'; ctx.lineWidth = 5; ctx.stroke();
      const eye = P(515,-4,gz+108);
      if (eye){ ctx.beginPath(); ctx.ellipse(eye[0],eye[1],13,17,0.3,0,7);
        ctx.fillStyle = 'rgba(36,26,46,.55)'; ctx.fill();
        ctx.strokeStyle='rgba(43,32,44,.7)'; ctx.lineWidth=3; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(eye[0]-16,eye[1]-20); ctx.lineTo(eye[0]+4,eye[1]-4); ctx.lineTo(eye[0]+20,eye[1]-16); ctx.stroke(); }
      bone([P(462,50,gz+36), P(580,42,gz+24), P(678,18,gz+46)], 8); // jaw bone
      for (let i=0;i<5;i++){ const q = P(545+i*30, 34-i*3, gz+32);
        if (q){ ctx.beginPath(); ctx.moveTo(q[0]-5,q[1]); ctx.lineTo(q[0]+5,q[1]); ctx.lineTo(q[0],q[1]+17);
          ctx.closePath(); ctx.fillStyle='#ffffff'; ctx.fill(); } }
    }
    // fallen rib on the salt + bone shards: the sea died here
    bone([P(-120,330,gz+26), P(30,392,gz+58), P(190,368,gz+22)], 12);
    // Foam collars where every rib enters the brine: the skeleton rises from water.
    for (let i=0;i<7;i++){
      const lx=-330+i*110, span=540-Math.abs(i-3)*34;
      for (const side of [-1,1]){
        const q=P(lx, side*span/2, gz-2);
        if (q){ const sc=CAM.focal/q[2];
          ctx.beginPath(); ctx.ellipse(q[0],q[1],72*sc,20*sc,0,0,7);
          ctx.strokeStyle='rgba(255,255,255,.92)'; ctx.lineWidth=Math.max(2,7*sc); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(q[0],q[1],46*sc,12*sc,0,0,7);
          ctx.strokeStyle='rgba(169,242,232,.85)'; ctx.lineWidth=Math.max(1.5,4*sc); ctx.stroke(); }
      }
    }
    const skullFoam=P(560,10,gz-4);
    if (skullFoam){ const sc=CAM.focal/skullFoam[2];
      ctx.beginPath(); ctx.ellipse(skullFoam[0],skullFoam[1],190*sc,42*sc,0,0,7);
      ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=Math.max(2,7*sc); ctx.stroke(); }
    for (const [lx,ly] of [[-260,300],[260,-320],[90,-360]])
      drawBox(x+lx*c-ly*sn, y+lx*sn+ly*c, gz, 54, 20, 26, '#f7efdc', yaw+0.7);
  }, 0.35, 0);
  groundShadow(x, y, 430, 130);
}
function buildBoat(){
  const b = g.boat, x = b.x, y = b.y;
  const gz = WATER_Z + 16 + Math.sin(g.t*1.7)*3; // waterline datum: hull bottom submerged, freeboard clear
  const sp = Math.hypot(b.vx, b.vy), yaw = b.angle;
  if (sp > 25){
    const c0=Math.cos(yaw), s0=Math.sin(yaw);
    const foam=(lx,ly,w,d,col)=>{
      const wx=x+lx*c0-ly*s0, wy=y+lx*s0+ly*c0;
      addItem(wx,wy,()=>drawBox(wx,wy,gz+6,w,d,12,col,yaw),0.05,0);
    };
    for (let i=0;i<13;i++){
      const back=-215-i*46, spread=26+i*18;
      foam(back,-spread,66-i*2,28,i%2?'#ffffff':'#c9f7ef');
      foam(back, spread,66-i*2,28,i%2?'#eafffb':'#ffffff');
      if (i<8) foam(back-16,Math.sin(i*5.1+g.t*7)*20,58-i*4,32-i*2,'#ffffff');
    }
    for (let i=0;i<6;i++) foam(232+i*24,(i%2?1:-1)*(50+i*11),32-i*3,19,'#ffffff');
  }
  // Foam follows the actual hull outline and yaw at the fixed waterline,
  // even at rest: the boat is unmistakably afloat, and the water is the road.
  addItem(x, y, () => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const outline=[[-228,58],[-180,82],[-110,92],[-20,94],[80,88],[165,72],[232,42],[286,8],
                   [232,-42],[165,-72],[80,-88],[-20,-94],[-110,-92],[-180,-82],[-228,-58]];
    for (const [grow,alpha,lw] of [[1.16,.95,7],[1.34,.45,5]]){
      const pts=outline.map(([lx,ly])=>proj(x+(lx*grow)*c-(ly*grow)*s,
                                             y+(lx*grow)*s+(ly*grow)*c, WATER_Z+5));
      if (pts.some(q=>!q)) continue;
      ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
      ctx.closePath(); ctx.strokeStyle='rgba(255,255,255,'+alpha+')';
      ctx.lineWidth=lw; ctx.lineJoin='round'; ctx.stroke(); ctx.lineJoin='miter'; }
  }, 0.05, 0);
  addItem(x, y, () => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const put = (lx, ly, z, w, d, h, col) =>
      drawBox(x + lx*c - ly*s, y + lx*s + ly*c, z, w, d, h, col, yaw);
    // Tapered hull: cross-sections narrow to a pointed bow and a raised
    // stern, sheer rising at both ends — a boat silhouette, not a barge.
    const secs=[[-215,86,86],[-175,118,74],[-120,140,64],[-55,150,58],[15,150,58],
                [85,140,62],[150,118,72],[205,86,88],[248,48,112],[278,18,142]];
    for(let i=0;i<secs.length-1;i++){
      const [lx,w2,top]=secs[i], [lx2,w3,top2]=secs[i+1];
      const mx=(lx+lx2)/2, len=lx2-lx+14, wid=(w2+w3)/2, tp=(top+top2)/2;
      put(mx,0,gz-34,len,wid*0.72,tp-8,'#241a2e');           // lower hull below the waterline
      put(mx,0,gz+tp-42,len,wid,42,'#8a5527');                // broad warm topsides above water
      put(mx,-wid/2+1,gz-8,len,9,13,'#ffffff'); put(mx,wid/2-1,gz-8,len,9,13,'#ffffff'); // bright waterline stripe
      put(mx,-wid/2+2,gz+tp-24,len,10,12,'#00a8b5'); put(mx,wid/2-2,gz+tp-24,len,10,12,'#00a8b5');
      put(mx,0,gz+tp-8,len,wid*0.82,10,'#e8dcc0');          // pale deck inset
      put(mx,-wid/2+4,gz+tp-2,len,13,15,'#ffd400');         // gold gunwale, follows taper
      put(mx, wid/2-4,gz+tp-2,len,13,15,'#ffd400');
    }
    put(286,0,gz+112,26,20,58,'#ffd400');                   // gold prow stem
    put(-222,0,gz+48,30,92,42,'#241a2e');                    // stern transom
    put(-190,0,gz+76,76,98,14,'#5b3423');                    // low stern deck where courier stands
    put(-238,0,gz+18,14,16,62,'#4a2c1c');                    // rudder behind the transom
    // water barrels amidships
    for (let i=0;i<3;i++){ put(28+i*40, 38, gz+60, 30, 30, 38, '#2a7fbf');
                           put(28+i*40, 38, gz+98, 20, 20, 9, '#bfe8ff'); }
    // Mast on the centreline, stepped through the deck, then a SMOOTH lateen
    // sail in the boat's own plane: tack lashed at the mast foot, peak above
    // and aft of the masthead, clew sheeted back to the stern deck.
    put(58, 0, gz+42, 17, 17, 342, '#5b3423');
    put(58, 0, gz+374, 24, 24, 18, '#ffd400');               // masthead cap
    const billow = Math.sin(g.t*2.2)*8 + Math.min(22, sp*0.04) + (g.wind?g.wind.boost*30:0);
    const T=[66,0,gz+104], P=[-104,0,gz+414], C=[-212,0,gz+158]; // tack, peak, clew
    const LP=(lx,ly,z)=>proj(x+lx*c-ly*s, y+lx*s+ly*c, z);
    const cloth=(a,b)=>{ // a = peak weight, b = clew weight, rest = tack
      const w=1-a-b, belly=Math.sin(Math.min(1,a*2.2)*Math.PI)*Math.sin(Math.min(1,b*2.2+0.15)*Math.PI);
      return LP(T[0]*w+P[0]*a+C[0]*b, T[1]*w+P[1]*a+C[1]*b + belly*(12+billow),
                T[2]*w+P[2]*a+C[2]*b - Math.sin(b*Math.PI)*16); };
    const N=18, grid=[];
    for(let i=0;i<=N;i++){ grid.push([]);
      for(let j=0;j<=N-i;j++) grid[i].push(cloth(i/N, j/N)); }
    const tri=(p1,p2,p3,fill)=>{ if([p1,p2,p3].some(q=>!q)) return;
      ctx.beginPath(); ctx.moveTo(p1[0],p1[1]); ctx.lineTo(p2[0],p2[1]); ctx.lineTo(p3[0],p3[1]);
      ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); };
    for(let i=0;i<N;i++) for(let j=0;j<N-i;j++){
      const a=(i+0.34)/N, b=(j+0.34)/N;
      const shadeF=0.78+0.38*Math.sin(Math.min(1,a*2.2)*Math.PI)+0.10*Math.sin(Math.min(1,b*2+0.2)*Math.PI);
      const base=(a>0.36&&a<0.47)?[255,243,214]:[217,4,41]; // cream band across the cloth
      const col=fogged([base[0]*shadeF*LIGHT,base[1]*shadeF*LIGHT,base[2]*shadeF*LIGHT],760);
      tri(grid[i][j],grid[i+1][j],grid[i][j+1],css(col,0.98));
      if(j<N-i-1) tri(grid[i+1][j],grid[i+1][j+1],grid[i][j+1],css(col,0.98));
    }
    // curved seams following the cloth
    ctx.strokeStyle='rgba(110,10,24,.28)'; ctx.lineWidth=1.4;
    for(const a of [0.22,0.42,0.62,0.82]){ ctx.beginPath();
      for(let j=0;j<=10;j++){ const q=cloth(a,(1-a)*j/10); if(!q) continue;
        j?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); } ctx.stroke(); }
    // yard (tack->peak) and foot (tack->clew) as smooth spars, dark outline
    const spar=(p1,p2,w2,col)=>{ if(!p1||!p2) return; ctx.strokeStyle=col; ctx.lineWidth=w2;
      ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(p1[0],p1[1]); ctx.lineTo(p2[0],p2[1]); ctx.stroke(); ctx.lineCap='butt'; };
    spar(cloth(0,0),cloth(1,0),6,'#4a2c1c'); spar(cloth(0,0),cloth(0,1),5,'#5b3423');
    spar(cloth(1,0),cloth(0,1),2.5,'rgba(110,10,24,.8)');
    // Rigging ties the cloth to the boat: forestay masthead->prow, backstay
    // masthead->stern, halyard masthead->peak, sheet clew->courier's hand.
    const rope=(p1,p2)=>spar(p1,p2,2.6,'rgba(36,26,46,.92)');
    rope(LP(58,0,gz+384), LP(282,0,gz+150));
    rope(LP(58,0,gz+384), LP(-228,0,gz+92));
    rope(LP(58,0,gz+384), cloth(1,0));
    rope(cloth(0,1), LP(-168,30,gz+104));
    rope(cloth(0,0), LP(58,0,gz+58));                        // tack lashing to mast foot
    // teal pennant streaming from the peak
    const pk=cloth(1,0), pn1=LP(-178,0,gz+420+Math.sin(g.t*7)*6), pn2=LP(-138,0,gz+398);
    tri(pk,pn1,pn2,'#00a8b5');
  }, 0.06, 0.38);
  if (g.mode === 'sail'){
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // courier stands tall on the stern deck, clear of the sail
    voxelPerson(x - 128*c + 18*s, y - 128*s - 18*c, 0.80, '#2b2fd6', g.t*2, yaw, true, true, gz+90, 'sail'); // hero on low stern deck, hand to sheet
  }
}
function buildPans(){
  const cols=['rgba(13,146,180,.16)','rgba(190,90,140,.13)','rgba(20,140,170,.16)','rgba(10,120,160,.16)','rgba(30,160,180,.13)'];
  for (const pn of pans){
    if (Math.hypot(pn.x-CAM.body.x, pn.y-CAM.body.y) > 2400) continue;
    if (roadDist(pn.x,pn.y) < 170) continue; // pans live off-road, inviting detours
    addItem(pn.x, pn.y, () => {
      const gz=groundH(pn.x,pn.y), r=85+pn.r*130;
      groundQuad(pn.x,pn.y,pn.a,r*1.7,r*1.05,gz+34,cols[Math.floor(pn.r*5)%5]);
      if (Math.hypot(pn.x-CAM.x,pn.y-CAM.y)>920){ drawBox(pn.x+r*0.5,pn.y,gz+34,16,16,32,'#9fd8d2',pn.a);
      drawBox(pn.x-r*0.45,pn.y+30,gz+34,12,12,24,'#cfeef2',pn.a); }
    });
  }
}
function buildSaltTexture(){
  // salt-polygon cracks + sparkle + drifting cloud shadows: detail that lives
  // away from the road and the actors, so contrast is never spent on clutter.
  for (const cr of cracks){
    if (Math.hypot(cr.x-CAM.body.x, cr.y-CAM.body.y) > 2300) continue;
    if (Math.hypot(cr.x-CAM.body.x, cr.y-CAM.body.y) < 1020) continue;
    if (cr.r < 0.45) continue;
    if (roadDist(cr.x,cr.y) < 175) continue;
    addItem(cr.x, cr.y, () => {
      const gz=groundH(cr.x,cr.y), r=44+cr.r*66, pts=[];
      for(let i=0;i<6;i++){ const a=cr.a+i/6*Math.PI*2;
        pts.push(proj(cr.x+Math.cos(a)*r, cr.y+Math.sin(a)*r*0.82, gz+34)); }
      if (pts.some(q=>!q)) return;
      ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));
      ctx.closePath(); ctx.strokeStyle='rgba(255,255,255,.26)'; ctx.lineWidth=2.4; ctx.stroke();
      ctx.strokeStyle='rgba(169,242,232,.5)'; ctx.lineWidth=1.4; ctx.stroke();
      const q=proj(cr.x,cr.y,gz+40);
      if (q){ ctx.fillStyle='rgba(255,255,255,.9)';
        ctx.beginPath(); ctx.arc(q[0],q[1],2.4,0,7); ctx.fill(); }
    });
  }
  for (let i=0;i<7;i++){
    const cx=((i*977+g.t*16)%(WORLD.w+900))-450, cy=(i*613+420)%WORLD.h;
    if (Math.hypot(cx-CAM.body.x,cy-CAM.body.y)>2600) continue;
    if (Math.hypot(cx-CAM.body.x,cy-CAM.body.y)<620) continue;
    addItem(cx,cy,()=>{ const q=proj(cx,cy,groundH(cx,cy)+30); if(!q) return;
      const sc=CAM.focal/q[2];
      ctx.beginPath(); ctx.ellipse(q[0],q[1],330*sc,92*sc,0.25,0,7);
      ctx.fillStyle='rgba(4,55,82,.13)'; ctx.fill(); });
  }
}

function buildBiomes(){
  const nearRoad=(x,y,d)=>roadDist(x,y)<d;
  const nearMark=(x,y,d)=>LANDMARKS.some(l=>Math.hypot(x-l.x,y-l.y)<d);
  for (const pl of pools){ // mineral pools: teal brine discs with white salt rims
    const pd=Math.hypot(pl.x-CAM.body.x,pl.y-CAM.body.y); if (pd>2050||pd<760||Math.hypot(pl.x-CAM.x,pl.y-CAM.y)<780||nearRoad(pl.x,pl.y,240)||nearMark(pl.x,pl.y,430)) continue;
    addItem(pl.x,pl.y,()=>{ const gz=groundH(pl.x,pl.y), r=80+pl.r*105;
      const q=proj(pl.x,pl.y,gz+34); if(!q) return; const sc=CAM.focal/q[2];
      ctx.beginPath(); ctx.ellipse(q[0],q[1],r*sc,r*0.30*sc,0,0,7);
      ctx.fillStyle='rgba(238,194,122,.85)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(q[0],q[1],r*0.86*sc,r*0.25*sc,0,0,7);
      ctx.fillStyle=pl.r>0.5?'rgba(8,120,155,.65)':'rgba(10,140,165,.6)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(q[0]-r*0.25*sc,q[1]-4*sc,r*0.34*sc,r*0.09*sc,0,0,7);
      ctx.fillStyle='rgba(90,200,215,.7)'; ctx.fill();
      drawBox(pl.x+r*0.7,pl.y,gz+30,18,18,64,'#9fd8d2',pl.a);
      drawBox(pl.x-r*0.65,pl.y+24,gz+30,13,13,44,'#cfeef2',pl.a); });
  }
  for (const ru of ruins){ // drowned-city ruins: broken pillars and fallen lintels
    const rud=Math.hypot(ru.x-CAM.body.x,ru.y-CAM.body.y); if (rud>1950||rud<1500||Math.hypot(ru.x-CAM.x,ru.y-CAM.y)<820||nearRoad(ru.x,ru.y,430)||nearMark(ru.x,ru.y,460)) continue;
    addItem(ru.x,ru.y,()=>{ const gz=groundH(ru.x,ru.y), c=Math.cos(ru.a), sn=Math.sin(ru.a);
      const put=(lx,ly,z,w,d,h,col)=>drawBox(ru.x+lx*c-ly*sn,ru.y+lx*sn+ly*c,z,w,d,h,col,ru.a);
      put(0,0,gz,150,120,26,'#7fa8a8');
      const heights=[98,60,128,42];
      heights.forEach((hh,i)=>{ const lx=-56+(i%2)*112, ly=-38+Math.floor(i/2)*76;
        put(lx,ly,gz+24,34,34,hh,i%2?'#d8e8dd':'#a8c8c0');
        put(lx,ly,gz+24+hh,46,46,18,'#b6543f'); });
      if (ru.r>0.42) put(0,-38,gz+150,170,40,26,'#d8e8dd');       // surviving lintel
      put(96,66,gz+24,120,34,28,'#7fa8a8');                        // fallen beam
      put(-104,74,gz+24,44,44,40,'#a8c8c0'); },0.8,0.35);
  }
  for (const sh of shrubs){ // salt vegetation: teal coral shrubs with rose tips
    const shd=Math.hypot(sh.x-CAM.body.x,sh.y-CAM.body.y); if (shd>1450||shd<560||Math.hypot(sh.x-CAM.x,sh.y-CAM.y)<1060||nearRoad(sh.x,sh.y,120)) continue;
    addItem(sh.x,sh.y,()=>{ const gz=groundH(sh.x,sh.y), s=0.55+sh.r*0.6;
      for(let i=0;i<5;i++){ const a=sh.a+i/5*Math.PI*2;
        drawBox(sh.x+Math.cos(a)*26*s,sh.y+Math.sin(a)*26*s,gz,15*s,15*s,(44+(i%3)*20)*s,i%2?'#0e7c66':'#14a37e',a);
        drawBox(sh.x+Math.cos(a)*34*s,sh.y+Math.sin(a)*34*s,gz+(44+(i%3)*20)*s,13*s,13*s,13*s,'#e75480',a); }
      drawBox(sh.x,sh.y,gz,20*s,20*s,58*s,'#0a5f52',sh.a); });
  }
  for (const rg of ridgeSpines){ // elongated salt ridge spines, mauve and amber
    if (Math.hypot(rg.x-CAM.body.x,rg.y-CAM.body.y)>2150||Math.hypot(rg.x-CAM.body.x,rg.y-CAM.body.y)<1350||Math.hypot(rg.x-CAM.x,rg.y-CAM.y)<900||nearRoad(rg.x,rg.y,260)||nearMark(rg.x,rg.y,500)) continue;
    addItem(rg.x,rg.y,()=>{ const c=Math.cos(rg.a), sn=Math.sin(rg.a);
      for(let i=-3;i<=3;i++){ const lx=i*105, hh=44+(3-Math.abs(i))*36+rg.r*30;
        const px=rg.x+lx*c, py=rg.y+lx*sn;
        drawBox(px,py,groundH(px,py),118,150-Math.abs(i)*14,hh,rg.r>0.5?'#8fd0c8':'#69b8b0',rg.a);
        drawBox(px,py,groundH(px,py)+hh,70,84-Math.abs(i)*8,26,'#eafbf4',rg.a); } },0.9,0.25);
  }
}
function buildDecor(){
  const nearShore=(x,y)=>roadDist(x,y)<190 || LANDMARKS.some(l=>Math.hypot(x-l.x,y-l.y)<430);
  for (const c of crystals){
    if (!nearShore(c.x,c.y)) continue;
    if (Math.hypot(c.x-CAM.body.x, c.y-CAM.body.y) > 2100) continue;
    if (Math.hypot(c.x-CAM.x, c.y-CAM.y) < 1060) continue;
    addItem(c.x, c.y, () => {
      const gz = groundH(c.x,c.y), s = 5+c.r*7;
      drawBox(c.x, c.y, gz, s, s, s*1.5, '#7fb8c4', c.a);
      drawBox(c.x, c.y, gz+s*1.5, s*0.62, s*0.62, s*1.1, '#cfeef2', c.a);
      drawBox(c.x, c.y, gz+s*2.6, s*0.34, s*0.34, s*0.8, '#cfeef2', c.a);
    });
  }
  for (const t of tufts){
    if (!nearShore(t.x,t.y)) continue;
    if (Math.hypot(t.x-CAM.body.x, t.y-CAM.body.y) > 1500) continue;
    if (Math.hypot(t.x-CAM.x, t.y-CAM.y) < 780) continue;
    addItem(t.x, t.y, () => {
      const gz = groundH(t.x,t.y);
      for (let i=0;i<3;i++)
        drawBox(t.x+(i-1)*13, t.y+(i%2)*10, gz, 11, 11, 30+t.r*26, i%2 ? '#0e7c66' : '#14a37e');
    });
  }
  for (const rk of rocks){
    if (!nearShore(rk.x,rk.y)) continue;
    if (Math.hypot(rk.x-CAM.body.x, rk.y-CAM.body.y) > 1900) continue;
    if (Math.hypot(rk.x-CAM.x, rk.y-CAM.y) < 820) continue;
    addItem(rk.x, rk.y, () => { const gz=groundH(rk.x,rk.y), s=16+rk.r*30;
      drawBox(rk.x,rk.y,gz,s*1.5,s,s*0.8,rk.r>0.5?'#8fb8b2':'#6fa8a2',rk.a); });
  }
  for (const r of g.rosesAt){
    if (r.taken || Math.hypot(r.x-CAM.x, r.y-CAM.y) < 1180) continue;
    addItem(r.x, r.y, () => {
      const gz = groundH(r.x,r.y), bob = Math.sin(g.t*3+r.a)*6;
      drawBox(r.x, r.y, gz, 12, 12, 34, '#1e8f6e');
      for (let i=0;i<5;i++){ const a = i/5*Math.PI*2+g.t*0.4;
        drawBox(r.x+Math.cos(a)*20, r.y+Math.sin(a)*20, gz+38+bob, 20, 20, 16, '#e75480'); }
      drawBox(r.x, r.y, gz+52+bob, 16, 16, 14, '#ffd166');
    });
  }
}
function buildRoadPosts(){
  for (const [a,b] of ROADS){ const pts=roadPoints(a,b);
   for (let seg=0; seg<pts.length-1; seg++){ const A=pts[seg], B=pts[seg+1];
    const d=Math.hypot(B.x-A.x,B.y-A.y), yaw=Math.atan2(B.y-A.y,B.x-A.x), n=Math.floor(d/330);
    for(let i=1;i<n;i++){ const x=A.x+(B.x-A.x)*i/n, y=A.y+(B.y-A.y)*i/n;
      if (Math.hypot(x-CAM.body.x,y-CAM.body.y)>2300) continue;
      if (Math.hypot(x-CAM.x,y-CAM.y)<1160) continue;
      if (Math.hypot(x-CAM.body.x,y-CAM.body.y)<760) continue;
      const px=x-Math.sin(yaw)*86, py=y+Math.cos(yaw)*86; // beside the road
      addItem(px,py,()=>{ const gz=groundH(px,py);
        drawBox(px,py,gz,15,15,94,'#6e4026');
        // two arrow boards: teal toward B, cream back toward A
        drawBox(px+Math.cos(yaw)*34,py+Math.sin(yaw)*34,gz+68,74,10,26,'#177e89',yaw);
        drawBox(px+Math.cos(yaw)*78,py+Math.sin(yaw)*78,gz+68,26,26,26,'#2ee6d6',yaw+Math.PI/4);
        drawBox(px-Math.cos(yaw)*34,py-Math.sin(yaw)*34,gz+40,74,10,26,'#f2dfc2',yaw);
        drawBox(px-Math.cos(yaw)*78,py-Math.sin(yaw)*78,gz+40,26,26,26,'#c73e2e',yaw+Math.PI/4);
      }); } }
   }
}
function drawRoute3D(){
  const p = objectivePoint(g); if (!p) return;
  const body = CAM.body;
  // dashed teal route cubes hugging the ground toward the objective
  // (route markers themselves are drawn as a projected overlay after the scene,
  //  so big terrain cells can never painter-cover them)
  // golden beacon pillar over the objective, visible across the salt
  addItem(p.x, p.y, () => {
    const gz = groundH(p.x,p.y);
    // continuous beam is drawn as a screen-space gradient in drawRouteOverlay
    const q=proj(p.x,p.y,gz+26);
    if (q){ const sc=CAM.focal/q[2], pulse=1+Math.sin(g.t*3.4)*0.14;
      ctx.beginPath(); ctx.ellipse(q[0],q[1],150*sc*pulse,52*sc*pulse,0,0,7);
      ctx.strokeStyle='rgba(255,209,102,.95)'; ctx.lineWidth=5; ctx.stroke(); }
  });
  if (g.marker){
    const m = g.marker;
    addItem(m.x, m.y, () => {
      const gz = groundH(m.x,m.y);
      drawBox(m.x, m.y, gz, 16, 16, 130, '#c73e2e');
      drawBox(m.x+34, m.y, gz+104, 56, 8, 30, '#e2574c');
    });
  }
}

function drawRouteOverlay(){
  const p = objectivePoint(g); if (!p || g.mapOpen) return;
  const b0=proj(p.x,p.y,groundH(p.x,p.y)+330), b1=proj(p.x,p.y,groundH(p.x,p.y)+980);
  if (b0&&b1){ const gr=ctx.createLinearGradient(b0[0],b0[1],b1[0],b1[1]);
    gr.addColorStop(0,'rgba(255,209,102,.2)'); gr.addColorStop(1,'rgba(255,209,102,0)');
    ctx.strokeStyle=gr; ctx.lineWidth=Math.max(4,Math.min(10,7000/b0[2]));
    ctx.beginPath(); ctx.moveTo(b0[0],b0[1]); ctx.lineTo(b1[0],b1[1]); ctx.stroke(); }
  const body = CAM.body;
  // Chevrons follow the water: if the straight line would cross the whale
  // island, the route bends through the south channel waypoint instead.
  let crosses=false;
  for (let i=1;i<24;i++){ const t=i/24;
    if (whaleNorm(body.x+(p.x-body.x)*t, body.y+(p.y-body.y)*t) < 1.18){ crosses=true; break; } }
  const legs = crosses ? [body, WHALE_CHANNEL, p] : [body, p];
  const pts = [];
  for (let seg=0; seg<legs.length-1; seg++){
    const A=legs[seg], B=legs[seg+1];
    const d = Math.hypot(B.x-A.x, B.y-A.y), steps = Math.min(22, Math.max(6, Math.floor(d/130)));
    for (let i=(seg?0:1);i<steps;i++){
      const t = i/steps, x = A.x+(B.x-A.x)*t, y = A.y+(B.y-A.y)*t;
      const q = proj(x, y, WATER_Z+54); // chevrons float on the brine surface
      if (q && q[0]>30 && q[0]<W-30 && q[1]>60 && q[1]<H-40) pts.push(q);
    }
  }
  // no drawn line on the water: sparse gold chevrons float on the brine only
  pts.forEach((q,i)=>{
    if (i%2 || i===pts.length-1) return;
    const n=pts[i+1], ang=Math.atan2(n[1]-q[1],n[0]-q[0]);
    const r = Math.max(8, Math.min(17, 9000/q[2]));
    const P=(a,rr)=>[q[0]+Math.cos(a)*rr,q[1]+Math.sin(a)*rr];
    const tip=P(ang,r*1.25), l=P(ang+2.5,r), rr2=P(ang-2.5,r), m=P(ang+Math.PI,r*0.42);
    ctx.beginPath(); ctx.moveTo(l[0],l[1]); ctx.lineTo(tip[0],tip[1]); ctx.lineTo(rr2[0],rr2[1]);
    ctx.lineTo(m[0],m[1]); ctx.closePath();
    ctx.fillStyle='#ffd166'; ctx.fill();
    ctx.strokeStyle='#ffffff'; ctx.lineWidth=2.5; ctx.stroke();
  });
}
function buildStormWall(wallX, alpha){
  // A rolling wall of white salt dust, built in translucent layers: the boat,
  // lighthouse and brine stay visible through it instead of half the frame
  // turning into opaque grey cubes. Lower and narrower than the old wall,
  // with gaps between columns so the sea shows through in slots.
  for (let i=0;i<30;i++){
    const y = CAM.body.y - 1700 + i*118;
    const x = wallX + Math.sin(i*3.1+g.t*2)*30 + (i%3)*18;
    addItem(x, y, () => {
      const cols=['#ffffff','#eef2f4','#d9e2e8','#fbf6e8'];
      for (let j=0;j<5;j++){
        const wob=Math.sin(i*5.3+j*2.1+g.t*3)*22;
        drawBox(x+wob, y+(j%2)*30-15, j*50, 168-j*18, 112, 54, cols[(i+j)%4], 0, alpha*(0.30-j*0.026));
      }
      drawBox(x+92, y, 8, 92, 112, 40, '#7d7462', 0, alpha*0.30); // grey dust foot rolling ahead: the shadow that makes white read
      drawBox(x+20, y, 224, 118, 116, 44, '#ffffff', 0, alpha*0.28);   // blown crest
      const cq = proj(x+40, y, 300); // rolling dust cloud crowning the wall
      if (cq){ const sc = CAM.focal/cq[2];
        for (const [ox,oy,r] of [[-58,8,78],[0,-20,102],[66,6,74]]){
          ctx.beginPath(); ctx.ellipse(cq[0]+ox*sc, cq[1]+oy*sc, r*sc, r*0.52*sc, 0, 0, 7);
          ctx.fillStyle = 'rgba(248,250,252,.22)'; ctx.fill(); }
        ctx.beginPath(); ctx.ellipse(cq[0], cq[1]+28*sc, 122*sc, 28*sc, 0, 0, 7);
        ctx.fillStyle = 'rgba(140,152,168,.14)'; ctx.fill(); }
    }, 0.25, 0);
  }
}
function drawStormOverlay(){
  if (g.storm.phase === 'warning'){
    for (let i=0;i<30;i++){ const x=(i*173+g.t*420)%W, y=(i*97)%H;
      ctx.strokeStyle='rgba(255,255,255,.4)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+34,y+5); ctx.stroke(); }
    return;
  }
  const veil=ctx.createLinearGradient(0,H*0.35,0,H);
  veil.addColorStop(0,'rgba(240,238,230,0)'); veil.addColorStop(1,'rgba(226,220,202,.34)');
  ctx.fillStyle=veil; ctx.fillRect(0,0,W,H);
  for (let i=0;i<170;i++){ const px=(i*211+g.t*760)%W, py=(i*83+g.t*60)%H;
    ctx.strokeStyle='rgba(235,230,218,.8)'; ctx.lineWidth=2.6;
    ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(px+52,py+9); ctx.stroke(); }
}
function drawLabels(){
  const placed=[]; const obj=objectivePoint(g);
  const order=[...LANDMARKS].sort((a,b)=>(b===obj)-(a===obj));
  for (const l of order){
    const d = Math.hypot(l.x-CAM.body.x, l.y-CAM.body.y);
    if (d > 500 && l!==obj) continue;
    const q = proj(l.x, l.y, groundH(l.x,l.y) + (l.kind==='tower'||l.kind==='light' ? 660 : l.kind==='water' ? 470 : 350));
    if (!q || q[0] < 90 || q[0] > W-90 || q[1] < 70 || q[1] > H-60) continue;
    ctx.font = '700 20px Georgia,serif';
    const tw = ctx.measureText(l===obj ? '▸ '+l.name+' · '+Math.round(d/10)+' m' : l.name).width;
    let ly=l===obj?Math.max(q[1],198):q[1]; // objective pill never collides with compass/trim meter
    for (const pl of placed) if (Math.abs(pl.x-q[0])<(pl.w+tw)/2+16 && Math.abs(pl.y-ly)<38) ly=pl.y-40;
    placed.push({x:q[0],y:ly,w:tw});
    ctx.fillStyle = l===obj ? 'rgba(176,50,36,.94)' : 'rgba(250,238,206,.92)';
    rr(q[0]-tw/2-12, ly-16, tw+24, 31, 15); ctx.fill();
    if (l===obj){ ctx.strokeStyle='#ffd166'; ctx.lineWidth=2; ctx.stroke(); }
    const label = l===obj ? '▸ '+l.name+' · '+Math.round(d/10)+' m' : l.name;
    text(label, q[0], ly+6, 20, l===obj ? '#fff3d6' : '#4a2c1c', 'center');
  }
  const colors = ['#8a6d4f','#6b7f6e','#7a6a8c','#96604f','#5f748c'];
  NPCS.forEach((n,i) => {
    const l = landmark(n.at), x = l.x+n.dx, y = l.y+n.dy;
    if (Math.hypot(x-CAM.body.x, y-CAM.body.y) > 380) return;
    const q = proj(x, y, groundH(x,y)+185);
    if (!q || q[0]<70 || q[0]>W-70) return;
    ctx.font = '700 15px Georgia,serif';
    const tw = ctx.measureText(n.name).width;
    if (placed.some(pl=>Math.abs(pl.x-q[0])<(pl.w+tw)/2+12 && Math.abs(pl.y-q[1])<36)) return;
    ctx.fillStyle = 'rgba(250,238,206,.9)'; rr(q[0]-tw/2-8, q[1]-13, tw+16, 24, 12); ctx.fill(); ctx.strokeStyle='rgba(110,64,38,.8)'; ctx.lineWidth=1.4; ctx.stroke();
    text(n.name, q[0], q[1]+4, 15, '#4a2c1c', 'center');
  });
}
// ---------- 2D overlay helpers / HUD / map (kept from the proven build) ----------
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function ellipse(x,y,rx,ry,fill){ ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,7); ctx.fillStyle=fill; ctx.fill(); }
function text(s,x,y,size,color,align,weight){ ctx.font=(weight||700)+' '+size+'px Georgia,serif';
  ctx.textAlign=align||'left'; ctx.fillStyle=color; ctx.fillText(s,x,y); }
function otext(s,x,y,size,color,align,weight){ // text that reads with no panel behind it
  ctx.font=(weight||700)+' '+size+'px Georgia,serif'; ctx.textAlign=align||'left';
  ctx.lineJoin='round'; ctx.strokeStyle='rgba(23,18,43,.88)'; ctx.lineWidth=Math.max(3,size/4.2);
  ctx.strokeText(s,x,y); ctx.fillStyle=color; ctx.fillText(s,x,y); }
function wrapText(str,x,y,maxW,size,color,lh){
  ctx.font='400 '+size+'px Georgia,serif'; ctx.textAlign='left'; ctx.fillStyle=color;
  let line='', yy=y;
  for (const w of str.split(' ')){
    if (ctx.measureText(line+w).width>maxW && line){ ctx.fillText(line,x,yy); yy+=lh; line=''; }
    line+=w+' '; }
  if (line) ctx.fillText(line,x,yy);
  return yy; }
function panel(x,y,w,h,alpha){ // alpha<1: world breathes through, text stays ink-dark
  alpha = alpha===undefined?0.96:alpha;
  // courier's parchment nailed to a salt-wood board: shadow, parchment, wood rim,
  // teal stitch line and brass rivets, so the HUD belongs to the salt world.
  ctx.fillStyle='rgba(74,44,28,.38)'; rr(x+4,y+6,w,h,14); ctx.fill();
  const gr=ctx.createLinearGradient(x,y,x,y+h);
  gr.addColorStop(0,'rgba(250,238,206,'+alpha+')'); gr.addColorStop(0.55,'rgba(244,222,176,'+alpha+')');
  gr.addColorStop(1,'rgba(232,201,148,'+alpha+')');
  ctx.fillStyle=gr; rr(x,y,w,h,14); ctx.fill();
  ctx.strokeStyle='#6e4026'; ctx.lineWidth=4; ctx.stroke();
  ctx.strokeStyle='rgba(20,125,140,.75)'; ctx.lineWidth=1.6; ctx.setLineDash([7,5]);
  rr(x+7,y+7,w-14,h-14,10); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle='#c98a3c';
  for (const [rx,ry] of [[x+13,y+13],[x+w-13,y+13],[x+13,y+h-13],[x+w-13,y+h-13]]){
    ctx.beginPath(); ctx.arc(rx,ry,3.4,0,7); ctx.fill(); }
}
function iconJar(x,y,s,fill){ // water jar
  ctx.fillStyle=fill||'#2a7fbf'; rr(x-8*s,y-9*s,16*s,19*s,6*s); ctx.fill();
  ctx.fillStyle='#bfe8ff'; rr(x-5*s,y-14*s,10*s,6*s,3*s); ctx.fill();
  ctx.strokeStyle='#6e4026'; ctx.lineWidth=1.6*s; rr(x-8*s,y-9*s,16*s,19*s,6*s); ctx.stroke(); }
function iconBoat(x,y,s){ // red lateen sail over a hull
  ctx.beginPath(); ctx.moveTo(x-4*s,y-15*s); ctx.lineTo(x+13*s,y+6*s); ctx.lineTo(x-9*s,y+6*s); ctx.closePath();
  ctx.fillStyle='#c73e2e'; ctx.fill(); ctx.strokeStyle='#6e4026'; ctx.lineWidth=1.5*s; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x-15*s,y+9*s); ctx.lineTo(x+15*s,y+9*s); ctx.lineTo(x+9*s,y+15*s); ctx.lineTo(x-9*s,y+15*s); ctx.closePath();
  ctx.fillStyle='#6e4026'; ctx.fill(); }
function iconCompass(x,y,s){ // brass compass rose
  ctx.beginPath(); ctx.arc(x,y,13*s,0,7); ctx.fillStyle='#f7e8ca'; ctx.fill();
  ctx.strokeStyle='#c98a3c'; ctx.lineWidth=2.4*s; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x,y-11*s); ctx.lineTo(x+4*s,y); ctx.lineTo(x,y+11*s); ctx.lineTo(x-4*s,y); ctx.closePath();
  ctx.fillStyle='#c73e2e'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x-11*s,y); ctx.lineTo(x,y-4*s); ctx.lineTo(x+11*s,y); ctx.lineTo(x,y+4*s); ctx.closePath();
  ctx.fillStyle='#147d8c'; ctx.fill(); }
function iconStorm(x,y,s,calm){ // sun disc or salt-dust swirl
  if (calm){ ctx.beginPath(); ctx.arc(x,y,8*s,0,7); ctx.fillStyle='#e8a33c'; ctx.fill();
    ctx.strokeStyle='#c98a3c'; ctx.lineWidth=2*s;
    for(let i=0;i<8;i++){ const a=i/8*Math.PI*2;
      ctx.beginPath(); ctx.moveTo(x+Math.cos(a)*11*s,y+Math.sin(a)*11*s);
      ctx.lineTo(x+Math.cos(a)*16*s,y+Math.sin(a)*16*s); ctx.stroke(); } return; }
  ctx.strokeStyle='#a85a38'; ctx.lineWidth=3*s; ctx.lineCap='round';
  for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(x,y-6*s+i*8*s,12*s-i*2.5*s,Math.PI*0.15,Math.PI*1.25); ctx.stroke(); }
  ctx.lineCap='butt'; }
function drawMinimap(body,p){
  // A true local minimap, the way players expect one: the courier is always
  // the arrow in the centre and the chart scrolls around them, showing only
  // the water, islands and causeway nearby. The whole-world chart is the
  // M full map, not this. An objective beyond range becomes a gold marker
  // pinned to the edge in its direction.
  const ink='#4a2c1c', red='#b03224';
  panel(1100,12,166,148); // solid, unlike the translucent panels
  text('MINIMAP · NEARBY',1112,32,10.5,red);
  text('N ↑',1252,32,11.5,red,'right');
  const mx=1110,my=38,mw=146,mh=96;
  const VIEW_W=1550, s=mw/VIEW_W; // world units across the minimap
  const cx=mx+mw/2, cy=my+mh/2;
  const X=v=>cx+(v-body.x)*s, Y=v=>cy+(v-body.y)*s;
  const near=(x,y,pad)=>Math.abs(x-body.x)<VIEW_W/2+(pad||0) &&
                         Math.abs(y-body.y)<mh/s/2+(pad||0);
  const grad=ctx.createLinearGradient(mx,my,mx+mw,my+mh);
  grad.addColorStop(0,'#0d8cab'); grad.addColorStop(.55,'#087b9d'); grad.addColorStop(1,'#065a7d');
  ctx.fillStyle=grad; rr(mx,my,mw,mh,10); ctx.fill();
  ctx.save(); rr(mx,my,mw,mh,10); ctx.clip();
  // beyond the edge of the world the brine darkens
  ctx.beginPath(); ctx.rect(mx,my,mw,mh);
  ctx.rect(X(0),Y(0),WORLD.w*s,WORLD.h*s);
  ctx.fillStyle='rgba(8,32,52,.55)'; ctx.fill('evenodd');
  // faint chart grid every 400 world units, so movement reads as travel
  ctx.strokeStyle='rgba(224,242,254,.14)'; ctx.lineWidth=1;
  for (let gx=Math.floor((body.x-VIEW_W/2)/400)*400; gx<body.x+VIEW_W/2; gx+=400){
    ctx.beginPath(); ctx.moveTo(X(gx),my); ctx.lineTo(X(gx),my+mh); ctx.stroke(); }
  for (let gy=Math.floor((body.y-mh/s/2)/400)*400; gy<body.y+mh/s/2; gy+=400){
    ctx.beginPath(); ctx.moveTo(mx,Y(gy)); ctx.lineTo(mx+mw,Y(gy)); ctx.stroke(); }
  // brine blooms, algae and pale shoals near the courier
  for (const [x,y,rx,ry,c] of [[900,1500,340,150,'rgba(244,114,182,.35)'],[2500,900,420,170,'rgba(94,234,212,.28)'],
      [3300,1800,480,190,'rgba(244,114,182,.26)'],[1500,2600,400,150,'rgba(167,243,208,.30)'],
      [3900,2600,360,140,'rgba(254,240,138,.24)'],[600,900,300,130,'rgba(94,234,212,.24)'],
      [2100,1500,300,120,'rgba(94,234,212,.22)'],[1200,2100,280,110,'rgba(244,114,182,.22)']]){
    if (!near(x,y,rx)) continue;
    ctx.beginPath(); ctx.ellipse(X(x),Y(y),rx*s,ry*s,-.35,0,7); ctx.fillStyle=c; ctx.fill(); }
  for (const pn of pans){ if (!near(pn.x,pn.y,80)) continue;
    ctx.beginPath(); ctx.ellipse(X(pn.x),Y(pn.y),(30+pn.r*46)*s,(16+pn.r*22)*s,pn.a,0,7);
    ctx.fillStyle=pn.r<.33?'rgba(244,114,182,.30)':pn.r<.66?'rgba(94,234,212,.26)':'rgba(254,240,138,.24)';
    ctx.fill(); }
  // wave marks on a world grid, scrolling with the courier
  ctx.strokeStyle='rgba(224,242,254,.4)'; ctx.lineWidth=1.4;
  for (let gx=Math.floor((body.x-VIEW_W/2)/270)*270; gx<body.x+VIEW_W/2; gx+=270)
    for (let gy=Math.floor((body.y-mh/s/2)/270)*270; gy<body.y+mh/s/2; gy+=270){
      const hsh=Math.abs(Math.sin(gx*12.9898+gy*78.233)*43758.5453)%1;
      if (hsh<.45) continue;
      ctx.beginPath(); ctx.arc(X(gx+hsh*120),Y(gy+hsh*90),6+hsh*5,Math.PI*1.08,Math.PI*1.72); ctx.stroke(); }
  // salt islands near the courier: foam ring, white salt, tinted heart
  for (const l of LANDMARKS){ if (!near(l.x,l.y,380)) continue;
    const x=X(l.x),y=Y(l.y);
    ctx.beginPath(); ctx.ellipse(x,y,335*s,228*s,0,0,7);
    ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=3.5; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x,y,305*s,202*s,0,0,7); ctx.fillStyle='#f2d492'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x,y,195*s,126*s,0,0,7);
    ctx.fillStyle=l.kind==='water'?'rgba(0,194,216,.85)':l.kind==='dunes'?'rgba(245,197,107,.9)':'rgba(238,214,170,.95)';
    ctx.fill(); }
  // buoy lines on open water: dotted, never a road surface
  ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=2.4; ctx.setLineDash([2,7]);
  ctx.lineCap='round'; ctx.beginPath();
  for (const [ra,rb] of ROADS){ const pts=roadPoints(ra,rb);
    pts.forEach((pt,i)=> i?ctx.lineTo(X(pt.x),Y(pt.y)):ctx.moveTo(X(pt.x),Y(pt.y))); }
  ctx.stroke(); ctx.setLineDash([]); ctx.lineCap='butt';
  // whale ribs rising from the water, when they are nearby
  if (near(WHALE.x,WHALE.y,320)){ ctx.strokeStyle='rgba(255,250,240,.95)'; ctx.lineWidth=2.6;
    for (let i=-3;i<=3;i++){ ctx.beginPath();
      ctx.arc(X(WHALE.x)+i*13,Y(WHALE.y)+6,11-Math.abs(i)*1.7,Math.PI*1.05,Math.PI*1.95); ctx.stroke(); } }
  // salt roses waiting nearby
  for (const r of g.rosesAt){ if (r.taken||!near(r.x,r.y,20)) continue;
    ctx.beginPath(); ctx.arc(X(r.x),Y(r.y),3.4,0,7); ctx.fillStyle='#f472b6'; ctx.fill();
    ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.2; ctx.stroke(); }
  // the boat, when the courier is ashore and it is in range
  if (g.mode==='walk' && near(g.boat.x,g.boat.y,30)) iconBoat(X(g.boat.x),Y(g.boat.y),0.62);
  // gold route from the courier toward the objective, to the edge if needed
  let edge=null;
  if (p){ const ox=X(p.x), oy=Y(p.y);
    const ex=Math.max(mx+18,Math.min(mx+mw-18,ox)), ey=Math.max(my+18,Math.min(my+mh-18,oy));
    if (ox<mx||ox>mx+mw||oy<my||oy>my+mh) edge={x:ex,y:ey,ang:Math.atan2(oy-cy,ox-cx)};
    ctx.strokeStyle='#f59e0b'; ctx.lineWidth=3.4; ctx.setLineDash([7,5]); ctx.beginPath();
    ctx.moveTo(cx,cy); ctx.lineTo(edge?edge.x:ox,edge?edge.y:oy); ctx.stroke(); ctx.setLineDash([]); }
  // landmark icons for landmarks actually in range, with short names
  const glyph={town:'⌂',water:'≈',tower:'♜',dunes:'▲',gate:'∩',light:'✦'};
  const short={port:'Port',oasis:'Oasis',spire:'Saltspire',chapel:'Chapel',
               dunes:'Dunes',well:'Well',gate:'Gate',light:'Lighthouse'};
  for (const l of LANDMARKS){ const x=X(l.x),y=Y(l.y);
    if (edge&&l===p) continue;
    if (x<mx-12||x>mx+mw+12||y<my-12||y>my+mh+12) continue; // near-edge icons clip, not vanish
    if (p&&l===p){ ctx.beginPath(); ctx.arc(x,y,15+Math.sin(g.t*3.4)*1.8,0,7);
      ctx.strokeStyle='#e8a33c'; ctx.lineWidth=3.4; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(x,y,10.5,0,7); ctx.fillStyle=l.color; ctx.fill();
    ctx.strokeStyle='rgba(43,27,42,.9)'; ctx.lineWidth=1.8; ctx.stroke();
    text(glyph[l.kind]||'•',x,y+5,13,'#ffffff','center');
    ctx.font='700 10.5px Georgia,serif';
    const tw=ctx.measureText(short[l.id]).width;
    const lx=Math.max(mx+tw/2+4,Math.min(mx+mw-tw/2-4,x));
    const ly=y>my+mh-30?y-17:y+23;
    ctx.fillStyle='rgba(255,250,240,.88)'; rr(lx-tw/2-5,ly-10,tw+10,14,7); ctx.fill();
    text(short[l.id],lx,ly+1,10.5,ink,'center'); }
  // objective beyond range: gold diamond pinned to the edge, pointing onward
  if (edge&&p){ const {x,y,ang}=edge;
    ctx.save(); ctx.translate(x,y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(13,0); ctx.lineTo(4,-6); ctx.lineTo(4,6); ctx.closePath();
    ctx.fillStyle='#e8a33c'; ctx.fill(); ctx.strokeStyle='#6e4026'; ctx.lineWidth=1.4; ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.translate(x,y); ctx.rotate(Math.PI/4);
    ctx.fillStyle='#f59e0b'; ctx.fillRect(-8,-8,16,16);
    ctx.strokeStyle='#6e4026'; ctx.lineWidth=2.6; ctx.strokeRect(-8,-8,16,16); ctx.restore();
    text('◆',x,y+4.5,11,'#ffffff','center');
    ctx.font='700 10.5px Georgia,serif';
    const tw=ctx.measureText(short[p.id]).width;
    const lx=Math.max(mx+tw/2+4,Math.min(mx+mw-tw/2-4,x));
    const ly=y<my+34?y+24:y-16;
    ctx.fillStyle='rgba(255,250,240,.9)'; rr(lx-tw/2-5,ly-10,tw+10,14,7); ctx.fill();
    text(short[p.id],lx,ly+1,10.5,'#b45309','center'); }
  // scale bar: 500 world units = 50 m, as the quest panel counts distance
  const sbx=mx+12, sby=my+mh-11, sbw=500*s;
  ctx.fillStyle='rgba(20,50,70,.55)'; rr(sbx-6,sby-19,sbw+12,25,8); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.lineWidth=2.4;
  ctx.beginPath(); ctx.moveTo(sbx,sby); ctx.lineTo(sbx+sbw,sby);
  ctx.moveTo(sbx,sby-4); ctx.lineTo(sbx,sby+4);
  ctx.moveTo(sbx+sbw,sby-4); ctx.lineTo(sbx+sbw,sby+4); ctx.stroke();
  text('50 m',sbx+sbw/2,sby-7,10,'#ffffff','center');
  // courier dead centre: view cone in camera direction + arrow
  ctx.beginPath(); ctx.moveTo(cx,cy);
  ctx.arc(cx,cy,36,camYaw-.42,camYaw+.42); ctx.closePath();
  ctx.fillStyle='rgba(255,255,255,.30)'; ctx.fill();
  ctx.save(); ctx.translate(cx,cy); ctx.rotate(camYaw);
  ctx.beginPath(); ctx.moveTo(13,0); ctx.lineTo(-9,-8); ctx.lineTo(-4.5,0); ctx.lineTo(-9,8); ctx.closePath();
  ctx.fillStyle='#c73e2e'; ctx.fill(); ctx.strokeStyle='#ffffff'; ctx.lineWidth=2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle='rgba(110,64,38,.85)'; ctx.lineWidth=2; rr(mx,my,mw,mh,10); ctx.stroke();
  text('◆ objective',1112,152,10.5,'#b45309');
  text('M — full map',1252,152,10.5,ink,'right',400);
}
function drawHUD(){
  const q=objective(g), p=objectivePoint(g), body=g.mode==='sail'?g.boat:g.player;
  const ink='#4a2c1c', teal='#0e6b76', red='#b03224';
  // Familiar game layout, parchment skin: quest top-left, compass top-centre,
  // minimap top-right, status bottom-left, controls bottom-centre, storm
  // bottom-right. Every job its own panel with a real gap between panels,
  // so one glance tells a player where each kind of information lives.
  // --- quest panel (what + how far) ---
  panel(14,12,308,74,0.88);
  ctx.fillStyle=red; ctx.beginPath(); ctx.moveTo(30,24); ctx.lineTo(52,30); ctx.lineTo(30,38); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#6e4026'; ctx.fillRect(28,22,3,26);
  text('SALTWAKE · QUEST',58,33,12,red);
  text(Math.min(g.quest+1,QUESTS.length)+' / '+QUESTS.length,306,33,11.5,teal,'right');
  ctx.strokeStyle='rgba(110,64,38,.45)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(26,41); ctx.lineTo(306,41); ctx.stroke();
  if (q && p){ const d=Math.round(dist(body,p)/10);
    const arrow=relativeArrow(bearingTo(body,p), camYaw);
    text(arrow+' '+q.text,28,60,15,ink);
    text(d+' m '+compassPoint(bearingTo(body,p)),28,78,12,teal);
    text('jars '+g.jars+' / 2',132,78,12,teal);
    text('buoy to buoy',306,78,11.5,ink,'right',400);
  } else text('▸ Route complete — every town has water',28,62,14.5,ink);
  // --- compass: FULLY transparent, no panel or background at all ---
  // Cardinals, ticks, objective diamond and the wind marker float over the
  // sky; dark outlines keep every mark readable against sky or brine.
  const cardinals=[['N',-Math.PI/2],['NE',-Math.PI/4],['E',0],['SE',Math.PI/4],
                   ['S',Math.PI/2],['SW',3*Math.PI/4],['W',Math.PI],['NW',-3*Math.PI/4]];
  for (let i=-8;i<=8;i++){ const tx=640+i*21;
    ctx.strokeStyle='rgba(23,18,43,.75)'; ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.moveTo(tx,40); ctx.lineTo(tx,i%2?46:50); ctx.stroke();
    ctx.strokeStyle='rgba(255,243,214,.95)'; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(tx,40); ctx.lineTo(tx,i%2?46:50); ctx.stroke(); }
  for (const [name,ang] of cardinals){
    let rel=ang-camYaw; while(rel>Math.PI)rel-=Math.PI*2; while(rel<-Math.PI)rel+=Math.PI*2;
    if (Math.abs(rel)>1.15) continue;
    const cx=640+rel*168;
    otext(name,cx,34,name.length===1?19:13,name==='N'?'#ff8a75':'#fff3d6','center');
  }
  const relOf=a=>{ let r=a-camYaw; while(r>Math.PI)r-=Math.PI*2; while(r<-Math.PI)r+=Math.PI*2; return r; };
  if (p){ const cx=640+Math.max(-1.15,Math.min(1.15,relOf(bearingTo(body,p))))*168;
    ctx.save(); ctx.translate(cx,58); ctx.rotate(Math.PI/4);
    ctx.fillStyle='#f59e0b'; ctx.fillRect(-7,-7,14,14);
    ctx.strokeStyle='rgba(23,18,43,.9)'; ctx.lineWidth=2.4; ctx.strokeRect(-7,-7,14,14); ctx.restore(); }
  // wind marker: teal arrow on the compass showing where the salt wind blows
  { const cx=640+Math.max(-1.15,Math.min(1.15,relOf(g.wind.angle)))*168;
    ctx.beginPath(); ctx.moveTo(cx,72); ctx.lineTo(cx-8,60); ctx.lineTo(cx+8,60); ctx.closePath();
    ctx.fillStyle='#2ee6d6'; ctx.fill(); ctx.strokeStyle='rgba(23,18,43,.9)'; ctx.lineWidth=2; ctx.stroke();
    otext('WIND',cx,88,11,'#2ee6d6','center'); }
  // centre marker
  ctx.fillStyle='#ff5a47'; ctx.beginPath(); ctx.moveTo(640,18); ctx.lineTo(633,8); ctx.lineTo(647,8); ctx.closePath();
  ctx.fill(); ctx.strokeStyle='rgba(23,18,43,.9)'; ctx.lineWidth=1.6; ctx.stroke();
  ctx.fillStyle='rgba(255,243,214,.95)'; ctx.fillRect(639,18,2,30);
  // trim meter under the compass, also panel-free: catch the wind for speed
  if (g.mode==='sail'){
    const bw=240, bx=640-bw/2, by=134;
    ctx.fillStyle='rgba(23,18,43,.45)'; rr(bx,by,bw,13,6); ctx.fill();
    if (g.wind.trim>0.01){ ctx.fillStyle=g.wind.boost>0.15?'#2ee6d6':'#f59e0b';
      rr(bx+2,by+2,(bw-4)*g.wind.trim,9,5); ctx.fill(); }
    ctx.strokeStyle='rgba(255,243,214,.9)'; ctx.lineWidth=1.6; rr(bx,by,bw,13,6); ctx.stroke();
    otext(g.wind.boost>0.15 ? 'WIND TRIM  +'+Math.round(g.wind.boost*60)+'% SPEED'
                            : 'SHIFT — trim sail to the WIND',
          640,by+30,13.5,g.wind.boost>0.15?'#2ee6d6':'#fff3d6','center');
  }
  drawMinimap(body,p);
  // --- status panel bottom-left (dialog box takes the bottom when open) ---
  if (!g.dialog){ panel(14,740,228,50,0.76);
  iconJar(36,765,0.8, g.parched?'#c73e2e':'#2a7fbf');
  text(g.parched?'PARCHED':'Thirst',56,761,13,g.parched?red:ink);
  ctx.fillStyle='rgba(110,64,38,.28)'; rr(108,751,118,10,5); ctx.fill();
  ctx.fillStyle=g.thirst>30?'#17a2a8':'#e2574c'; rr(108,751,118*g.thirst/100,10,5); ctx.fill();
  ctx.strokeStyle='rgba(110,64,38,.7)'; ctx.lineWidth=1.3; rr(108,751,118,10,5); ctx.stroke();
  text('◉ '+g.shells+' shells',56,783,13.5,ink);
  text('✿ '+g.roses+' / 12 roses',150,783,13.5,ink);
  // --- controls pill bottom-centre ---
  panel(450,746,380,42,0.76);
  iconBoat(478,764,0.65);
  text('W A S D '+(g.mode==='sail'?'sail':'walk')+'  ·  SHIFT '+(g.mode==='sail'?'trim wind':'run')+'  ·  E '+(g.mode==='sail'?'leave boat':'board / talk'),
       650,764,13.5,ink,'center');
  text('drag look  ·  M map',650,781,11.5,teal,'center',400);
  // --- storm panel bottom-right ---
  panel(1038,740,228,50,0.76);
  const st=g.storm;
  iconStorm(1064,765,0.8, st.phase==='calm');
  text(st.phase==='calm'?'calm salt wind':st.phase==='warning'?'storm bell ringing':'SALT STORM',1086,761,14,
       st.phase==='calm'?teal:red);
  text(st.phase==='calm'?'next storm in '+Math.ceil(st.timer)+'s':Math.ceil(st.timer)+'s — shelter at a landmark',
       1086,783,11.5,ink,'left',400); }
  if (g.toast && g.t<g.toast.until){
    ctx.font='700 17px Georgia,serif'; const tw=ctx.measureText(g.toast.text).width;
    const ty=g.dialog?590:684;
    panel(W/2-tw/2-20,ty,tw+40,36,0.9);
    text(g.toast.text,W/2,ty+24,17,ink,'center'); }
  if (g.dialog) drawDialog();
}

// NPC dialog as a visual-novel HUD: portrait, name plate, role, spoken line
// and a continue prompt in one wide box along the bottom of the frame.
function drawDialog(){
  const d=g.dialog, col=d.color||'#b6543f';
  const x=190,y=642,w=900,h=128;
  ctx.fillStyle='rgba(23,18,43,.42)'; rr(x+5,y+7,w,h,18); ctx.fill();
  const gr=ctx.createLinearGradient(x,y,x,y+h);
  gr.addColorStop(0,'rgba(43,32,54,.93)'); gr.addColorStop(1,'rgba(29,20,32,.95)');
  ctx.fillStyle=gr; rr(x,y,w,h,18); ctx.fill();
  ctx.strokeStyle='#c98a3c'; ctx.lineWidth=3; ctx.stroke();
  ctx.strokeStyle='rgba(46,230,214,.55)'; ctx.lineWidth=1.4; ctx.setLineDash([7,5]);
  rr(x+8,y+8,w-16,h-16,13); ctx.stroke(); ctx.setLineDash([]);
  // portrait: framed bust in the speaker's own colours
  const px=x+22,py=y+18,pw=92,ph=92;
  ctx.fillStyle='#f7e8ca'; rr(px,py,pw,ph,12); ctx.fill();
  ctx.save(); rr(px,py,pw,ph,12); ctx.clip();
  const sky=ctx.createLinearGradient(px,py,px,py+ph);
  sky.addColorStop(0,'#bfe8ff'); sky.addColorStop(1,'#f7e8ca');
  ctx.fillStyle=sky; ctx.fillRect(px,py,pw,ph);
  ctx.fillStyle=col; ctx.beginPath(); // cloak shoulders
  ctx.moveTo(px+14,py+ph); ctx.quadraticCurveTo(px+pw/2,py+58,px+pw-14,py+ph); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#f2c79b'; ctx.beginPath(); ctx.arc(px+pw/2,py+44,22,0,7); ctx.fill(); // face
  ctx.fillStyle='#4a2c1c'; // wide hat
  ctx.beginPath(); ctx.ellipse(px+pw/2,py+29,36,8,0,0,7); ctx.fill();
  rr(px+pw/2-20,py+6,40,24,8); ctx.fill();
  ctx.fillStyle=col; ctx.fillRect(px+pw/2-20,py+24,40,6); // hat band
  ctx.fillStyle='#2b1b2a';
  ctx.beginPath(); ctx.arc(px+pw/2-8,py+44,2.8,0,7); ctx.arc(px+pw/2+8,py+44,2.8,0,7); ctx.fill();
  ctx.strokeStyle='#8a4b2a'; ctx.lineWidth=2.4; ctx.beginPath(); // smile
  ctx.arc(px+pw/2,py+51,8,Math.PI*0.15,Math.PI*0.85); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle='#6e4026'; ctx.lineWidth=3; rr(px,py,pw,ph,12); ctx.stroke();
  // name plate + role
  ctx.font='700 22px Georgia,serif'; const nw=ctx.measureText(d.name).width;
  ctx.fillStyle='#b03224'; rr(px+pw+22,y+16,nw+34,36,10); ctx.fill();
  ctx.strokeStyle='#ffd166'; ctx.lineWidth=2; rr(px+pw+22,y+16,nw+34,36,10); ctx.stroke();
  text(d.name,px+pw+39,y+43,21,'#fff3d6');
  if (d.role) text(d.role,px+pw+70+nw,y+43,15,'#2ee6d6','left',400);
  wrapText('“'+d.line+'”',px+pw+26,y+84,w-pw-90,19,'#fff8e7',25);
  const pulse=0.65+0.35*Math.sin(g.t*5);
  ctx.globalAlpha=pulse;
  text('▼  E / click — continue',x+w-30,y+h-20,15,'#ffd166','right');
  ctx.globalAlpha=1;
}

function drawMap(){
  ctx.fillStyle='#1d1420'; ctx.fillRect(0,0,W,H);
  panel(90,54,1100,692);
  text('THE SALT SEA — courier route map',640,112,34,'#b03224','center');
  const mx=140,my=140,mw=1000,mh=520;
  const grad=ctx.createLinearGradient(mx,my,mx+mw,my+mh);
  grad.addColorStop(0,'#0a6d91'); grad.addColorStop(0.45,'#0d8cab'); grad.addColorStop(1,'#075a7d');
  ctx.fillStyle=grad; rr(mx,my,mw,mh,18); ctx.fill();
  ctx.save(); rr(mx,my,mw,mh,18); ctx.clip();
  for (let i=0;i<22;i++){ const x=mx+((i*197)%mw), y=my+((i*131)%mh);
    ctx.strokeStyle='rgba(191,247,239,.16)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(x,y,54+(i%5)*22,24+(i%4)*12,i*0.7,0,7); ctx.stroke(); }
  // storm shading sweeping in from the west edge of the chart
  const sg=ctx.createLinearGradient(mx,0,mx+mw*0.34,0);
  sg.addColorStop(0,'rgba(226,232,240,.5)'); sg.addColorStop(1,'rgba(226,232,240,0)');
  ctx.fillStyle=sg; ctx.fillRect(mx,my,mw*0.34,mh);
  text('SALT STORM →',mx+92,my+mh-22,15,'rgba(255,255,255,.85)','center');
  // each island its own biome shape/colour, not eight identical ovals
  const biome={port:['#fff3d6','#ea580c',7],oasis:['#eafffb','#00a8b5',9],spire:['#f4fbfb','#008b8b',6],
    chapel:['#f1eaff','#7c3aed',8],dunes:['#fff0c2','#f59e0b',7],well:['#e6f4ff','#0066cc',9],
    gate:['#ffe4d6','#c1121f',6],light:['#fff7f7','#d90429',7]};
  for (const l of LANDMARKS){
    const cx=mx+l.x/WORLD.w*mw, cy=my+l.y/WORLD.h*mh;
    const [fill,rim,pts]=biome[l.id]||['#fffaf0','#ffffff',8];
    const blob=(scale)=>{ ctx.beginPath();
      for(let i=0;i<=pts;i++){ const a=i/pts*Math.PI*2;
        const wob=1+0.16*Math.sin(a*3+l.x*0.01)+0.10*Math.cos(a*2+l.y*0.01);
        const px=cx+Math.cos(a)*82*scale*wob, py=cy+Math.sin(a)*50*scale*wob;
        i?ctx.lineTo(px,py):ctx.moveTo(px,py); } ctx.closePath(); };
    blob(1.14); ctx.strokeStyle='rgba(255,255,255,.8)'; ctx.lineWidth=5; ctx.stroke();
    blob(1); ctx.fillStyle=fill; ctx.fill();
    ctx.strokeStyle=rim; ctx.lineWidth=3; ctx.stroke();
    if(l.kind==='water'){ ctx.beginPath(); ctx.ellipse(cx,cy,42,25,0,0,7);
      ctx.fillStyle='rgba(0,194,216,.9)'; ctx.fill(); }
    if(l.id==='dunes') for(let i=-1;i<=1;i++){ ctx.beginPath();
      ctx.moveTo(cx+i*34-18,cy+16); ctx.lineTo(cx+i*34,cy-20); ctx.lineTo(cx+i*34+18,cy+16);
      ctx.strokeStyle='rgba(217,119,6,.75)'; ctx.lineWidth=3; ctx.stroke(); }
    if(l.id==='gate'){ ctx.strokeStyle='rgba(193,18,31,.8)'; ctx.lineWidth=5;
      ctx.beginPath(); ctx.arc(cx,cy+18,34,Math.PI,0); ctx.stroke(); } }
  // whale ribs icon on the chart, between port and oasis
  { const wx=mx+WHALE.x/WORLD.w*mw, wy=my+WHALE.y/WORLD.h*mh;
    ctx.strokeStyle='rgba(255,247,223,.95)'; ctx.lineWidth=4; ctx.lineCap='round';
    for(let i=0;i<5;i++){ ctx.beginPath();
      ctx.arc(wx-44+i*22,wy+16,30-Math.abs(i-2)*5,Math.PI*1.08,Math.PI*1.92); ctx.stroke(); }
    ctx.lineCap='butt'; }
  ctx.restore();
  ctx.strokeStyle='rgba(255,252,240,.45)'; ctx.lineWidth=2;
  for (const c of cracks.slice(0,16)){ const x=mx+c.x/WORLD.w*mw, y=my+c.y/WORLD.h*mh;
    ctx.beginPath(); ctx.ellipse(x,y,22+c.r*26,10+c.r*12,c.a,0,7); ctx.stroke(); }
  const route=['port','oasis','spire','oasis','chapel','well','light','dunes','oasis','gate','port'];
  ctx.strokeStyle='rgba(255,247,223,.96)'; ctx.lineWidth=12; ctx.beginPath();
  for (const [a,b] of ROADS){ const pts=roadPoints(a,b);
    pts.forEach((pt,i)=>{ const px=mx+pt.x/WORLD.w*mw, py=my+pt.y/WORLD.h*mh;
      i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); } ctx.stroke();
  ctx.strokeStyle='#147d8c'; ctx.lineWidth=6; ctx.setLineDash([16,12]); ctx.beginPath();
  route.forEach((id,i)=>{ const l=landmark(id), x=mx+l.x/WORLD.w*mw, y=my+l.y/WORLD.h*mh;
    i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.stroke(); ctx.setLineDash([]);
  text('Whale Ribs',mx+WHALE.x/WORLD.w*mw,my+WHALE.y/WORLD.h*mh+48,16,'#ffffff','center');
  const objL=objectivePoint(g);
  // Labels sit clear above their white island (never half-swallowed by it)
  // on a readable parchment pill; the objective pill is red. Offsets keep
  // long names inside the chart and off neighbouring islands.
  const labelOff={port:[0,-66],oasis:[0,-66],spire:[-24,-66],chapel:[0,-66],
    dunes:[0,-66],well:[0,-66],gate:[0,-66],light:[-30,68]};
  for (const l of LANDMARKS){ const x=mx+l.x/WORLD.w*mw, y=my+l.y/WORLD.h*mh;
    if (l===objL){ ctx.beginPath(); ctx.arc(x,y,27+Math.sin(g.t*3.4)*3,0,7);
      ctx.strokeStyle='#c73e2e'; ctx.lineWidth=5; ctx.stroke(); }
    ellipse(x,y,22,22,l.color); ellipse(x,y,18,18,'rgba(43,27,42,.95)');
    const icon=l.kind==='water'?'≈':l.kind==='town'?'⌂':l.kind==='dunes'?'▲':l.kind==='gate'?'∩':'♜';
    text(icon,x,y+7,19,l.kind==='water'?'#2ee6d6':'#ffd166','center');
    const [ox,oy]=labelOff[l.id]||[0,-66], lx=x+ox, ly=y+oy;
    ctx.font='700 19px Georgia,serif';
    const tw=ctx.measureText(l.name).width;
    ctx.fillStyle=l===objL?'rgba(176,50,36,.96)':'rgba(250,238,206,.95)';
    rr(lx-tw/2-10,ly-16,tw+20,28,14); ctx.fill();
    ctx.strokeStyle=l===objL?'rgba(255,209,102,.9)':'rgba(110,64,38,.55)';
    ctx.lineWidth=1.6; ctx.stroke();
    text(l.name,lx,ly+6,19,l===objL?'#fff3d6':'#174b5c','center'); }
  const body=g.mode==='sail'?g.boat:g.player;
  { const bx=mx+body.x/WORLD.w*mw, by=my+body.y/WORLD.h*mh;
    ctx.beginPath(); ctx.moveTo(bx,by-24); ctx.lineTo(bx+15,by+8); ctx.lineTo(bx-13,by+8); ctx.closePath();
    ctx.fillStyle='#d90429'; ctx.fill(); ctx.strokeStyle='#ffffff'; ctx.lineWidth=2.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx-18,by+13); ctx.lineTo(bx+18,by+13); ctx.lineTo(bx+11,by+21); ctx.lineTo(bx-11,by+21);
    ctx.closePath(); ctx.fillStyle='#4a2c1c'; ctx.fill();
    otext('YOU',bx,by+46,16,'#ffffff','center'); }
  const q=objective(g);
  text(q?'Next: '+q.text+'   ·   M — close map':'Route complete   ·   M — close map',640,706,22,'#4a2c1c','center');
}
function drawStart(){
  ctx.fillStyle='rgba(29,20,32,.45)'; ctx.fillRect(0,0,W,H);
  panel(290,196,700,392);
  iconBoat(640,222,1.6); text('SALTWAKE',640,292,76,'#b03224','center');
  text('The sea returned as brine. Sweet water is still scarce.',640,340,24,'#4a2c1c','center',400);
  text('Sail the channel beside the whale ribs, sand island to sand island.',640,382,20,'#6e4026','center',400);
  text('Sail the open brine, buoy to buoy, toward the beacon.',640,428,21,'#0e6b76','center');
  const caps=[['W A S D','move / sail'],['SHIFT','run · trim wind'],['E','board · talk · fill'],['DRAG','look around'],['M','map']];
  caps.forEach(([k,label],i)=>{ const x=356+i*142;
    ctx.fillStyle='#fff3d6'; rr(x-58,448,116,38,10); ctx.fill();
    text(k,x,474,18,'#4a2c1c','center');
    text(label,x,506,14,'#0e6b76','center',400); });
  ctx.fillStyle='#c73e2e'; rr(490,522,300,52,26); ctx.fill();
  text('▶  BEGIN THE ROUTE',640,557,23,'#ffffff','center');
}
function drawWin(){
  ctx.fillStyle='rgba(29,20,32,.55)'; ctx.fillRect(0,0,W,H);
  panel(320,240,640,300);
  text('EVERY TOWN DRINKS TONIGHT',640,336,36,'#b03224','center');
  text(g.shells+' shells · '+g.roses+'/12 salt roses · '+Math.round(g.t)+' seconds on the salt',640,392,22,'#4a2c1c','center',400);
  text('Press R to run the route again',640,462,20,'#0e6b76','center');
}
function render(){
  setupCamera();
  drawSky();
  scene = [];
  buildTerrain();
  buildRoads();
  for (const l of LANDMARKS){ groundShadow(l.x,l.y,240,80); buildLandmark(l); }
  if (!lookout){ buildPans(); buildBiomes(); buildSaltTexture(); buildDecor(); }
  buildWhale();
  groundShadow(g.boat.x,g.boat.y,245,80);
  if (g.mode==='walk') groundShadow(g.player.x,g.player.y,78,30);
  buildBoat();
  const colors = ['#b6543f','#177e89','#7a4a8c','#c73e2e','#2a7fbf'];
  NPCS.forEach((n,i) => { const l = landmark(n.at);
    voxelPerson(l.x+n.dx, l.y+n.dy, 0.95, colors[i], 0, Math.atan2(CAM.body.y-(l.y+n.dy), CAM.body.x-(l.x+n.dx))); });
  if (g.mode === 'walk'){
    const p = g.player;
    const yaw = Math.hypot(p.vx,p.vy) > 12 ? Math.atan2(p.vy,p.vx) : camYaw;
    if (lookout) voxelPerson(p.x, p.y, 1.32, '#2b2fd6', 0, camYaw, true, true,
                             groundH(landmark('spire').x, landmark('spire').y)+638);
    else voxelPerson(p.x, p.y, 1.12, '#2b2fd6', p.walk, yaw, true, true);
  }
  drawRoute3D();
  if (g.storm.phase === 'storm') buildStormWall(g.storm.x, 1);
  else if (g.storm.phase === 'warning') buildStormWall(CAM.body.x - 1550, 0.45);
  scene.sort((a,b) => b.f - a.f);
  for (const item of scene){ FOG_SCALE = item.fogScale; OUTLINE = item.outline; item.fn(); }
  FOG_SCALE = 1; OUTLINE = 0;
  drawRouteOverlay();
  if (g.mode==='sail' && g.wind && g.wind.boost>0.25){ // speed streaks: wind caught
    ctx.strokeStyle='rgba(255,255,255,'+(0.35*g.wind.boost)+')'; ctx.lineWidth=3; ctx.lineCap='round';
    for (let i=0;i<14;i++){ const yy=180+((i*97+g.t*900)%430), xx=((i*331+g.t*1400)%1500)-110;
      ctx.beginPath(); ctx.moveTo(xx,yy); ctx.lineTo(xx+70+g.wind.boost*90,yy+8); ctx.stroke(); }
    ctx.lineCap='butt'; }
  if (g.storm.phase !== 'calm') drawStormOverlay();
  if (g.mapOpen) drawMap();
  else { drawLabels(); drawHUD(); }
  if (!g.started) drawStart();
  if (g.won) drawWin();
}
function frame(now){
  const dt=Math.min(.09,(now-last)/1000); last=now; // low-fps machines keep real-time speed
  if (g.started && !g.mapOpen && !g.won) handleEvents(stepGame(g,dt,inputVec()));
  else if (g.started) g.t+=dt;
  render();
  requestAnimationFrame(frame);
}
// Deterministic screenshot states: real game states, posed for the four frames.
function poseShot(n){
  g.started=true;
  if (n==='1'){ // boat in the open brine channel SOUTH of the whale island:
    // red sail on deep blue foreground, gold island + ribcage separated behind
    // a band of water, buoys/chevrons bending around the island toward Teal Oasis
    g.mode='sail'; g.boat.x=1980; g.boat.y=2840; g.boat.angle=0;
    g.boat.vx=640; g.boat.vy=0; // under way, wind caught: wake streaming
    g.wind={angle:0,trim:0.88,boost:0.95,aligned:true};
    g.player.x=g.boat.x; g.player.y=g.boat.y; g.quest=0; g.jars=0; g.shells=10; g.roses=1; g.dayT=.44;
    g.storm={phase:'warning',timer:18,x:-900};
    camYaw = camYawTarget = -1.15; camPitch = 0.50; camDist = 1600; camFocal = 700;
  } else if (n==='2'){ // on foot in Port Saffron, talking to Keeper Mina
    g.mode='walk'; g.player.x=835; g.player.y=2515; g.player.face=1; g.player.vx=0; g.player.vy=0; g.boat.x=1210; g.boat.y=2120; g.boat.angle=-0.5; g.boat.vx=0; g.boat.vy=0;
    g.quest=0; g.shells=10; g.roses=1; g.dayT=.36;
    camYaw = camYawTarget = -0.78; camPitch = 0.44; camDist = 1180; camFocal = 720;
    g.dialog={name:'Keeper Mina',role:'Harbour keeper',color:'#b6543f',line:'Fill at Teal Oasis, then run for Saltspire. Trim your sail to the wind, courier — the bell will tell you the rest.'};
  } else if (n==='3'){ // lookout vista: courier on the Saltspire balcony,
    // standing still, gazing west over brine, sand islands and the whale ribs
    lookout=true;
    const sp=landmark('spire');
    g.mode='walk'; g.player.x=sp.x-152; g.player.y=sp.y-24; g.rosesAt.forEach(r=>r.taken=true); g.player.vx=0; g.player.vy=0;
    g.boat.x=1180; g.boat.y=2320; g.boat.angle=2.6; g.boat.vx=0; g.boat.vy=0;
    g.quest=3; g.jars=2; g.shells=95; g.roses=6; g.dayT=.46;
    g.storm={phase:'calm',timer:150,x:-900};
    camYaw = camYawTarget = 2.72; camPitch = 0.14; camDist = 760; camFocal = 740;
  } else if (n==='4'){ // salt storm wall at the lighthouse, dusk
    g.mode='sail'; g.boat.x=3880; g.boat.y=1780; g.boat.angle=-1.25; g.boat.vx=0; g.boat.vy=0; // open brine SE of lighthouse, hull clear of sand
    g.player.x=g.boat.x; g.player.y=g.boat.y; g.quest=5; g.jars=1; g.shells=150; g.roses=8; g.dayT=.52;
    g.storm={phase:'storm',timer:20,x:3050};
    camYaw = camYawTarget = -2.25; camPitch = 0.42; camDist = 1320; camFocal = 700;
    toast('SALT STORM — shelter at the lighthouse!');
  }
  g.t=12; if(g.toast) g.toast.until=99;
}
if (shot) poseShot(shot);
window.__saltwake={g,stepGame,interact,objective,poseShot,inputVec,
  getCamYaw:()=>camYaw,setCamYaw:v=>{camYaw=camYawTarget=v;}};
render();
requestAnimationFrame(frame);
