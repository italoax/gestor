import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createCampaignMediaStore, CampaignMediaError } from '../apps/api/src/modules/automation/campaignMedia.ts';
import { createCampaignActions } from '../apps/api/src/modules/automation/campaigns.workflow.ts';
import { lerCampanha } from '../apps/api/src/modules/automation/campanhas.ts';
import { campaignMediaPath, isCampaignMediaPath, MAX_CAMPAIGN_VIDEO_BYTES } from '../shared/campaignMedia.ts';
import { routeDestination } from '../shared/pageRoutes.ts';

const uuid = '11111111-2222-4333-8444-555555555555';
const box = (type: string, ...content: Buffer[]) => {
  const body = Buffer.concat(content);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8, 0);
  header.write(type, 4, 'ascii');
  return Buffer.concat([header, body]);
};
// MP4 mínimo, com o índice no fim, como os celulares gravam.
const mp4 = () => Buffer.concat([
  box('ftyp', Buffer.from('isom\0\0\0\0isom')),
  box('mdat', Buffer.alloc(500)),
  box('moov', box('mvhd', Buffer.alloc(100))),
]);
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(20)]);

async function setup(t, configs: any[] = []) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gestor-media-'));
  const store = createCampaignMediaStore({
    directory: () => directory,
    queryRows: async () => configs.map((config) => ({ config })),
  });
  const app = express();
  app.post('/', async (req: any, res) => {
    req.session = { user: { id: 7 } };
    try {
      res.status(201).json(await store.receive(7, req, res));
    } catch (error) {
      if (!(error instanceof CampaignMediaError)) throw error;
      res.status(error.status).json({ error: error.message });
    }
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const send = async (data: Buffer, type: string, name: string) => {
    const body = new FormData();
    body.set('arquivo', new Blob([new Uint8Array(data)], { type }), name);
    const response = await fetch(`http://127.0.0.1:${(server.address() as any).port}/`, { method: 'POST', body });
    return { status: response.status, body: (await response.json()) as any };
  };
  const files = () => {
    const folder = path.join(directory, '7');
    return fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  };
  return { store, send, files, directory };
}
const campanha = (midia?: any) => ({
  versao: 1, modo: 'semanal', mensagem: 'Olá', clientesIds: [1], ...(midia ? { midia } : {}),
});

test('aceita vídeo MP4 ou MOV e imagens', async (t) => {
  const { send, files } = await setup(t);
  const video = await send(mp4(), 'video/mp4', 'aviso.mp4');
  assert.equal(video.status, 201);
  assert.match(video.body.arquivo, /\.mp4$/);
  assert.equal((await send(mp4(), 'video/quicktime', 'IMG_1.MOV')).status, 201);
  assert.match((await send(png, 'image/png', 'a.png')).body.arquivo, /\.png$/);
  assert.equal(files().length, 3);
});

test('recusa vídeo cortado, grande demais ou falso, sem deixar arquivo', async (t) => {
  const { send, files } = await setup(t);
  assert.match((await send(mp4().subarray(0, 300), 'video/mp4', 'a.mp4')).body.error, /incompleto/);
  assert.match((await send(Buffer.alloc(MAX_CAMPAIGN_VIDEO_BYTES + 1), 'video/mp4', 'a.mp4')).body.error, /64 MB/);
  assert.match((await send(Buffer.from('<script>'), 'image/png', 'a.png')).body.error, /Imagem inválida/);
  assert.match((await send(Buffer.from('x'), 'text/html', 'a.html')).body.error, /JPG ou PNG/);
  assert.deepEqual(files(), []);
});

test('um anexo só pode ser usado pela própria conta', async (t) => {
  const { store, send } = await setup(t);
  const { arquivo } = (await send(png, 'image/png', 'a.png')).body;
  assert.equal((await store.resolve(7, arquivo, 'a.png')).tamanho, png.length);
  await assert.rejects(store.resolve(8, arquivo, 'a.png'), CampaignMediaError);
  await assert.rejects(store.resolve(7, '../../.env', 'x'), CampaignMediaError);
});

test('a limpeza apaga só anexos antigos e sem uso', async (t) => {
  const configs: any[] = [];
  const { store, send, files, directory } = await setup(t, configs);
  const enviar = async () => (await send(png, 'image/png', 'a.png')).body.arquivo;
  const usado = await enviar();
  const antigo = await enviar();
  const recente = await enviar();
  configs.push(JSON.stringify(campanha({ arquivo: usado })));
  const ontem = new Date(Date.now() - 25 * 60 * 60 * 1000);
  for (const name of [usado, antigo]) fs.utimesSync(path.join(directory, '7', name), ontem, ontem);
  await store.clean(7);
  assert.deepEqual(files().sort(), [usado, recente].sort());
  await store.remove(7, usado);
  assert.ok(files().includes(usado));
});

test('a configuração guarda o anexo e continua lendo envios antigos', () => {
  assert.equal('midia' in lerCampanha(campanha())!, false);
  assert.equal(lerCampanha(campanha({ arquivo: `${uuid}.mp4`, nome: 'a.mp4', tamanho: 9 }))!.midia!.nome, 'a.mp4');
  assert.throws(() => lerCampanha(campanha({ arquivo: 'https://outro.site/a.mp4' })));
});

test('o arquivo é público só no endereço exato', () => {
  const url = campaignMediaPath(7, `${uuid}.mp4`);
  assert.ok(isCampaignMediaPath(url));
  assert.ok(!isCampaignMediaPath('/envios/midia/7/../../.env'));
  assert.equal(routeDestination(new URL(url, 'http://gestor.local'), 'GET', 'text/html'), 'backend');
});

test('salvar com cobrança Pix e anexo é recusado; trocar o anexo apaga o antigo', async () => {
  const removed: any[] = [];
  const saved: any[] = [];
  const previous = { id: 3, status: 'Ativo', campanhaConfig: JSON.stringify(campanha({ arquivo: `${uuid}.png` })) };
  const actions = createCampaignActions({
    queryOne: async () => previous,
    queryRows: async () => [{ id: 1 }],
    execute: async () => ({}),
    withTransaction: async (run) => run({
      query: async () => [[previous]],
      execute: async (_sql, params) => { saved.push(JSON.parse(params.config)); },
    }),
    media: {
      resolve: async (_user, arquivo, nome) => ({ arquivo, nome, tamanho: 5 }),
      remove: async (_user, arquivo) => { removed.push(arquivo); },
    },
  });
  const change = async (mensagem: string) => {
    const notices: string[][] = [];
    await actions.change({
      session: { user: { id: 7 } },
      flash: (...notice) => notices.push(notice),
      body: { action: 'update_campanha', id: 3, nome: 'Aviso', modo: 'semanal', mensagem, clientes_ids: ['1'],
        hora_envio: '09:00', dias_semana: ['1'], midia_arquivo: uuid.replace('1', '9') + '.mp4', midia_nome: 'novo.mp4' },
    }, { redirect: () => {} });
    return notices[0];
  };
  assert.match((await change('Pague {cobranca_pix}'))[1], /não aceita anexo/);
  assert.equal(saved.length, 0);
  assert.equal((await change('Olá'))[0], 'success');
  assert.equal(saved[0].midia.nome, 'novo.mp4');
  assert.deepEqual(removed, [`${uuid}.png`]);
});
