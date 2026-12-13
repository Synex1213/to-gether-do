'use strict';
// Run with node. The Electron child uses a disposable profile and a loopback-only API.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

async function launch() {
  Object.assign(process.env, { NODE_ENV:'test', HOST:'127.0.0.1', PORT:'0' });
  delete process.env.DATABASE_URL;
  delete process.env.JWT_SECRET;
  const server = await require('../src/server');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'tickalong-smoke-'));
  try {
    const apiBase = 'http://127.0.0.1:' + server.address().port;
    fs.writeFileSync(path.join(profile,'config.json'),JSON.stringify({ apiBase, autoLaunch:false, alwaysOnTop:false }));
    const code = await new Promise((resolve,reject) => {
      const child = spawn(require('electron'), [__filename, '--user-data-dir=' + profile],
        { stdio:'inherit', env:{...process.env, TA_TEST_PROFILE:profile}, timeout:45000 });
      child.once('error',reject);
      child.once('exit',resolve);
    });
    assert.equal(code,0);
  } finally {
    server.close();
    fs.rmSync(profile,{recursive:true, force:true, maxRetries:4, retryDelay:500});
  }
}

async function exercise() {
  const { app, BrowserWindow } = require('electron');
  const profile = process.env.TA_TEST_PROFILE;
  assert.ok(profile);
  app.setPath('userData',profile);
  app.disableHardwareAcceleration();
  const firstWindow = new Promise(resolve => app.once('browser-window-created',(_event,win) => resolve(win)));
  require('../main');
  const win = await firstWindow;
  const run = (window,script) => window.webContents.executeJavaScript(script,true);
  async function until(check) {
    for (let i=0;i<90;i++) { if (await check()) return; await delay(160); }
    throw Error('Expected desktop state not reached');
  }
  await until(() => run(win, '!!document.querySelector(".auth-scene")'));
  await run(win, 'document.querySelector(".auth-scene").click()');
  const second = () => BrowserWindow.getAllWindows().find(w=>w!==win);
  await until(second);
  const room = second();
  await until(() => run(room,'document.getElementById("title")?.textContent === "给你留一盏灯"'));
  assert.equal(await run(room,'typeof window.widget'),'undefined');
  await run(room,'document.getElementById("suggest").click();document.getElementById("action").click()');
  await until(() => run(room,'document.getElementById("title").textContent === "靠窗的位置留好了"'));
  await run(room,'document.getElementById("exit").click();document.getElementById("confirm").click()');
  await until(() => run(room,'document.getElementById("title").textContent === "邀请已撤回"'));
  console.log('Native guest room created and revoked, no account bridge.');
  app.exit(0);
}
if (process.versions.electron) {
  exercise().catch(err=>{ console.error(err); require('electron').app.exit(1); });
} else {
  launch().catch(err=>{ console.error(err); process.exitCode=1; });
}
