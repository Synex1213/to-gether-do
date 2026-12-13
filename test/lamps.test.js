'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
Object.assign(process.env, { HOST:'127.0.0.1', PORT:'0', NODE_ENV:'test' });
delete process.env.DATABASE_URL;
const db = require('../src/db');
let server, base;
before(async () => {
  server = await require('../src/server');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
const token = () => randomBytes(24).toString('base64url');
const hash = invite => createHash('sha256').update(invite).digest('hex');
async function call(name, body, expected = 200) {
  const response = await fetch(base + '/api/lamps/' + name, {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)
  });
  if (expected) assert.equal(response.status,expected);
  assert.equal(response.headers.get('cache-control'),'no-store');
  return { status:response.status, ...await response.json() };
}
const form = { seat:'right', note:'一起来读书', minutes:30 };
const create = () => call('create',form,201);
test('mobile entry serves its own manifest, scripts and scene',async () => {
  for (const [path, type] of [['','html'],['room.js','javascript'],['room.webp','image/webp'],['room.css','text/css'],['manifest.webmanifest','manifest']]) {
    const res = await fetch(base + '/lamp/' + path);
    assert.equal(res.status,200);
    assert.ok(res.headers.get('content-type').includes(type),path);
    assert.equal(res.headers.get('referrer-policy'),'no-referrer');
    await res.arrayBuffer();
  }
});
test('viewing a link shares no credentials, account, history or read state', async () => {
  const { invite,key } = await create();
  const before = await call('view',{invite,key});
  const visitor = await call('view',{invite});
  assert.equal(visitor.role,'visitor');
  assert.equal(visitor.note,form.note);
  assert.deepEqual(Object.keys(visitor).sort(),['claimed','guestEnd','hostEnd','note','now','role','seat','status']);
  const after = await call('view',{invite,key});
  assert.deepEqual({...before,now:0},{...after,now:0});
  const [row] = await db.query('SELECT * FROM lamp_rooms WHERE invite=$1',[hash(invite)]);
  assert.equal(row.owner_key,hash(key));
  assert.equal(row.guest_key,null);
  assert.deepEqual(await db.query('SELECT * FROM pairs'),[]);
});
test('only one visitor can take the seat; ending a guest seat cannot revoke the host', async () => {
  const host = await create(), invite = host.invite;
  const keys = [token(),token()];
  const attempts = await Promise.all(keys.map(key=>call('join',{invite,key,minutes:15},0)));
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,410]);
  const key = keys[attempts.findIndex(r=>r.status===200)];
  assert.equal((await call('view',{invite,key})).role,'guest');
  await call('view',{invite},410);
  await call('leave',{invite,key:token()},410);
  await call('leave',{invite,key});
  const result = await call('view',host);
  assert.equal(result.role,'host');
  assert.equal(result.guestEnd,0);
  assert.equal(result.claimed,true);
  await call('join',{invite,key:token(),minutes:15},410);
});
test('host revocation invalidates both keys and the original invitation',async () => {
  const host=await create(), guest={invite:host.invite,key:token(),minutes:15};
  await call('join',guest);
  await call('leave',host);
  for (const body of [host,guest,{invite:host.invite}]) await call('view',body,410);
  assert.equal(await db.one('SELECT * FROM lamp_rooms WHERE invite=$1',[hash(host.invite)]),null);
});
test('host expiry hides the message while a longer guest light can finish',async () => {
  const host=await create(), guest={invite:host.invite,key:token(),minutes:60};
  await call('join',guest);
  const past=new Date(Date.now()-5000);
  await db.query('UPDATE lamp_rooms SET host_end=$1 WHERE invite=$2',[past,hash(host.invite)]);
  const v=await call('view',guest);
  assert.equal(v.note,''); assert.ok(v.guestEnd>v.now);
  await db.query('UPDATE lamp_rooms SET guest_end=$1 WHERE invite=$2',[past,hash(host.invite)]);
  await call('view',guest,410);
  await call('view',host,410);
});
test('old links and invalid messages cannot create or extend sharing',async () => {
  for (const overrides of [{minutes:0},{minutes:'15'},{seat:'extra'},{note:'x'.repeat(81)},{note:5}])
    await call('create',{...form,...overrides},400);
  const host=await create();
  await db.query('UPDATE lamp_rooms SET host_end=$1 WHERE invite=$2',[new Date(0),hash(host.invite)]);
  await call('join',{invite:host.invite,key:token(),minutes:30},410);
  await call('view',{invite:host.invite},410);
});
