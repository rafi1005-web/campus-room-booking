const amqp = require('amqplib');
const EXCHANGE = 'campus';
async function connect() {
  for (;;) {
    try {
      const conn = await amqp.connect(process.env.RABBITMQ_URL);
      conn.on('error', () => {});
      conn.on('close', () => process.exit(1)); // Docker akan me-restart
      const ch = await conn.createConfirmChannel();
      await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
      // antrean dibuat di sini agar event tidak hilang walau consumer belum siap
      await ch.assertQueue('room.availability', { durable: true });
      await ch.bindQueue('room.availability', EXCHANGE, 'booking.*');
      return ch;
    } catch { await new Promise(r => setTimeout(r, 3000)); }
  }
}
module.exports = { connect, EXCHANGE };
