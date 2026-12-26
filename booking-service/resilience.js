const log = require('../shared/log')('booking-service');
let failures = 0, openUntil = 0;
// timeout 2 dtk, retry 3x, circuit breaker terbuka 15 dtk setelah 3 panggilan gagal
module.exports = async function callRoom(path, requestId) {
  if (Date.now() < openUntil) { log('warn', 'circuit_open', { requestId }); throw new Error('circuit open'); }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch('http://room-service:3001' + path, { headers: { 'x-request-id': requestId }, signal: AbortSignal.timeout(2000) });
      if (r.status >= 500) throw new Error('status ' + r.status);
      failures = 0;
      return r;
    } catch (e) {
      log('warn', 'room_call_failed', { requestId, attempt, error: e.message });
      await new Promise(done => setTimeout(done, attempt * 300));
    }
  }
  if (++failures >= 3) { openUntil = Date.now() + 15000; log('error', 'circuit_opened', { requestId }); }
  throw new Error('room-service unavailable');
};
