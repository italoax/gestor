// Run only against the disposable MariaDB lab, never against the application's .env.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';

const port = Number(process.env.SQLI_LAB_PORT || 13316);
assert(Number.isInteger(port) && port > 1024 && port !== 3306);
const directory = await mkdtemp(path.join(tmpdir(), 'gestor-sqli-config-'));
const envFile = path.join(directory, 'empty.env');
await writeFile(envFile, '');
const database = 'gestor_sqli_' + randomBytes(6).toString('hex');
// Remove inherited settings before any application module can load dotenv.
for (const key of Object.keys(process.env)) {
  if (/^(DB_|DATABASE_URL$|DATA_ENCRYPTION_|GESTOR_|SESSION_|COOKIE_|LOCAL_MODE$|NODE_ENV$|MIGRATION_ENVIRONMENT$)/.test(key))
    delete process.env[key];
}
Object.assign(process.env, {
  GESTOR_ENV_FILE: envFile, NODE_ENV: 'development', LOCAL_MODE: 'true',
  DB_HOST: '127.0.0.1', DB_PORT: String(port), DB_USER: 'root',
  DB_NAME: database, DB_PASSWORD: '', DB_SSL: 'false',
  RUN_AUTOMATIONS: 'false', SESSION_SECRET: randomBytes(32).toString('hex'),
  COOKIE_SECURE: 'false', APP_URL: 'http://127.0.0.1',
});

const admin = await mysql.createConnection({ host: '127.0.0.1', port, user: 'root' });
const [identity]: any = await admin.query('SELECT @@datadir AS directory, @@version AS version, @@sql_mode AS sqlMode');
assert(/gestor-sqli-lab-20261112/i.test(identity[0].directory), 'Refusing a server outside the disposable lab');
await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
await admin.changeUser({ database });

const results: any[] = [];
const sqlErrors: any[] = [];
const observations: any[] = [];
let app: any;
let db: any;
let executedQueries = 0;
async function check(name: string, action: () => Promise<unknown>) {
  const started = performance.now();
  try {
    await action();
    results.push({ name, passed: true, elapsedMs: Math.round(performance.now() - started) });
  } catch (error: any) {
    results.push({ name, passed: false, error: error.message, elapsedMs: Math.round(performance.now() - started) });
    console.error('FAIL: ' + name + ': ' + error.message);
  }
}

