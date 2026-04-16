// приоритет чтения конфига
const fs = require('fs');
const path = require('path');

function loadFromFile() {
  try {
    const configPath = path.join(__dirname, '../config/default.json');
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    return {};
  }
}
// Загрузка конфига из переменных
function loadFromEnv() {
  return {
    port: process.env.APP_PORT ? parseInt(process.env.APP_PORT, 10) : undefined,
    mode: process.env.APP_MODE,
    trustedOrigins: process.env.APP_TRUSTED_ORIGINS ? process.env.APP_TRUSTED_ORIGINS.split(',') : undefined,
    rateLimit: process.env.APP_RATE_LIMIT ? parseInt(process.env.APP_RATE_LIMIT, 10) : undefined,
    windowMs: process.env.APP_WINDOW_MS ? parseInt(process.env.APP_WINDOW_MS, 10) : undefined
  };
}
// Загрузка конфига из аргументов
function loadFromArgs() {
  const args = {};
  process.argv.slice(2).forEach(arg => {
    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=');
      if (key === 'port') args.port = parseInt(value, 10);
      if (key === 'mode') args.mode = value;
      if (key === 'trustedOrigins') args.trustedOrigins = value.split(',');
      if (key === 'rateLimit') args.rateLimit = parseInt(value, 10);
      if (key === 'windowMs') args.windowMs = parseInt(value, 10);
    }
  });
  return args;
}
// Объединение конфигов
function mergeConfig(fileCfg, envCfg, argsCfg) {
  return {
    port: argsCfg.port ?? envCfg.port ?? fileCfg.port ?? 3000,
    mode: argsCfg.mode ?? envCfg.mode ?? fileCfg.mode ?? 'educational',
    trustedOrigins: argsCfg.trustedOrigins ?? envCfg.trustedOrigins ?? fileCfg.trustedOrigins ?? [],
    rateLimit: argsCfg.rateLimit ?? envCfg.rateLimit ?? fileCfg.rateLimit ?? 50,
    windowMs: argsCfg.windowMs ?? envCfg.windowMs ?? fileCfg.windowMs ?? 60000
  };
}
// Валидация конфигурации
function validateConfig(config) {
  const errors = [];
  if (typeof config.port !== 'number' || config.port < 1 || config.port > 65535)
    errors.push('port должен быть числом от 1 до 65535');
  if (!['educational', 'production'].includes(config.mode))
    errors.push('mode должен быть "educational" или "production"');
  if (!Array.isArray(config.trustedOrigins) || config.trustedOrigins.length === 0)
    errors.push('trustedOrigins должен быть непустым массивом');
  if (typeof config.rateLimit !== 'number' || config.rateLimit < 1)
    errors.push('rateLimit должен быть положительным числом');
  if (typeof config.windowMs !== 'number' || config.windowMs < 1000)
    errors.push('windowMs должен быть числом >= 1000');
  return errors;
}

function getConfig() {
  const fileCfg = loadFromFile();
  const envCfg = loadFromEnv();
  const argsCfg = loadFromArgs();
  const config = mergeConfig(fileCfg, envCfg, argsCfg);
  const errors = validateConfig(config);
  if (errors.length) {
    console.error('Ошибки конфигурации:');
    errors.forEach(e => console.error(`  - ${e}`));
    process.exit(1);
  }
  return config;
}

module.exports = { getConfig };