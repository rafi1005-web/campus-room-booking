module.exports = service => (level, event, data = {}) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), level, service, event, ...data }));
