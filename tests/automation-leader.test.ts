// Trava que escolhe uma única cópia do backend para rodar as automações
// (apps/api/src/core/runtime/automationLeader.ts). O MySQL é simulado: a
// trava pertence a uma conexão e some quando ela é fechada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutomationLeader } from '../apps/api/src/core/runtime/automationLeader.ts';

function fakeMysql() {
  let owner: object | undefined;
  return {
    get locked() {
      return Boolean(owner);
    },
    connect: async () => {
      const connection = {
        broken: false,
        released: false,
        async query(sql: string) {
          if (connection.broken) throw new Error('conexão perdida');
          if (sql.startsWith('SELECT GET_LOCK')) {
            if (!owner || owner === connection) owner = connection;
            return [[{ acquired: owner === connection ? 1 : 0 }]];
          }
          if (sql.startsWith('SELECT RELEASE_LOCK')) {
            if (owner === connection) owner = undefined;
          }
          return [[{ 1: 1 }]];
        },
        release() {
          connection.released = true;
        },
        destroy() {
          connection.released = true;
          if (owner === connection) owner = undefined;
        },
      };
      return connection;
    },
  };
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function instance(mysql: ReturnType<typeof fakeMysql>, name: string) {
  const events: string[] = [];
  const leader = createAutomationLeader({
    connect: mysql.connect,
    start: () => events.push(`${name}:start`),
    stop: async () => {
      events.push(`${name}:stop`);
    },
    retryMs: 20,
    keepAliveMs: 1_000,
    log: (text) => events.push(`${name}:log:${text.trim()}`),
  });
  return { leader, events };
}

test('só a primeira cópia roda as automações; a segunda fica em espera', async () => {
  const mysql = fakeMysql();
  const a = instance(mysql, 'a');
  const b = instance(mysql, 'b');
  await a.leader.start();
  await b.leader.start();
  assert.ok(a.events.includes('a:start'));
  assert.ok(!b.events.includes('b:start'));
  assert.equal(a.leader.leading, true);
  assert.equal(b.leader.leading, false);
  assert.ok(b.events.some((line) => line.includes('em espera')));
  await a.leader.stop();
  await b.leader.stop();
});

test('quando a cópia que roda sai, a outra assume', async () => {
  const mysql = fakeMysql();
  const a = instance(mysql, 'a');
  const b = instance(mysql, 'b');
  await a.leader.start();
  await b.leader.start();
  await a.leader.stop();
  assert.ok(a.events.includes('a:stop'));
  assert.equal(mysql.locked, false);
  await tick(60);
  assert.ok(b.events.includes('b:start'));
  assert.ok(b.events.some((line) => line.includes('assumidas')));
  await b.leader.stop();
  assert.equal(mysql.locked, false);
});

test('uma cópia em espera que é encerrada não chama stop das automações', async () => {
  const mysql = fakeMysql();
  const a = instance(mysql, 'a');
  const b = instance(mysql, 'b');
  await a.leader.start();
  await b.leader.start();
  await b.leader.stop();
  assert.ok(!b.events.includes('b:stop'));
  assert.equal(mysql.locked, true);
  await a.leader.stop();
});

test('falha ao consultar o banco tenta de novo depois', async () => {
  const mysql = fakeMysql();
  let failures = 1;
  const events: string[] = [];
  const leader = createAutomationLeader({
    connect: async () => {
      if (failures-- > 0) throw new Error('MySQL fora');
      return mysql.connect();
    },
    start: () => events.push('start'),
    stop: async () => {},
    retryMs: 20,
    keepAliveMs: 1_000,
    log: (text) => events.push(text),
  });
  await leader.start();
  assert.ok(!events.includes('start'));
  assert.ok(events.some((line) => line.includes('MySQL fora')));
  await tick(60);
  assert.ok(events.includes('start'));
  await leader.stop();
});
