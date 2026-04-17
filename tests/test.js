const http = require('http');
const { getConfig } = require('../src/config');
const createApp = require('../src/app');

let server = null;

// Проверка, свободен ли порт
function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = http.createServer()
      .once('error', (err) => resolve(err.code !== 'EADDRINUSE'))
      .once('listening', () => {
        tester.close(() => resolve(true));
      })
      .listen(port);
  });
}

// Найти свободный порт, начиная с preferred
async function findFreePort(preferred) {
  for (let port = preferred; port < preferred + 100; port++) {
    if (await isPortFree(port)) return port;
  }
  return preferred + 100;
}

function request(port, method, path, origin, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: port,
      path: path,
      method: method,
      headers: {}
    };
    if (origin) options.headers.origin = origin;
    if (body) options.headers['Content-Type'] = 'application/json';
    
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch(e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', (err) => {
      resolve({ status: 0, body: { error: err.code } });
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function startServer(config, portOverride = null) {
  const { app } = createApp(config);
  const port = portOverride || config.port;
  return new Promise((resolve, reject) => {
    server = app.listen(port, () => resolve(server));
    server.on('error', reject);
  });
}

function stopServer() {
  return new Promise((resolve) => {
    if (server) {
      server.close(() => {
        server = null;
        setTimeout(resolve, 500);
      });
    } else {
      resolve();
    }
  });
}

async function runTests() {
  console.log('=== Тест 1: Приоритет настроек (аргументы > env > файл) ===');
  const origArgv = process.argv.slice();
  
  // Находим свободные порты для тестов
  const portCli = await findFreePort(5050);   // вместо 5000
  const portEnv = await findFreePort(3002);
  const portFile = 3000; // оставим 3000, если свободен, иначе найдём
  const actualPortFile = await findFreePort(portFile);
  
  console.log(`  Используем порт для CLI: ${portCli}, для env: ${portEnv}, для файла: ${actualPortFile}`);
  
  // Тест приоритета: аргумент CLI
  process.argv.push(`--port=${portCli}`, '--mode=production');
  process.env.APP_PORT = String(portEnv);
  const config = getConfig();
  console.log(`  Порт из конфига: ${config.port} (ожидается ${portCli}, аргумент выше env)`);
  console.log(`  Режим: ${config.mode} (ожидается production)`);
  
  await startServer(config);
  const healthCheck = await request(config.port, 'GET', '/', null);
  if (healthCheck.status === 200) {
    console.log(`  Сервер отвечает на порту ${config.port} (CLI)`);
  } else {
    console.log(`  Сервер не отвечает на порту ${config.port}`);
  }
  await stopServer();
  
  // Тест приоритета: env над файлом
  delete process.env.APP_PORT;
  process.env.APP_PORT = String(portEnv);
  process.argv = origArgv.slice(); // убираем аргументы CLI
  const configEnv = getConfig();
  console.log(`  Порт из env: ${configEnv.port} (ожидается ${portEnv})`);
  await startServer(configEnv);
  const healthCheckEnv = await request(portEnv, 'GET', '/', null);
  if (healthCheckEnv.status === 200) {
    console.log(`  Сервер отвечает на порту ${portEnv} (env)`);
  }
  await stopServer();
  
  // Возврат к исходному состоянию
  process.argv = origArgv;
  delete process.env.APP_PORT;
  delete process.env.APP_MODE;

  console.log('\n=== Тест 2: Некорректные настройки останавливают запуск ===');
  const originalExit = process.exit;
  process.exit = (code) => { throw new Error(`exit(${code})`); };
  try {
    process.env.APP_PORT = '99999';
    getConfig();
    console.log('  Сервер запустился с неверным портом');
  } catch(e) {
    console.log('  Запуск остановлен (неверный порт 99999)');
  }
  process.exit = originalExit;
  delete process.env.APP_PORT;

  console.log('\n=== Тест 3: Блокировка недоверенного источника ===');
  const cfg = getConfig();
  // Находим свободный порт для теста
  const testPort = await findFreePort(3000);
  cfg.port = testPort;
  cfg.trustedOrigins = [`http://localhost:${testPort}`]; // добавляем текущий порт

  await startServer(cfg, testPort);

  const resEvil = await request(testPort, 'GET', '/items', 'http://evil.com');
  console.log(`  Недоверенный origin → статус ${resEvil.status} (ожидается 403)`);

  const resGood = await request(testPort, 'GET', '/items', `http://localhost:${testPort}`);
  console.log(`  Доверенный origin → статус ${resGood.status} (ожидается 200)`);

await stopServer();

  console.log('\n=== Тест 4: Rate limiting (общий лимит) ===');
  await startServer(cfg, actualPortFile);
  const limit = cfg.rateLimit;
  console.log(`  Отправка ${limit + 1} запросов с задержкой 30 мс...`);
  for (let i = 1; i <= limit + 1; i++) {
    const res = await request(actualPortFile, 'GET', '/items', null);
    if (i <= limit) {
      if (res.status !== 200) {
        console.log(`  Запрос ${i}: неожиданный статус ${res.status}`);
      }
    } else {
      console.log(`  Запрос ${i} (превышение лимита): статус ${res.status}`);
    }
    await new Promise(r => setTimeout(r, 30));
  }
  await stopServer();

  console.log('\n=== Тест 5: Защитные заголовки ===');
  await startServer(cfg, actualPortFile);
  const options = {
    hostname: 'localhost',
    port: actualPortFile,
    path: '/items',
    method: 'GET'
  };
  const reqGet = http.request(options, (res) => {
    console.log(`  X-Frame-Options: ${res.headers['x-frame-options'] || 'отсутствует'} (ожидается DENY)`);
    console.log(`  X-Content-Type-Options: ${res.headers['x-content-type-options'] || 'отсутствует'} (ожидается nosniff)`);
    stopServer().then(() => {});
  });
  reqGet.end();
  await new Promise(resolve => setTimeout(resolve, 500));

  console.log('\n=== Тест 6: Два режима работы ===');
  const eduCfg = { ...cfg, mode: 'educational' };
  const prodCfg = { ...cfg, mode: 'production' };
  
  await startServer(eduCfg, actualPortFile);
  const notFoundEdu = await request(actualPortFile, 'GET', '/notexist', null);
  console.log(`  Учебный режим, 404: ${notFoundEdu.body.error || notFoundEdu.body}`);
  await stopServer();
  
  await startServer(prodCfg, actualPortFile);
  const notFoundProd = await request(actualPortFile, 'GET', '/notexist', null);
  console.log(`  Боевой режим, 404: ${notFoundProd.body.error || notFoundProd.body}`);
  await stopServer();

  console.log('\n=== Все тесты завершены ===');
}

runTests().catch(console.error);