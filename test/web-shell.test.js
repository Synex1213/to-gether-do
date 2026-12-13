'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { JSDOM } = require('jsdom');

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

test('the checked-in /app/ shell is reproducible without touching the website', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tickalong-shell-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of ['scripts/sync-web-shell.js', 'widget/index.html', 'public/index.html']) {
    const copy = path.join(dir, file);
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.copyFileSync(file, copy);
  }
  execFileSync(process.execPath, ['scripts/sync-web-shell.js'], { cwd: dir });
  assert.equal(read(path.join(dir, 'public/index.html')), read('public/index.html'));
  assert.equal(read(path.join(dir, 'public/app/index.html')), read('public/app/index.html'),
    'Run npm run sync:web and review public/app/index.html');
});

test('/app/ loads the desktop scripts in order, with real JavaScript responses', async t => {
  delete process.env.DATABASE_URL;
  Object.assign(process.env, { NODE_ENV: 'test', HOST: '127.0.0.1', PORT: '0' });
  const server = await require('../src/server');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const page = await fetch(origin + '/app/');
  assert.equal(page.status, 200);
  const desktop = JSDOM.fragment(read('widget/index.html'));
  const web = JSDOM.fragment(await page.text());
  const scripts = doc => Array.from(doc.querySelectorAll('script[src]'), el => el.getAttribute('src'));
  const expected = scripts(desktop);
  assert.ok(expected.length > 0);
  const urls = scripts(web).map(src => new URL(src, page.url));
  for (const url of urls) {
    assert.equal(url.origin, origin);
    const asset = await fetch(url, { redirect: 'error' });
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') || '', /javascript/, url.pathname);
    await asset.arrayBuffer();
  }
  assert.deepEqual(urls.map(url => url.pathname), expected.map(src => '/widget/' + src));
});
