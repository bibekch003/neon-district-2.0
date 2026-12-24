const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('/usr/lib/node_modules/puppeteer-core');

const ROOT = '/scratch/work/neon-district/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (k, v) => console.log(k, typeof v === 'string' ? v : JSON.stringify(v));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const errors = [];
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(base, { waitUntil: 'load' });
  await sleep(3000);
  log('BOOT', await page.evaluate(() => ({
    hasGame: !!window.__neon,
    menuVisible: !document.getElementById('screen-menu').classList.contains('hidden'),
  })));

  await page.click('#btn-new');
  await sleep(1200);
  log('AFTER_NEW', await page.evaluate(() => ({
    dialog: !document.getElementById('dialog').classList.contains('hidden'),
    speaker: document.getElementById('dialog-speaker').textContent,
    text: document.getElementById('dialog-text').textContent.slice(0, 60),
    hud: !document.getElementById('hud').classList.contains('hidden'),
  })));

  // advance dialogue
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate(() => !document.getElementById('dialog').classList.contains('hidden'));
    if (!open) break;
    await page.click('#dialog-next');
    await sleep(300);
  }
  await sleep(500);
  log('MISSION', await page.evaluate(() => {
    const g = window.__neon.game;
    return {
      missionId: g.state.missionId,
      objective: g.missions.current()?.text,
      beacon: g.beacon.visible,
      player: g.player.position.toArray().map((n) => Math.round(n * 10) / 10),
    };
  }));

  // walk forward
  const before = await page.evaluate(() => window.__neon.game.player.position.toArray());
  await page.keyboard.down('KeyW');
  await sleep(1200);
  await page.keyboard.up('KeyW');
  await sleep(200);
  const after = await page.evaluate(() => window.__neon.game.player.position.toArray());
  log('WALK', { before: before.map((n) => Math.round(n * 10) / 10), after: after.map((n) => Math.round(n * 10) / 10), moved: Math.hypot(after[0] - before[0], after[2] - before[2]) });

  log('WORLD', await page.evaluate(() => {
    const g = window.__neon.game;
    return {
      chunks: g.city.chunks.length,
      activeChunks: g.city.chunks.filter((c) => c.active).length,
      trafficActive: g.traffic.active,
      pedsActive: g.peds.active,
      vehicles: g.vehicles.length,
      fps: g.fpsTime > 0 ? Math.round(g.fpsFrames / g.fpsTime) : 0,
    };
  }));

  // enter the nearest vehicle and drive
  const entered = await page.evaluate(() => {
    const g = window.__neon.game;
    const v = g.vehicles[0];
    g.player.teleport(v.position().x, 1.2, v.position().z + 1.2);
    return true;
  });
  await sleep(200);
  await page.keyboard.press('KeyF');
  await sleep(400);
  log('ENTER_VEHICLE', await page.evaluate(() => !!window.__neon.game.driving));
  await page.keyboard.down('KeyW');
  await sleep(1500);
  await page.keyboard.up('KeyW');
  log('DRIVE', await page.evaluate(() => {
    const g = window.__neon.game;
    return { driving: !!g.driving, speed: g.driving ? Math.round(g.driving.speed * 3.6) : 0, pos: g.driving ? g.driving.position().toArray().map((n) => Math.round(n)) : null };
  }));
  await page.keyboard.press('KeyF');
  await sleep(300);
  log('EXIT_VEHICLE', await page.evaluate(() => !window.__neon.game.driving));

  // phone + map
  await page.keyboard.press('KeyP');
  await sleep(400);
  log('PHONE', await page.evaluate(() => ({
    visible: !document.getElementById('screen-phone').classList.contains('hidden'),
    missions: document.querySelectorAll('.panel-tab[data-panel="missions"] .mission-item').length,
  })));
  await page.evaluate(() => document.querySelector('.phone-tabs .tab[data-tab="map"]').click());
  await sleep(300);
  const mapPixels = await page.evaluate(() => {
    const c = document.getElementById('map-canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++;
    return lit;
  });
  log('MAP_PIXELS', mapPixels);
  await page.screenshot({ path: '/scratch/work/neon-phone.png' });
  await page.evaluate(() => window.__neon.game.ui.togglePhone(false));

  // mission objective completion: teleport to objective and check progression
  log('OBJECTIVE_TEST', await page.evaluate(async () => {
    const g = window.__neon.game;
    const before = { id: g.state.missionId, index: g.missions.index };
    const o = g.missions.current();
    if (!o) return { before, error: 'no objective' };
    g.player.teleport(o.x, 1.2, o.z);
    return { before, objective: o.text, at: [o.x, o.z] };
  }));
  await sleep(900);
  log('AFTER_TELEPORT', await page.evaluate(() => {
    const g = window.__neon.game;
    return { missionId: g.state.missionId, index: g.missions.index, objective: g.missions.current()?.text ?? null, completed: g.state.completed, dialogOpen: !document.getElementById('dialog').classList.contains('hidden') };
  }));

  // save / load round-trip
  log('SAVE', await page.evaluate(async () => {
    const g = window.__neon.game;
    g.state.money = 4321;
    await g.saveToSlot('slot1');
    const db = await new Promise((res, rej) => { const r = indexedDB.open('neon-district', 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise((res) => { const r = db.transaction('saves').objectStore('saves').getAll(); r.onsuccess = () => res(r.result); });
    return rows.map((row) => ({ slot: row.slot, money: row.state.money, version: row.state.version }));
  }));
  log('LOAD', await page.evaluate(async () => {
    const g = window.__neon.game;
    g.state.money = 1;
    await g.loadFromSlot('slot1');
    return { money: g.state.money };
  }));

  log('ERRORS', errors.slice(0, 8));
  await page.screenshot({ path: '/scratch/work/neon-game.png' });
  await browser.close();
  server.close();
  console.log('DONE');
})().catch((e) => { console.log('FATAL', e.message); server.close(); process.exit(1); });
