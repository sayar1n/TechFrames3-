function addSecurityHeaders(req, res, next) {
  res.setHeader('X-Frame-Options', 'DENY'); // запрещаем фреймы
  res.setHeader('X-Content-Type-Options', 'nosniff'); // запрещаем вставку скриптов
  next();
}
// Защитные заголовки для CORS 
function trustedOriginMiddleware(config) {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (!origin) return next();
    if (config.trustedOrigins.includes(origin) || config.trustedOrigins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      return next();
    }
    const message = config.mode === 'educational'
      ? `Доступ с источника ${origin} запрещён`
      : 'Forbidden';
    res.status(403).json({ error: message });
  };
}

module.exports = { addSecurityHeaders, trustedOriginMiddleware };