// Ritual V3 end-to-end probe.
// Requires WeChat DevTools automation port at ws://localhost:9420.
// Drives visible-object interactions through the page's projected 3D anchors:
// OPENING → PICK → STRIKE → LIGHT drag/magnet → SMOKE hold/release → STUB drag/hold → ARCHIVE.
const automator = require('miniprogram-automator');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pageState(miniProgram) {
  return miniProgram.evaluate(() => {
    const p = getCurrentPages()[getCurrentPages().length - 1];
    return {
      path: p && p.route,
      phase: p && p.director ? p.director.phase : 'no-director',
      shot: p && p.debugShot ? p.debugShot() : null,
      hint: p && p.data ? p.data.hint : '',
      summary: !!(p && p.data && p.data.summary),
    };
  });
}

async function spot(miniProgram, id) {
  return miniProgram.evaluate((target) => {
    const p = getCurrentPages()[getCurrentPages().length - 1];
    if (!p || !p.debugHotspots) return null;
    const spots = p.debugHotspots() || [];
    const hit = spots.find((s) => s.id === target);
    return hit ? { id: hit.id, x: hit.x, y: hit.y, radius: hit.radius } : null;
  }, id);
}

function touchPoint(id, x, y) {
  return { identifier: id, x, y, clientX: x, clientY: y };
}

async function start(gl, x, y, ts) {
  const p = touchPoint(0, x, y);
  await gl.touchstart({ touches: [p], changedTouches: [p], timeStamp: ts });
}
async function move(gl, x, y, ts) {
  const p = touchPoint(0, x, y);
  await gl.touchmove({ touches: [p], changedTouches: [p], timeStamp: ts });
}
async function end(gl, x, y, ts) {
  const p = touchPoint(0, x, y);
  await gl.touchend({ touches: [], changedTouches: [p], timeStamp: ts });
}

async function assertPhase(miniProgram, expected, label) {
  const state = await pageState(miniProgram);
  console.log(`[${label}]`, JSON.stringify(state));
  if (state.phase !== expected) throw new Error(`${label}: expected ${expected}, got ${state.phase}`);
  return state;
}

