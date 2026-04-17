const express = require('express');
const { addSecurityHeaders, trustedOriginMiddleware } = require('./security');
const RateLimiter = require('./rateLimiter');

function createApp(config) {
  const app = express();
  const rateLimiter = new RateLimiter(config);

  // 1. Базовые middleware
  app.use(express.json());
  app.use(addSecurityHeaders);
  app.use(trustedOriginMiddleware(config));
  
  // 2. Rate limiter – ДО всех маршрутов (ВАЖНО!)
  app.use((req, res, next) => {
    const result = rateLimiter.check(req);
    if (!result.allowed) {
      const message = config.mode === 'educational'
        ? `Превышен лимит (${config.rateLimit} запросов за ${config.windowMs/1000} с)`
        : 'Too Many Requests';
      return res.status(429).json({ error: message });
    }
    next();
  });

  // 3. Маршруты
  app.get('/', (req, res) => {
    res.json({ status: 'ok', mode: config.mode });
  });

  app.get('/items', (req, res) => {
    res.json({ items: ['item1', 'item2'] });
  });

  app.post('/items', (req, res) => {
    res.status(201).json({ created: req.body });
  });

  // 4. Обработка 404 – для всех остальных маршрутов
  app.use((req, res) => {
    const message = config.mode === 'educational' ? 'Маршрут не найден' : 'Not Found';
    res.status(404).json({ error: message });
  });

  // 5. Обработка ошибок
  app.use((err, req, res, next) => {
    console.error(err);
    const message = config.mode === 'educational' ? err.message : 'Internal Server Error';
    res.status(500).json({ error: message });
  });

  return { app, rateLimiter };
}

module.exports = createApp;