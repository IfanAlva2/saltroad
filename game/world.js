// SALTROAD world: the dried salt sea, its landmarks, water routes and storm clock.
// Pure data + rules (no DOM), so tests can drive deliveries, boarding and the storm headlessly.
'use strict';

const WORLD = { w: 4400, h: 3100 };
const LANDMARKS = [
  { id:'port',    name:'Port Saffron',        x:620,  y:2380, kind:'town',   color:'#ea580c', blurb:'Salt-brick port where every route begins.' },
  { id:'oasis',   name:'Teal Oasis',          x:2050, y:2050, kind:'water',  color:'#00a8b5', blurb:'The only sweet water for a hundred sails.' },
  { id:'spire',   name:'Saltspire Tower',     x:2850, y:1420, kind:'tower',  color:'#008b8b', blurb:'A white needle that rings when storms turn.' },
  { id:'chapel',  name:'Brine Chapel',        x:1450, y:1120, kind:'town',   color:'#7c3aed', blurb:'Pilgrims leave blue bottles on its steps.' },
  { id:'dunes',   name:'Glass Dunes',         x:3550, y:2250, kind:'dunes',  color:'#f59e0b', blurb:'Sand fused to amber by an old, hot wind.' },
  { id:'well',    name:'Mother Well',         x:3300, y:760,  kind:'water',  color:'#0066cc', blurb:'Deep water under a ring of red sails.' },
  { id:'gate',    name:'Red Canyon Gate',     x:760,  y:560,  kind:'gate',   color:'#c1121f', blurb:'The road north, watched by stone couriers.' },
  { id:'light',   name:'Last Water Lighthouse',x:3980,y:1180, kind:'light',  color:'#d90429', blurb:'Its lamp burns blue when the storm is near.' },
];
const NPCS = [
  { name:'Keeper Mina', role:'Harbour keeper', color:'#b6543f', at:'port',   dx:90,  dy:40,  line:'Fill at Teal Oasis, then run for Saltspire. The bell will tell you the rest.' },
  { name:'Old Tam',     role:'Spring tender',  color:'#177e89', at:'oasis',  dx:-120,dy:70,  line:'Sweet water, courier. Take two jars — the tower folk count every drop.' },
  { name:'Sister Brine',role:'Chapel sister',  color:'#7a4a8c', at:'chapel', dx:80,  dy:-30, line:'Leave a blue bottle, take a blessing. The salt remembers kindness.' },
  { name:'Warden Io',   role:'Tower warden',   color:'#c73e2e', at:'spire',  dx:-90, dy:90,  line:'You beat the white wind. The chapel is thirsty next.' },
  { name:'Lampkeeper',  role:'Lighthouse keeper', color:'#2a7fbf', at:'light', dx:-80, dy:60, line:'Blue lamp, white storm. Shelter under my light when it howls.' },
];
// Five-stage delivery route: fill, deliver, fill, deliver... across the whole map.
const QUESTS = [
  { type:'fill',    at:'oasis',  text:'Fill your jars at Teal Oasis' },
  { type:'deliver', at:'spire',  text:'Deliver water to Saltspire Tower', reward:40 },
  { type:'fill',    at:'oasis',  text:'Refill at Teal Oasis' },
  { type:'deliver', at:'chapel', text:'Deliver water to Brine Chapel', reward:55 },
  { type:'fill',    at:'well',   text:'Fill at Mother Well' },
  { type:'deliver', at:'light',  text:'Deliver water to Last Water Lighthouse', reward:80 },
  { type:'fill',    at:'well',   text:'One last fill at Mother Well' },
  { type:'deliver', at:'gate',   text:'Deliver water to Red Canyon Gate', reward:100 },
  { type:'deliver', at:'port',   text:'Come home to Port Saffron', reward:60 },
];
function landmark(id){ return LANDMARKS.find(l => l.id === id); }
// Solid structures the courier and boat cannot pass through (houses, towers, palms,
// gate pillars, tents), matching the voxel buildings app.js draws at each landmark.
const COLLIDERS = [];
for (const l of LANDMARKS){
  const add=(dx,dy,r)=>COLLIDERS.push({x:l.x+dx,y:l.y+dy,r});
  if (l.kind==='town'){ add(-190,90,86); add(195,105,78); add(-30,-150,104); add(240,-120,68); add(-265,-95,64); add(-300,150,26); add(310,140,26); }
  else if (l.kind==='tower'||l.kind==='light'){ add(0,0,88); add(-215,130,64); add(225,140,60); }
  else if (l.kind==='gate'){ add(-190,0,96); add(190,0,96); add(-330,170,64); add(335,170,64); }
  else if (l.kind==='water'){ add(-215,70,26); add(225,55,26); add(-150,-150,24); add(165,-140,24); add(40,240,24);
    if (l.id==='well') for(let i=0;i<5;i++){ const a=i/5*Math.PI*2+0.5; add(Math.cos(a)*265,Math.sin(a)*265,52); } }
  else if (l.kind==='dunes'){ for(let i=0;i<5;i++) add(-320+i*165,(i%2)*130-60,105); }
}
function resolveCollisions(body, radius){
  for (const c of COLLIDERS){
    const dx=body.x-c.x, dy=body.y-c.y, rr=c.r+radius, d2=dx*dx+dy*dy;
    if (d2<rr*rr){ const d=Math.sqrt(d2)||1, push=(rr-d);
      body.x+=dx/d*push; body.y+=dy/d*push;
      const vn=(body.vx*dx+body.vy*dy)/d; if(vn<0){ body.vx-=vn*dx/d; body.vy-=vn*dy/d; } }
  }
}
function dist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }
// Navigation helpers: world angle x east / y south. Compass and the arrow shown
// relative to where the camera faces, so the HUD always answers "which way?".
function bearingTo(from, to){ return Math.atan2(to.y-from.y, to.x-from.x); }
function compassPoint(angle){
  const pts=['E','SE','S','SW','W','NW','N','NE'];
  return pts[Math.round(((angle%(Math.PI*2))+Math.PI*2)/(Math.PI/4))%8];
}
function relativeArrow(angle, facing){
  let d=angle-facing;
  while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2;
  const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
  return arrows[Math.round(((d%(Math.PI*2))+Math.PI*2)/(Math.PI/4))%8];
}
// Deterministic decoration scatter (salt crystals, rocks, dead trees, roses).
function scatter(seed, count, margin){
  let s = seed >>> 0; const out = [];
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i=0;i<count;i++) out.push({ x: margin + rnd()*(WORLD.w-2*margin), y: margin + rnd()*(WORLD.h-2*margin), r: rnd(), a: rnd()*Math.PI*2 });
  return out;
}
function newGame(){
  return {
    t: 0, dayT: 0.32, mode: 'walk', // walk | sail
    player: { x: 700, y: 2300, vx:0, vy:0, face: 1, walk: 0 },
    boat:   { x: 880, y: 2240, vx:0, vy:0, angle: -0.5, sail: 1 },
    quest: 0, jars: 0, shells: 0, roses: 0, thirst: 100, parched: false,
    storm: { phase: 'calm', timer: 150, x: -900 }, // calm -> warning -> storm -> calm
    // The signature mechanic beyond plain sailing: a shifting salt wind.
    // Hold trim (Shift) while sailing with the wind astern and the lateen
    // sail catches it — real extra speed, shown on the compass wind marker
    // and the trim meter. Into the wind, trimming gains nothing.
    wind: { angle: -0.35, trim: 0, boost: 0, aligned: false },
    dialog: null, toast: null, marker: null, mapOpen: false, started: false, won: false,
    rosesAt: scatter(777, 12, 260).map(p => ({...p, taken:false})),
  };
}
function objective(g){ return g.quest < QUESTS.length ? QUESTS[g.quest] : null; }
function objectivePoint(g){ const q = objective(g); return q ? landmark(q.at) : null; }
// How squarely a heading runs with the wind: 1 = dead astern, -1 = headwind.
function windAlignment(heading, windAngle){ return Math.cos(heading - windAngle); }
// One simulation step. input: {x,y} move vector, sprint/trim bools. Returns events.
function stepGame(g, dt, input){
  const ev = []; g.t += dt; g.dayT = (g.dayT + dt/240) % 1;
  // Parched (thirst 0): clear consequence, never death — legs/sail drag until you drink.
  const drag = g.parched ? (g.mode==='sail' ? 0.62 : 0.45) : 1;
  // Salt wind veers slowly and deterministically; trimming into it boosts.
  g.wind.angle = -0.35 + Math.sin(g.t / 38) * 0.9;
  const heading = Math.hypot(input.x, input.y) > 0.1
    ? Math.atan2(input.y, input.x) : g.boat.angle;
  const align = windAlignment(heading, g.wind.angle);
  g.wind.aligned = g.mode === 'sail' && !!input.trim && align > 0.35;
  const boostTarget = g.wind.aligned ? (align - 0.35) / 0.65 : 0;
  const rate = boostTarget > g.wind.boost ? 2.2 : 0.7; // gust lingers a breath
  g.wind.boost += (boostTarget - g.wind.boost) * Math.min(1, rate * dt);
  if (g.wind.boost > 0.15) g.wind.trim = Math.min(1, g.wind.trim + dt * 0.45 * g.wind.boost);
  else g.wind.trim = Math.max(0, g.wind.trim - dt * 0.12);
  const speed = (g.mode === 'sail' ? 430 * (1 + 0.6 * g.wind.boost)
                                   : (input.sprint ? 265 : 175)) * drag;
  const body = g.mode === 'sail' ? g.boat : g.player;
  const accel = g.mode === 'sail' ? 1.6 : 10;
  body.vx += (input.x*speed - body.vx) * Math.min(1, accel*dt);
  body.vy += (input.y*speed - body.vy) * Math.min(1, accel*dt);
  body.x = Math.max(60, Math.min(WORLD.w-60, body.x + body.vx*dt));
  body.y = Math.max(60, Math.min(WORLD.h-60, body.y + body.vy*dt));
  if (Math.hypot(body.vx, body.vy) > 12){
    if (g.mode === 'sail') g.boat.angle = Math.atan2(body.vy, body.vx);
    else { g.player.face = body.vx < -8 ? -1 : body.vx > 8 ? 1 : g.player.face; g.player.walk += dt*9; }
  }
  resolveCollisions(body, g.mode==='sail' ? 74 : 28);
  body.x = Math.max(60, Math.min(WORLD.w-60, body.x));
  body.y = Math.max(60, Math.min(WORLD.h-60, body.y));
  if (g.mode === 'sail'){ g.player.x = g.boat.x; g.player.y = g.boat.y; }
  // Thirst drains slowly; drinking happens at water landmarks via interact.
  g.thirst = Math.max(0, g.thirst - dt*0.55);
  if (g.thirst<=0 && !g.parched){ g.parched=true; ev.push('parched'); }
  if (g.thirst>20) g.parched=false;
  // Salt roses: walk/sail over to collect.
  for (const r of g.rosesAt) if (!r.taken && dist(body, r) < 46){ r.taken = true; g.roses++; g.shells += 5; ev.push('rose'); }
  // Storm clock: a white wall sweeps west->east; shelter near any landmark.
  const st = g.storm; st.timer -= dt;
  if (st.phase === 'calm' && st.timer <= 0){ st.phase='warning'; st.timer=25; ev.push('storm-warning'); }
  else if (st.phase === 'warning' && st.timer <= 0){ st.phase='storm'; st.timer=34; st.x=-700; ev.push('storm-start'); }
  else if (st.phase === 'storm'){
    st.x += dt * (WORLD.w + 1400) / 34;
    const sheltered = LANDMARKS.some(l => dist(body, l) < 300);
    if (!sheltered && Math.abs(body.x - st.x) < 520){ g.thirst = Math.max(0, g.thirst - dt*6); body.vx += dt*260; }
    if (st.timer <= 0){ st.phase='calm'; st.timer=170; st.x=-900; ev.push('storm-end'); }
  }
  return ev;
}
// E-key interaction: board/leave boat, talk, fill, deliver. Returns event string or null.
function interact(g){
  const p = g.player;
  if (g.mode === 'sail'){ g.mode='walk'; p.x = g.boat.x + 70; p.y = g.boat.y + 30; return 'leave-boat'; }
  const q = objective(g);
  if (q && dist(p, landmark(q.at)) < 190){
    if (q.type === 'fill'){ g.jars = 2; g.thirst = 100; g.parched=false; g.quest++; return 'filled'; }
    if (q.type === 'deliver' && (g.jars > 0 || q.at === 'port')){
      if (g.jars > 0) g.jars--; g.shells += q.reward || 0; g.quest++;
      if (g.quest >= QUESTS.length){ g.won = true; return 'won'; }
      return 'delivered';
    }
  }
  for (const n of NPCS){ const l = landmark(n.at);
    if (dist(p, {x:l.x+n.dx, y:l.y+n.dy}) < 95){ g.dialog = { name:n.name, role:n.role, color:n.color, line:n.line }; return 'talk'; } }
  if (dist(p, g.boat) < 150){ g.mode='sail'; return 'board-boat'; }
  for (const l of LANDMARKS) if (l.kind === 'water' && dist(p, l) < 190){ g.thirst = 100; g.parched=false; return 'drink'; }
  return null;
}
if (typeof module !== 'undefined') module.exports = { WORLD, LANDMARKS, NPCS, QUESTS, COLLIDERS, landmark, dist, bearingTo, compassPoint, relativeArrow, windAlignment, scatter, newGame, objective, objectivePoint, stepGame, interact };
