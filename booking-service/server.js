const express = require('express');
const mysql = require('mysql2/promise');
const { connect, EXCHANGE } = require('../shared/bus');
const log = require('../shared/log')('booking-service');
const callRoom = require('./resilience');
const pool = mysql.createPool({ host: 'booking-db', user: 'root', password: process.env.MYSQL_PASSWORD, database: 'bookings' });
const q = async (sql, args, c = pool) => (await c.query(sql, args))[0];
async function tx(work) {
  const c = await pool.getConnection();
  try { await c.beginTransaction(); const out = await work(c); await c.commit(); return out; }
  catch (e) { await c.rollback(); throw e; }
  finally { c.release(); }
}
async function init() {
  for (;;) {
    try {
      await q(`CREATE TABLE IF NOT EXISTS bookings(id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(50), room_id INT, room_name VARCHAR(100),
        date CHAR(10), start CHAR(5), \`end\` CHAR(5), participants INT, status VARCHAR(10), note VARCHAR(100))`);
      await q('CREATE TABLE IF NOT EXISTS outbox(id INT AUTO_INCREMENT PRIMARY KEY, type VARCHAR(30), data TEXT)');
      await q('CREATE TABLE IF NOT EXISTS room_locks(room_id INT PRIMARY KEY)');
      return;
    } catch { await new Promise(r => setTimeout(r, 3000)); }
  }
}
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  res.on('finish', () => log('info', 'request', { requestId: req.get('x-request-id'), method: req.method, path: req.path, status: res.statusCode }));
  next();
});
const emit = (c, type, b) => q('INSERT INTO outbox(type,data) VALUES(?,?)', [type, JSON.stringify(b)], c);
const startsAt = (date, time) => new Date(`${date}T${time}:00+07:00`);

app.get('/bookings', async (req, res) => {
  res.json(await q('SELECT * FROM bookings WHERE ? OR username=? ORDER BY id DESC', [req.get('x-role') === 'admin' ? 1 : 0, req.get('x-user')]));
});
app.post('/bookings', async (req, res) => {
  const { room_id, date, start, end, participants } = req.body ?? {};
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!Number.isInteger(room_id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !time.test(start) || !time.test(end)
    || !Number.isInteger(participants) || participants < 1 || !(startsAt(date, start) > new Date()) || start >= end)
    return res.status(400).json({ message: 'Data tidak valid: cek peserta, dan waktu harus di masa depan dengan selesai > mulai' });
  const requestId = req.get('x-request-id');
  let r;
  try { r = await callRoom(`/rooms/${room_id}`, requestId); }
  catch { return res.status(503).json({ message: 'Room Service sedang tidak tersedia, coba lagi nanti' }); }
  if (!r.ok) return res.status(404).json({ message: 'Ruangan tidak ditemukan' });
  const room = await r.json();
  await q('INSERT IGNORE INTO room_locks VALUES(?)', [room_id]);
  const [note, saved] = await tx(async c => {
    // kunci per ruangan agar dua request bersamaan tidak lolos
    await q('SELECT * FROM room_locks WHERE room_id=? FOR UPDATE', [room_id], c);
    const clash = await q("SELECT 1 FROM bookings WHERE room_id=? AND date=? AND status='confirmed' AND start<? AND `end`>?", [room_id, date, end, start], c);
    const note = participants > room.capacity ? `Melebihi kapasitas (${room.capacity} orang)` : clash.length ? 'Jadwal bertabrakan' : null;
    const booking = { username: req.get('x-user'), room_id, room_name: room.name, date, start, end, participants, status: note ? 'rejected' : 'confirmed', note };
    const { insertId } = await q('INSERT INTO bookings SET ?', [booking], c);
    const saved = { id: insertId, ...booking };
    if (!note) await emit(c, 'booking.confirmed', { ...saved, request_id: requestId });
    return [note, saved];
  });
  res.status(note ? 409 : 201).json({ message: note ?? 'Reservasi dikonfirmasi', booking: saved });
});
app.patch('/bookings/:id/cancel', async (req, res) => {
  const result = await tx(async c => {
    const [b] = await q('SELECT * FROM bookings WHERE id=? FOR UPDATE', [req.params.id], c);
    if (!b || b.username !== req.get('x-user')) return [404, 'Reservasi tidak ditemukan'];
    if (b.status !== 'confirmed' || startsAt(b.date, b.start) <= new Date()) return [409, 'Reservasi ini tidak bisa dibatalkan'];
    await q("UPDATE bookings SET status='cancelled' WHERE id=?", [b.id], c);
    await emit(c, 'booking.cancelled', { ...b, request_id: req.get('x-request-id') });
    return [200, 'Reservasi dibatalkan'];
  });
  res.status(result[0]).json({ message: result[1] });
});

init().then(connect).then(ch => {
  const flush = async () => {
    try {
      for (const e of await q('SELECT * FROM outbox ORDER BY id')) {
        ch.publish(EXCHANGE, e.type, Buffer.from(e.data), { persistent: true });
        await ch.waitForConfirms();
        await q('DELETE FROM outbox WHERE id=?', [e.id]);
        log('info', 'event_published', { type: e.type });
      }
    } catch (e) { log('error', 'publish_failed', { error: e.message }); }
    setTimeout(flush, 500);
  };
  flush();
  app.listen(3002);
});
