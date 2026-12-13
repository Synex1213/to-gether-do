'use strict';
// One invitation and two independent seat credentials. No account, pair or read receipt.
const { randomBytes, createHash } = require('node:crypto');
const { Router } = require('express');
const { one, query } = require('../db');
const wrap = require('../wrap');
const router = Router();
const token = () => randomBytes(24).toString('base64url');
const valid = s => typeof s === 'string' && /^[A-Za-z0-9_-]{32}$/.test(s);
const digest = s => createHash('sha256').update(s).digest('hex');
const duration = n => [15, 30, 60, 120].includes(n);
const gone = res => res.status(410).json({ error: '这次邀请已结束或座位已被认领。' });
const invalid = res => res.status(400).json({ error: '请检查座位、时长和留言。' });
const creates = new Map();
const cleanup = async () => {
  const now = new Date();
  await query('DELETE FROM lamp_rooms WHERE host_end <= $1 AND (guest_end IS NULL OR guest_end <= $1)', [now]);
  await query("UPDATE lamp_rooms SET note = '' WHERE host_end <= $1 AND note <> ''", [now]);
};
setInterval(() => {
  creates.clear();
  cleanup().catch(() => console.warn('Lamp cleanup deferred'));
}, 60000).unref();

function view(row, role) {
  const now = Date.now();
  const hostEnd = +new Date(row.host_end);
  const guestEnd = row.guest_end ? +new Date(row.guest_end) : 0;
  if (Math.max(hostEnd, guestEnd) <= now) return null;
  return { role, claimed: !!row.guest_key, seat: row.seat, note: hostEnd > now ? row.note : '', hostEnd, guestEnd, now };
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!req.is('application/json') || !req.body || Array.isArray(req.body)) return invalid(res);
  next();
});

router.post('/create', wrap(async (req, res) => {
  const { note, seat, minutes } = req.body;
  if (typeof note !== 'string' || note.length > 80 || !['left','right'].includes(seat) || !duration(minutes)) return invalid(res);
  const count = creates.get(req.ip) || 0;
  if (count >= 30 || creates.size > 5000) return res.status(429).json({ error: '请稍后再留灯。' });
  creates.set(req.ip, count + 1);
  const invite = token(), key = token();
  const row = await one(
    'INSERT INTO lamp_rooms (invite, owner_key, seat, note, host_end) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [digest(invite), digest(key), seat, note.trim(), new Date(Date.now() + minutes * 60000)]);
  res.status(201).json({ ...view(row, 'host'), invite, key });
}));

// Credentials travel only in the JSON body. The public link contains just the invite in its fragment.
router.post('/view', wrap(async (req, res) => {
  const { invite, key } = req.body;
  if (!valid(invite)) return gone(res);
  const row = await one('SELECT * FROM lamp_rooms WHERE invite = $1', [digest(invite)]);
  if (!row) return gone(res);
  const hash = valid(key) ? digest(key) : '';
  const role = hash === row.owner_key ? 'host' : hash === row.guest_key ? 'guest' : 'visitor';
  if (role === 'visitor' && (row.guest_key || +new Date(row.host_end) <= Date.now())) return gone(res);
  const result = view(row, role);
  return result ? res.json(result) : gone(res);
}));

router.post('/join', wrap(async (req, res) => {
  const { invite, key, minutes } = req.body;
  if (!valid(invite) || !valid(key) || invite === key || !duration(minutes)) return invalid(res);
  const now = new Date();
  const row = await one(
    `UPDATE lamp_rooms SET guest_key = $2, guest_end = $3
     WHERE invite = $1 AND guest_key IS NULL AND owner_key <> $2 AND host_end > $4 RETURNING *`,
    [digest(invite), digest(key), new Date(+now + minutes * 60000), now]);
  if (row) return res.json(view(row, 'guest'));
  return gone(res);
}));

router.post('/leave', wrap(async (req, res) => {
  const { invite, key } = req.body;
  if (!valid(invite) || !valid(key)) return gone(res);
  const args = [digest(invite), digest(key)];
  // A host can revoke the invitation. A guest can extinguish only their own light.
  const removed = await one('DELETE FROM lamp_rooms WHERE invite = $1 AND owner_key = $2 RETURNING invite', args);
  if (!removed) {
    const left = await one('UPDATE lamp_rooms SET guest_end = NULL WHERE invite = $1 AND guest_key = $2 RETURNING invite', args);
    if (!left) return gone(res);
  }
  return res.json({ ended: true });
}));
module.exports = router;