(async () => {
  const miniProgram = await automator.connect({ wsEndpoint: 'ws://localhost:9420' });
  const logs = [];
  miniProgram.on('exception', (e) => logs.push(String(e && (e.message || e)).slice(0, 240)));
  const snapshot = await miniProgram.evaluate(() => JSON.stringify(wx.getStorageSync('jiegehuo_save') || null));

  try {
    // Enter through the real home route so model package bootstrapping and quota checks stay covered.
    await miniProgram.reLaunch('/pages/index/index');
    await sleep(1300);
    let page = await miniProgram.currentPage();
    await miniProgram.evaluate(() => {
      const d = wx.getStorageSync('jiegehuo_save') || {};
      d.ageConfirmed = true;
      wx.setStorageSync('jiegehuo_save', d);
      const real = Date.now;
      globalThis.__ritualV3RealNow = real;
      // A day ahead clears a cached dayUsed through the app's normal settlement path.
      Date.now = () => real() + 28 * 3600 * 1000;
    });
    await page.setData({ ageConfirmed: true, canStart: true });

    for (let i = 0; i < 3; i++) {
      const btn = await page.$('.main-btn');
      if (!btn) break;
      await btn.tap(); await sleep(1800);
      page = await miniProgram.currentPage();
      if (page.path === 'pkg-ritual/ritual/ritual') break;
    }
    page = await miniProgram.currentPage();
    if (page.path !== 'pkg-ritual/ritual/ritual') throw new Error(`ritual route not reached: ${page.path}`);
    await miniProgram.evaluate(() => { if (globalThis.__ritualV3RealNow) Date.now = globalThis.__ritualV3RealNow; });

    const gl = await page.$('#gl');
    if (!gl || typeof gl.touchstart !== 'function') throw new Error('WebGL touch surface unavailable');

    // OPENING is visual-only and locks input for ~1s. Verify it exists, then wait for PICK_OBJECT.
    await sleep(250);
    let state = await pageState(miniProgram);
    console.log('[OPENING]', JSON.stringify(state));
    if (state.shot !== 'OPENING') throw new Error(`expected OPENING shot, got ${state.shot}`);
    await sleep(1050);
    state = await assertPhase(miniProgram, 'PICK', 'PICK');
    if (state.shot !== 'PICK_OBJECT') throw new Error(`expected PICK_OBJECT, got ${state.shot}`);

    // PICK: tap the actual projected lighter, not a hard-coded coordinate.
    let p = await spot(miniProgram, 'lighter');
    if (!p) throw new Error('lighter hotspot missing');
    await start(gl, p.x, p.y, 1000); await sleep(80); await end(gl, p.x, p.y, 1080); await sleep(520);
    state = await assertPhase(miniProgram, 'STRIKE', 'STRIKE');
    if (state.shot !== 'STRIKE_CLOSEUP') throw new Error(`expected STRIKE_CLOSEUP, got ${state.shot}`);

    // STRIKE: wheel should now be a close-up. Swipe upward through the real wheel anchor.
    p = await spot(miniProgram, 'wheel');
    if (!p) throw new Error('wheel hotspot missing');
    await start(gl, p.x, p.y + Math.min(32, p.radius * .55), 2000);
    await sleep(55); await move(gl, p.x + 1, p.y - 34, 2055);
    await sleep(70); await move(gl, p.x + 1, p.y - 92, 2125);
    await sleep(50); await end(gl, p.x + 1, p.y - 100, 2175); await sleep(620);
    state = await assertPhase(miniProgram, 'LIGHT', 'LIGHT');
    if (state.shot !== 'LIGHT_COMPOSE') throw new Error(`expected LIGHT_COMPOSE, got ${state.shot}`);

    // LIGHT: start on ember and drag the actual cigarette toward the actual wick.
    // Because the cigarette follows at 72%, move slightly beyond the wick along the same vector.
    let ember = await spot(miniProgram, 'ember');
    let wick = await spot(miniProgram, 'wick');
    if (!ember || !wick) throw new Error('LIGHT anchors missing');
    await start(gl, ember.x, ember.y, 3000);
    const vx = wick.x - ember.x, vy = wick.y - ember.y;
    for (let i = 1; i <= 5; i++) {
      const factor = (i / 5) * 1.34;
      await sleep(55);
      await move(gl, ember.x + vx * factor, ember.y + vy * factor, 3000 + i * 55);
    }
    // The final move should have engaged LIGHT_CONTACT magnetism. Hold through the 390ms dwell.
    await sleep(520);
    state = await pageState(miniProgram);
    console.log('[LIGHT contact]', JSON.stringify(state));
    if (state.phase !== 'SMOKE') throw new Error(`direct light did not commit: ${state.phase}`);
    await end(gl, wick.x, wick.y, 3900); await sleep(620);
    state = await assertPhase(miniProgram, 'SMOKE', 'SMOKE');
    if (state.shot !== 'SMOKE_HERO') throw new Error(`expected SMOKE_HERO, got ${state.shot}`);

    // SMOKE: one stationary hold, then release. Release itself emits the soft exhale.
    p = await spot(miniProgram, 'cigarette');
    if (!p) throw new Error('smoke cigarette anchor missing');
    await start(gl, p.x, p.y, 4500); await sleep(480); await end(gl, p.x, p.y, 4980); await sleep(350);
    await assertPhase(miniProgram, 'SMOKE', 'SMOKE after breath');

    // END gesture: drag downward to reveal the tray, then continuously steer the ember into its live anchor.
    ember = await spot(miniProgram, 'ember');
    if (!ember) throw new Error('ember missing before stub');
    await start(gl, ember.x, ember.y, 5400);
    await sleep(60); await move(gl, ember.x, ember.y + 72, 5460);
    await sleep(100);
    let tray = await spot(miniProgram, 'ashtray');
    if (!tray) {
      await move(gl, ember.x, ember.y + 130, 5560); await sleep(120);
      tray = await spot(miniProgram, 'ashtray');
    }
    if (!tray) throw new Error('ashtray did not reveal during downward drag');
    await move(gl, tray.x, tray.y, 5680); await sleep(140);
    // Projected anchors update as the weighted cigarette catches up; make one correction pass.
    tray = await spot(miniProgram, 'ashtray');
    ember = await spot(miniProgram, 'ember');
    if (tray && ember) await move(gl, tray.x + (tray.x - ember.x) * .35, tray.y + (tray.y - ember.y) * .35, 5820);
    await sleep(760); // crosses 560ms STUB hold without ending the same touch
    state = await pageState(miniProgram);
    console.log('[STUB/ARCHIVE]', JSON.stringify(state));
    if (state.phase !== 'ARCHIVE') throw new Error(`expected ARCHIVE after tray hold, got ${state.phase}`);
    await end(gl, tray ? tray.x : ember.x, tray ? tray.y : ember.y, 6600); await sleep(700);

    state = await pageState(miniProgram);
    if (!state.summary) throw new Error('archive summary did not appear');
    const summaryButton = await page.$('.summary .v2-action');
    if (summaryButton) { await summaryButton.tap(); await sleep(700); }
    page = await miniProgram.currentPage();
    console.log('[DONE]', page.path, 'exceptions=', logs.length);
    if (logs.length) console.log(logs.slice(0, 6));
  } finally {
    try { await miniProgram.reLaunch('/pages/index/index'); await sleep(700); } catch (_) {}
    if (snapshot) {
      await miniProgram.evaluate((s) => wx.setStorageSync('jiegehuo_save', JSON.parse(s)), snapshot)
        .catch((e) => console.log('[warn] restore failed:', e.message));
    }
    await miniProgram.disconnect();
  }
})().catch((e) => { console.error('RITUAL_V3_AUTOMATOR_FAIL:', e && (e.stack || e.message || e)); process.exit(1); });
