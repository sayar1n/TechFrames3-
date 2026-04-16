// Точка входа
const { getConfig } = require('./config');
const createApp = require('./app');

const config = getConfig();
const { app } = createApp(config);

app.listen(config.port, () => {
  console.log(`Сервер запущен на порту ${config.port}`);
  console.log(`Режим: ${config.mode}`);
  console.log(`Доверенные источники: ${config.trustedOrigins.join(', ')}`);
  console.log(`Лимит: ${config.rateLimit} запросов за ${config.windowMs/1000} с`);
});