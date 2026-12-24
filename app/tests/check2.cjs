const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('/usr/lib/node_modules/puppeteer-core');

const ROOT = '/scratch/work/neon-district/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(p)) { res.writeHead(404); res.end('nf'); return; }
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
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(base, { waitUntil: 'load' });
  await sleep(2500);
  await page.click('#btn-new');
  await sleep(800);
  for (let i = 0; i < 4; i++) { await page.evaluate(() => document.getElementById('dialog-next').click()); await sleep(250); }

  // objective 1: goto garage
  await page.evaluate(() => { const g = window.__neon.game; const o = g.missions.current(); g.player.teleport(o.x, 1.2, o.z); });
  await sleep(1200);
  log('OBJ1', await page.evaluate(() => { const g = window.__neon.game; return { index: g.missions.index, text: g.missions.current()?.text }; }));

  // objective 2: talk — needs F
  await page.keyboard.press('KeyF');
  await sleep(700);
  log('AFTER_TALK', await page.evaluate(() => {
    const g = window.__neon.game;
    return { completed: g.state.completed, money: g.state.money, dialogOpen: !document.getElementById('dialog').classList.contains('hidden'), text: document.getElementById('dialog-text').textContent.slice(0, 50) };
  }));
  // close outro dialogue
  for (let i = 0; i < 3; i++) {
    const open = await page.evaluate(() => !document.getElementById('dialog').classList.contains('hidden'));
    if (!open) break;
    await page.evaluate(() => document.getElementById('dialog-next').click());
    await sleep(250);
  }
  log('AFTER_OUTRO', await page.evaluate(() => ({ completed: window.__neon.game.state.completed, missionId: window.__neon.game.state.missionId })));

  // next mission from phone
  await page.keyboard.press('KeyP');
  await sleep(400);
  await page.evaluate(() => document.querySelector('.panel-tab[data-panel="missions"] .mission-item button').click());
  await sleep(400);
  log('NEXT_MISSION', await page.evaluate(() => { const g = window.__neon.game; return { id: g.state.missionId, title: g.missions.active?.title, obj: g.missions.current()?.text }; }));
  for (let i = 0; i < 3; i++) {
    const open = await page.evaluate(() => !document.getElementById('dialog').classList.contains('hidden'));
    if (!open) break;
    await page.evaluate(() => document.getElementById('dialog-next').click());
    await sleep(250);
  }
  await page.evaluate(() => { const g = window.__neon.game; const o = g.missions.current(); g.player.teleport(o.x, 1.2, o.z); });
  await sleep(1200);
  log('M02_DONE', await page.evaluate(() => ({ completed: window.__neon.game.state.completed })));

  // weather + time travel
  log('ENV', await page.evaluate(() => {
    const g = window.__neon.game;
    g.env.setWeather('rain');
    g.env.time = 22;
    return { weather: g.env.getWeather(), time: g.env.time, fogDensity: +g.scene.fog.density.toFixed(4) };
  }));
  await sleep(1200);
  log('ENV_AFTER', await page.evaluate(() => ({ rainVisible: window.__neon.game.env.rain.visible, fog: +window.__neon.game.scene.fog.density.toFixed(4) })));

  await page.screenshot({ path: '/scratch/work/neon-scene.png' });
  log('ERRORS', errors.slice(0, 6));
  await browser.close();
  server.close();
  console.log('DONE');
})().catch((e) => { console.log('FATAL', e.message); server.close(); process.exit(1); });
