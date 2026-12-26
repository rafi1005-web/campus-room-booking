const express = require('express');
const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET;
const log = require('../shared/log')('gateway');
const { ADMIN_PASSWORD, USER_PASSWORD } = process.env;
if (!SECRET || !ADMIN_PASSWORD || !USER_PASSWORD) throw new Error('Lengkapi file .env');
const users = { admin: { password: ADMIN_PASSWORD, role: 'admin' }, rafi: { password: USER_PASSWORD, role: 'user' }, budi: { password: USER_PASSWORD, role: 'user' } };
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.id = require('node:crypto').randomUUID();
  const path = req.originalUrl.split('?')[0];
  res.on('finish', () => log('info', 'request', { requestId: req.id, method: req.method, path, status: res.statusCode }));
  next();
});
app.post('/api/login', (req, res) => {
  const { username, password } = req.body ?? {};
  const u = Object.hasOwn(users, username) ? users[username] : null;
  if (!u || u.password !== password) return res.status(401).json({ message: 'Username atau password salah' });
  res.json({ username, role: u.role, token: jwt.sign({ sub: username, role: u.role }, SECRET, { expiresIn: '2h' }) });
});
app.use('/api', async (req, res) => {
  let user;
  try { user = jwt.verify((req.get('authorization') || '').slice(7), SECRET); }
  catch { return res.status(401).json({ message: 'Silakan login kembali' }); }
  const base = /^\/rooms(\/|\?|$)/.test(req.url) ? 'http://room-service:3001'
    : /^\/bookings(\/|\?|$)/.test(req.url) ? 'http://booking-service:3002' : null;
  if (!base) return res.status(404).json({ message: 'Tidak ditemukan' });
  try {
    const r = await fetch(base + req.url, {
      method: req.method,
      headers: { 'content-type': 'application/json', 'x-user': user.sub, 'x-role': user.role, 'x-request-id': req.id },
      body: ['GET', 'HEAD', 'DELETE'].includes(req.method) ? undefined : JSON.stringify(req.body ?? {}),
      signal: AbortSignal.timeout(10000)
    });
    res.status(r.status).type('json').send(await r.text());
  } catch (e) { log('error', 'upstream_failed', { requestId: req.id, error: e.message }); res.status(503).json({ message: 'Layanan sedang tidak tersedia' }); }
});
app.listen(3000);