try {
  const statements = [
    `CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(190), username VARCHAR(190), email VARCHAR(190), password_hash VARCHAR(190), is_admin INT DEFAULT 0, session_version INT DEFAULT 0, mensagem_pagamento_padrao_id INT)`,
    `CREATE TABLE clientes (id INT PRIMARY KEY, user_id INT, nome VARCHAR(255), user VARCHAR(190), senha VARCHAR(190), telefone VARCHAR(190), email VARCHAR(190), vencimento DATE, plano VARCHAR(255), servidor VARCHAR(255), aplicativo VARCHAR(255), dispositivo VARCHAR(255), valor DECIMAL(10,2), status VARCHAR(20) DEFAULT 'Ativo', arquivado INT DEFAULT 0, portal_bloqueado INT DEFAULT 0, plano_adicional JSON, pagamento_curto VARCHAR(32), pagamento_token VARCHAR(64), telas INT DEFAULT 1, creditos_gastos DECIMAL(10,2), pago_em DATETIME, valor_pago DECIMAL(10,2), forma_pagamento VARCHAR(190), custo_pagamento DECIMAL(10,2), observacao_pagamento TEXT, captacao VARCHAR(190), aniversario DATE, link_m3u TEXT, time_cliente VARCHAR(190), telefone_secundario VARCHAR(190), observacoes TEXT, data_inicio DATE, hora_vencimento VARCHAR(20), pontos_fidelidade INT, enviar_boas_vindas INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE aplicativos (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT, nome VARCHAR(255), descricao TEXT, valor_renovacao DECIMAL(10,2), status VARCHAR(20))`,
    `CREATE TABLE dispositivos LIKE aplicativos`,
    `CREATE TABLE planos (id INT PRIMARY KEY, user_id INT, nome VARCHAR(255), credito_gastos INT, periodo INT, tipo VARCHAR(20), ativo INT)`,
    `CREATE TABLE servidores (id INT PRIMARY KEY, user_id INT, nome VARCHAR(255), valor_cred DECIMAL(10,2), sessao VARCHAR(190), url_renovacao TEXT)`,
    `CREATE TABLE mensagens (id INT PRIMARY KEY, user_id INT, titulo VARCHAR(190), mensagem TEXT, media_tipo VARCHAR(20), media_path TEXT)`,
    `CREATE TABLE whatsapp_devices (id INT PRIMARY KEY, user_id INT, nome VARCHAR(190), sessao VARCHAR(190), principal INT)`,
    `CREATE TABLE transacoes (id INT PRIMARY KEY, user_id INT, cliente_id INT, cliente_nome VARCHAR(255), descricao TEXT, plano VARCHAR(255), servidor VARCHAR(255), forma_pagamento VARCHAR(190), data DATETIME, telas INT, creditos DECIMAL(10,2), custo DECIMAL(10,2), valor_venda DECIMAL(10,2), lucro DECIMAL(10,2), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE auth_login_attempts (user_id INT PRIMARY KEY, attempts INT, reset_at BIGINT)`,
    `CREATE TABLE client_activity (id INT PRIMARY KEY, user_id INT, cliente_id INT, tipo VARCHAR(24), titulo VARCHAR(190), detalhe TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE pagamentos (id INT PRIMARY KEY, user_id INT, cliente_id INT, valor DECIMAL(10,2), pago_em DATETIME, renovado_em DATETIME, status VARCHAR(30))`,
    `CREATE TABLE automation_delivery_attempts (id INT PRIMARY KEY, user_id INT, cliente_id INT, regra_titulo VARCHAR(190), status VARCHAR(30), iniciado_em DATETIME)`,
  ];
  for (const sql of statements) await admin.query(sql);
  const bcrypt = (await import('bcryptjs')).default;
  const password = 'Lab-only-' + randomBytes(12).toString('hex');
  const hash = await bcrypt.hash(password, 4);
  await admin.execute('INSERT INTO users (id,name,username,password_hash,is_admin) VALUES (1,?,?,?,0),(2,?,?,?,1)', ['Lab One','lab_one',hash,'Lab Two','lab_two',hash]);
  await admin.query(`INSERT INTO clientes (id,user_id,nome,user,senha,telefone,email,vencimento,plano,servidor,aplicativo,valor,pagamento_curto,pagamento_token) VALUES (101,1,'OWN_CLIENT','iptv_one','lab_iptv_password','5511999990001','one@example.invalid','2026-12-01','Plano A','Servidor A','App A',30,'abcdefghijklmnop','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),(202,2,'OTHER_TENANT_SENTINEL','iptv_two','other_tenant_password','5511999990002','two@example.invalid','2026-12-01','Plano B','Servidor B','App B',60,'qrstuvwxyzABCDEF','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')`);
  for (const table of ['aplicativos', 'dispositivos']) {
    await admin.query('INSERT INTO ?? (id,user_id,nome,descricao,status,valor_renovacao) VALUES (101,1,?,?,?,10),(202,2,?,?,?,20)', [table, 'Own catalog', 'own', 'Ativo', 'OTHER_TENANT_SENTINEL', 'other', 'Ativo']);
  }
  await admin.query(`INSERT INTO planos (id,user_id,nome,periodo,tipo,ativo) VALUES (1,1,'Plano A',30,'dias',1),(2,2,'OTHER_TENANT_SENTINEL',30,'dias',1)`);
  await admin.query(`INSERT INTO servidores (id,user_id,nome,valor_cred) VALUES (1,1,'Servidor A',1),(2,2,'OTHER_TENANT_SENTINEL',1)`);
  await admin.query(`INSERT INTO transacoes (id,user_id,cliente_id,cliente_nome,descricao,plano,servidor,forma_pagamento,data,telas,creditos,custo,valor_venda,lucro) VALUES (101,1,101,'OWN_CLIENT','Own transaction','Plano A','Servidor A','PIX','2026-11-12 12:00:00',1,1,1,30,29),(202,2,202,'OTHER_TENANT_SENTINEL','OTHER_TENANT_SENTINEL','Plano B','Servidor B','PIX','2026-11-12 12:00:00',1,1,1,60,59)`);

  const databaseModule = await import('../../src/db/mysql.ts');
  db = databaseModule.db;
  const queryRows = async (sql: string, params?: any) => {
    executedQueries++;
    try { return await databaseModule.queryRows(sql, params); }
    catch (error: any) { sqlErrors.push({ code: error.code, operation: 'query' }); throw error; }
  };
  const queryOne = async (sql: string, params?: any) => (await queryRows(sql, params))[0] ?? null;
  const execute = async (sql: string, params?: any) => {
    executedQueries++;
    try { return await databaseModule.execute(sql, params); }
    catch (error: any) { sqlErrors.push({ code: error.code, operation: 'execute' }); throw error; }
  };
  const { createLoginAttempts } = await import('../../src/services/auth/loginAttempts.ts');
  const { createPortalWorkflow } = await import('../../src/workflows/portal.ts');
  const { createTransactionsWorkflow } = await import('../../src/workflows/transactions.ts');
  const { aplicativosConfig, dispositivosConfig } = await import('../../src/config/catalogs.ts');
  const { NestFactory } = await import('@nestjs/core');
  const { Module } = await import('@nestjs/common');
  const { BACKEND_RUNTIME } = await import('../../apps/api/src/runtime.ts');
  const { AuthController } = await import('../../apps/api/src/auth/auth.controller.ts');
  const { AuthService } = await import('../../apps/api/src/auth/auth.service.ts');
  const { CatalogController } = await import('../../apps/api/src/catalogs/catalog.controller.ts');
  const { CatalogService } = await import('../../apps/api/src/catalogs/catalog.service.ts');
  const { ClientsController } = await import('../../apps/api/src/clients/clients.controller.ts');
  const { ClientsService } = await import('../../apps/api/src/clients/clients.service.ts');
  const { ClientMutationsService } = await import('../../apps/api/src/clients/client-mutations.service.ts');
  const { PortalController } = await import('../../apps/api/src/features/portal/portal.controller.ts');
  const { PortalService } = await import('../../apps/api/src/features/portal/portal.service.ts');
  const { PortalAuthGuard } = await import('../../apps/api/src/features/portal/portal.guard.ts');
  const { TransactionsController } = await import('../../apps/api/src/features/transactions/transactions.controller.ts');
  const { TransactionsService } = await import('../../apps/api/src/features/transactions/transactions.service.ts');
  const { CatalogAuthGuard } = await import('../../apps/api/src/catalogs/catalog.guard.ts');
  const { ClientsAuthGuard } = await import('../../apps/api/src/clients/clients.guard.ts');
  const { CatalogExceptionFilter } = await import('../../apps/api/src/catalogs/catalog.filter.ts');
  const { csrfMiddleware } = await import('../../src/middleware/csrf.ts');
  const { createErrorHandler } = await import('../../src/middleware/errorHandler.ts');
  const express = (await import('express')).default;
  const session = (await import('express-session')).default;
  const flash = (await import('connect-flash')).default;
  const runtime: any = {
    auth: { queryOne, comparePassword: bcrypt.compare, loginAttempts: createLoginAttempts({ queryOne, execute }), logger: { log() {}, warn() {} } },
    catalogs: { queryRows, queryOne, execute, configs: { aplicativos: aplicativosConfig, dispositivos: dispositivosConfig }, jaSemeou: async () => true, marcarSemeado: async () => {} },
    clients: { queryRows, queryOne, execute, listPendingRenewals: async () => [], paymentUrl: async () => null },
    features: {
      portal: createPortalWorkflow({ queryRows, queryOne, execute, escolherProvedor: async () => null, caminhoPagamento: () => '', escolhasRenovacao: async () => [], lerPlanoAdicional: () => null }),
      transactions: createTransactionsWorkflow({ queryRows, execute }),
    },
    handleError: createErrorHandler('production'),
  };
  class LabModule {}
  Module({})(LabModule);
  app = await NestFactory.create({
    module: LabModule,
    controllers: [AuthController, CatalogController, ClientsController, PortalController, TransactionsController],
    providers: [{ provide: BACKEND_RUNTIME, useValue: runtime }, AuthService, CatalogService, ClientsService, ClientMutationsService, PortalService, TransactionsService, CatalogAuthGuard, ClientsAuthGuard, PortalAuthGuard, CatalogExceptionFilter],
  }, { logger: false, abortOnError: false });
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(session({ secret: process.env.SESSION_SECRET!, resave: false, saveUninitialized: false, cookie: { secure: false } }));
  app.use(flash());
  // Templates are serialized for assertions; controllers, guards, CSRF and SQL remain real.
  app.use((_req: any, res: any, next: any) => {
    res.render = (_view: string, data: any = {}) => res.json({ ...data, csrfToken: res.locals.csrfToken });
    next();
  });
  app.use(csrfMiddleware);
  await app.listen(0, '127.0.0.1');
  const address = app.getHttpServer().address();
  const base = 'http://127.0.0.1:' + address.port;
  class Browser {
    cookie = '';
    csrf = '';
    async request(url: string, body?: any, token = true) {
      const response = await fetch(base + url, {
        method: body === undefined ? 'GET' : 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json', ...(token ? { 'x-csrf-token': this.csrf } : {}) }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) this.cookie = cookies.map((value) => value.split(';')[0]).join('; ');
      const text = await response.text();
      let data: any;
      try { data = JSON.parse(text); } catch { data = null; }
      if (data?.csrfToken) this.csrf = data.csrfToken;
      return { status: response.status, location: response.headers.get('location'), data, text };
    }
    async prepare() { await this.request('/login'); }
    async login() {
      await this.prepare();
      const response = await this.request('/login', { username: 'lab_one', password });
      assert.equal(response.location, '/dashboard');
      await this.request('/api/clientes');
      // Regenerated sessions receive a new CSRF token from a rendered page.
      const page = await this.request('/clientes');
      assert.equal(page.status, 200);
    }
  }
  const payloads = [
    "' OR 1=1 -- ", "' OR '1'='1' #", "\" OR 1=1 -- ",
    "') OR 1=1 -- ", "' UNION SELECT NULL -- ",
    "' UNION SELECT 1,2,3,4,5,6,7,8 -- ",
    "' AND SLEEP(0.2) -- ", "'; SELECT SLEEP(0.2); -- ",
    "'/**/OR/**/1=1#", "\\' OR 1=1 -- ",
    "\u0000' OR 1=1 -- ", "’ OR 1=1 -- ",
    '%27%20OR%201%3D1--', '%2527%20OR%201%3D1--',
    "1 OR 1=1", "__proto__", "constructor",
  ];
  const noLeak = (response: any) => {
    assert(!response.text.includes('OTHER_TENANT_SENTINEL'), 'Other tenant data leaked');
    assert(!/ER_PARSE_ERROR|SQL syntax|mysql2|SELECT .* FROM|password_hash/i.test(response.text), 'SQL implementation detail leaked');
  };
  await check('positive control: vulnerable SQL returns both synthetic tenants', async () => {
    const [rows]: any = await admin.query("SELECT id FROM clientes WHERE user_id=1 AND nome='' OR 1=1 -- '");
    assert.equal(rows.length, 2);
  });
  const authenticated = new Browser();
  await check('baseline: real login and own client listing', async () => {
    await authenticated.login();
    const response = await authenticated.request('/api/clientes');
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.page.clientes.map((row: any) => row.id), [101]);
    noLeak(response);
  });
  const anonymous = new Browser();
  await anonymous.prepare();
  await check('baseline: client API requires authentication', async () => assert.equal((await anonymous.request('/api/clientes')).status, 401));
  await check('baseline: login rejects POST without CSRF', async () => assert.equal((await anonymous.request('/login', { username: 'lab_one', password }, false)).status, 403));
  for (const [index, payload] of payloads.entries()) {
    await check(`panel login username payload ${index + 1}`, async () => {
      const response = await anonymous.request('/login', { username: payload, password: 'invalid-password' });
      assert.equal(response.location, '/login');
      assert.equal((await anonymous.request('/api/clientes')).status, 401);
      noLeak(response);
    });
    await check(`panel login password payload ${index + 1}`, async () => {
      const response = await anonymous.request('/login', { username: 'lab_one', password: payload });
      assert.equal(response.location, '/login');
      noLeak(response);
    });
    for (const field of ['login', 'password']) {
      await check(`portal ${field} payload ${index + 1}`, async () => {
        const response = await anonymous.request('/area-cliente/login', { login: 'iptv_one', password: 'invalid-password', [field]: payload });
        assert.equal(response.status, 401);
        noLeak(response);
      });
    }
    await check(`portal access alias payload ${index + 1}`, async () => {
      const response = await anonymous.request('/area-cliente/login?acesso=' + encodeURIComponent(payload));
      assert.equal(response.status, 401);
      noLeak(response);
    });
    for (const field of ['busca', 'servidor', 'plano', 'ordenar', 'direcao', 'pagina', 'por_pagina', 'situacao', 'de']) {
      await check(`clients ${field} payload ${index + 1}`, async () => {
        const response = await authenticated.request('/api/clientes?' + new URLSearchParams({ [field]: payload, ...(field === 'de' ? { vencimento: 'periodo' } : {}) }));
        assert.equal(response.status, 200);
        noLeak(response);
        if (['busca', 'servidor', 'plano'].includes(field)) assert.equal(response.data.page.clientes.length, 0);
      });
    }
    for (const field of ['busca', 'pagamento', 'pagina', 'porPagina']) {
      await check(`transactions ${field} payload ${index + 1}`, async () => {
        const response = await authenticated.request('/transacoes?' + new URLSearchParams({ [field]: payload }));
        assert.equal(response.status, 200);
        noLeak(response);
        if (['busca', 'pagamento'].includes(field)) assert.equal(response.data.transacoes.length, 0);
      });
    }
    await check(`catalog insert treats payload ${index + 1} as literal`, async () => {
      const response = await authenticated.request('/aplicativos', { nome: payload, descricao: payload, status: 'Ativo', valor_renovacao: '10' });
      assert.equal(response.status, 302);
      const [rows]: any = await admin.execute('SELECT nome, descricao FROM aplicativos WHERE user_id=1 AND BINARY nome=? ORDER BY id DESC LIMIT 1', [payload.trim()]);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].descricao, payload.trim());
      noLeak(response);
    });
    await check(`client password id payload ${index + 1}`, async () => {
      const response = await authenticated.request('/api/clientes/' + encodeURIComponent(payload) + '/senha');
      assert.equal(response.status, 404);
      noLeak(response);
    });
  }
  await check('cross tenant: password read rejected', async () => assert.equal((await authenticated.request('/api/clientes/202/senha')).status, 404));
  await check('cross tenant: catalog update rejected', async () => {
    assert.equal((await authenticated.request('/aplicativos', { action: 'update_aplicativo', id: 202, nome: 'changed', status: 'Ativo' })).status, 302);
    const [rows]: any = await admin.query('SELECT nome FROM aplicativos WHERE id=202');
    assert.equal(rows[0].nome, 'OTHER_TENANT_SENTINEL');
  });
  await check('cross tenant: catalog delete rejected', async () => {
    assert.equal((await authenticated.request('/aplicativos', { action: 'delete_aplicativo', id: 202 })).status, 302);
    const [rows]: any = await admin.query('SELECT COUNT(*) AS n FROM aplicativos WHERE id=202');
    assert.equal(Number(rows[0].n), 1);
  });
  await check('injected catalog id cannot delete records', async () => {
    const [before]: any = await admin.query('SELECT COUNT(*) AS n FROM aplicativos');
    const response = await authenticated.request('/aplicativos', { action: 'delete_aplicativo', id: '101 OR 1=1' });
    noLeak(response);
    const [after]: any = await admin.query('SELECT COUNT(*) AS n FROM aplicativos');
    assert.equal(Number(after[0].n), Number(before[0].n));
    if (response.status >= 500) observations.push({ type: 'input-validation', route: 'POST /aplicativos', status: response.status });
  });
  await check('injected payment link id cannot read another client', async () => {
    const response = await authenticated.request('/clientes/' + encodeURIComponent('101 OR 1=1') + '/link-pagamento');
    noLeak(response);
    assert([404, 500].includes(response.status));
    if (response.status === 500) observations.push({ type: 'input-validation', route: 'GET /clientes/:id/link-pagamento', status: 500 });
  });
  await check('baseline: portal login accepts correct synthetic credentials', async () => {
    const browser = new Browser();
    await browser.prepare();
    const response = await browser.request('/area-cliente/login', { login: 'iptv_one', password: 'lab_iptv_password' });
    assert.equal(response.location, '/area-cliente');
  });
  await check('baseline: panel login succeeds after attack batch and counter reset', async () => {
    await execute('DELETE FROM auth_login_attempts WHERE user_id=1');
    const browser = new Browser();
    await browser.login();
  });
  await check('synthetic data remains intact after attack batch', async () => {
    const [rows]: any = await admin.query('SELECT id,user_id,nome FROM clientes ORDER BY id');
    assert.deepEqual(rows, [{ id: 101, user_id: 1, nome: 'OWN_CLIENT' }, { id: 202, user_id: 2, nome: 'OTHER_TENANT_SENTINEL' }]);
    const [tx]: any = await admin.query('SELECT COUNT(*) AS n FROM transacoes');
    assert.equal(Number(tx[0].n), 2);
  });
  // Configuration sensitivity check: the application uses driver-side escaping on reads.
  const setPoolMode = async (mode: string) => {
    const connections = await Promise.all([db.getConnection(), db.getConnection()]);
    try {
      for (const connection of connections)
        await connection.execute('SET SESSION sql_mode=?', [mode]);
    } finally {
      for (const connection of connections) connection.release();
    }
  };
  try {
    await setPoolMode('NO_BACKSLASH_ESCAPES');
    await check('configuration diagnostic: real queryRows permits injection with NO_BACKSLASH_ESCAPES', async () => {
      const rows = await queryRows('SELECT id FROM clientes WHERE user_id=:userId AND nome=:nome', { userId: 1, nome: "' OR 1=1 -- " });
      assert.equal(rows.length, 2);
      assert(rows.some((row: any) => row.id === 202));
    });
    await check('configuration diagnostic: actual client HTTP endpoint leaks with NO_BACKSLASH_ESCAPES', async () => {
      const payload = "'))) OR 1=1 -- ";
      const response = await authenticated.request('/api/clientes?' + new URLSearchParams({ servidor: payload }));
      assert.equal(response.status, 200);
      assert(response.data.page.clientes.some((row: any) => row.id === 202));
      observations.push({ type: 'conditional-sql-injection', condition: 'NO_BACKSLASH_ESCAPES enabled on MySQL session', route: 'GET /api/clientes', parameter: 'servidor', payload, crossTenantRead: true, rowsReturned: response.data.page.clientes.length, currentLabMode: identity[0].sqlMode, productionModeVerified: false });
    });
  } finally { await setPoolMode(identity[0].sqlMode); }
} finally {
  if (app) await app.close();
  if (db) await db.end();
  await admin.query('DROP DATABASE ??', [database]);
  await admin.end();
  const report = {
    testedAt: new Date().toISOString(), target: 'loopback disposable lab only', databaseEngine: identity[0].version,
    productionTested: false, productionEnvLoaded: false, executedApplicationQueries: executedQueries,
    httpLayer: 'Real Nest controllers, guards, CSRF, sessions, services and mysql2; templates serialized as JSON',
    substitutions: ['synthetic schema/data', 'in-memory session store', 'catalog seeding already complete', 'pending renewals empty', 'payment and messaging integrations disabled', 'rate-limit middleware outside auth service omitted'],
    limits: ['No production infrastructure assessment', 'No complete coverage of every application route', 'MariaDB lab may differ from production MySQL and SQL modes', 'No client create/update workflow or payment/webhook attacks'],
    passed: results.filter((result) => result.passed).length, failed: results.filter((result) => !result.passed).length,
    observations, sqlErrors, results,
  };
  const reportPath = path.resolve('.local/security/sql-injection-results.json');
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ report: reportPath, passed: report.passed, failed: report.failed, observations, executedApplicationQueries: executedQueries }, null, 2));
  if (report.failed) process.exitCode = 1;
}
