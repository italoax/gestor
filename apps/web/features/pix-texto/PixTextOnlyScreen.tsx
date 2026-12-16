'use client';
import { useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';

interface PixTextEntry {
  jid: string;
  sessao: string;
  conta: string;
  aparelho: string;
  telefone: string;
  numero: string;
  clienteId: number | null;
  cliente: string | null;
  arquivado: boolean;
  userId: number;
}
interface Device {
  sessao: string;
  conta: string;
  aparelho: string;
}

const deviceLabel = (device: { conta: string; aparelho: string }) =>
  `${device.conta} · ${device.aparelho}`;

function AddForm({
  devices,
  token,
  onCancel,
}: {
  devices: Device[];
  token?: string;
  onCancel: () => void;
}) {
  return (
    <form className="pix-texto-form" method="post" action="/admin/pix-texto/adicionar">
      <CsrfInput token={token} />
      {devices.length > 1 ? (
        <label>
          <span>Aparelho que envia a cobrança</span>
          <select className="input" name="sessao" required defaultValue="">
            <option value="" disabled>
              Escolha a conta e o aparelho
            </option>
            {devices.map((device) => (
              <option key={device.sessao} value={device.sessao}>
                {deviceLabel(device)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="sessao" value={devices[0]?.sessao || ''} />
      )}
      <label>
        <span>WhatsApp do cliente (com DDD)</span>
        <input
          className="input"
          name="telefone"
          type="tel"
          inputMode="tel"
          placeholder="(31) 99999-8888"
          autoComplete="off"
          required
          autoFocus
        />
      </label>
      <div className="pix-texto-form-actions">
        <button type="button" className="btn btn-muted" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary">
          <Icon name="plus" />
          <span>Adicionar</span>
        </button>
      </div>
    </form>
  );
}

function EditForm({
  entry,
  token,
  onCancel,
}: {
  entry: PixTextEntry;
  token?: string;
  onCancel: () => void;
}) {
  return (
    <form className="pix-texto-form is-inline" method="post" action="/admin/pix-texto/editar">
      <CsrfInput token={token} />
      <input type="hidden" name="sessao" value={entry.sessao} />
      <input type="hidden" name="jid" value={entry.jid} />
      <label>
        <span>Novo WhatsApp (com DDD)</span>
        <input
          className="input"
          name="telefone"
          type="tel"
          inputMode="tel"
          defaultValue={entry.numero}
          autoComplete="off"
          required
          autoFocus
        />
      </label>
      <div className="pix-texto-form-actions">
        <button type="button" className="btn btn-muted" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary">
          <Icon name="check" />
          <span>Salvar</span>
        </button>
      </div>
    </form>
  );
}

function DeleteForm({ entry, token }: { entry: PixTextEntry; token?: string }) {
  const submit = useNativeSubmit(
    `Apagar ${entry.cliente || entry.telefone} da lista? A próxima cobrança Pix volta a ir com o botão "Copiar código Pix". Se o botão não chegar de novo, o cliente volta para a lista sozinho.`,
  );
  return (
    <form method="post" action="/admin/pix-texto/remover" onSubmit={submit}>
      <CsrfInput token={token} />
      <input type="hidden" name="sessao" value={entry.sessao} />
      <input type="hidden" name="jid" value={entry.jid} />
      <button type="submit" className="btn btn-muted" title="Tira da lista: a próxima cobrança vai com o botão">
        <Icon name="trash" />
        <span>Apagar</span>
      </button>
    </form>
  );
}

function EntryItem({
  entry,
  token,
  ownUserId,
}: {
  entry: PixTextEntry;
  token?: string;
  ownUserId?: number;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <li className="erro-item">
      <div className="erro-head">
        <span className="badge badge-yellow">Só texto</span>
        <strong className="erro-message">
          {!entry.clienteId ? (
            'Número sem cliente cadastrado'
          ) : entry.userId === ownUserId ? (
            // A lista de clientes só abre cadastros da própria conta.
            <a href={`/clientes?cliente=${entry.clienteId}`}>{entry.cliente}</a>
          ) : (
            entry.cliente
          )}
        </strong>
        {!editing && (
          <div className="pix-texto-actions">
            <button type="button" className="btn btn-muted" onClick={() => setEditing(true)}>
              <Icon name="edit" />
              <span>Editar</span>
            </button>
            <DeleteForm entry={entry} token={token} />
          </div>
        )}
      </div>
      <p className="erro-meta muted">
        <span>WhatsApp: {entry.telefone}</span>
        <span>Conta: {entry.conta}</span>
        <span>Aparelho: {entry.aparelho}</span>
        {entry.arquivado && <span>Cliente arquivado</span>}
      </p>
      {editing && <EditForm entry={entry} token={token} onCancel={() => setEditing(false)} />}
    </li>
  );
}

export function PixTextOnlyScreen({ data }: { data?: any }) {
  const entries: PixTextEntry[] = data.entries || [];
  const failures: string[] = data.failures || [];
  const devices: Device[] = data.aparelhos || [];
  const token = data.page?.csrfToken;
  const [adding, setAdding] = useState(false);
  return (
    <NativePanel data={data} path="/admin/pix-texto">
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/native-errors.css')} precedence="panel" />
      <div className="container page-erros page-pix-texto" data-react-page="pix-texto">
        <div className="erros-heading">
          <p className="muted">
            Quando a mensagem com o botão &quot;Copiar código Pix&quot; não chega ao aparelho do cliente,
            o código é reenviado em texto e o cliente entra nesta lista. Daí em diante ele recebe a
            cobrança direto em texto, com o código numa mensagem separada. Vale para envios
            automáticos e manuais.
          </p>
          {!adding && devices.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              <span>Adicionar cliente</span>
            </button>
          )}
        </div>
        {adding && <AddForm devices={devices} token={token} onCancel={() => setAdding(false)} />}
        {failures.length > 0 && (
          <PanelNotice inline error>
            Não foi possível ler a lista de algumas contas: {failures.join(' · ')}
          </PanelNotice>
        )}
        {entries.length === 0 ? (
          // Com falha de leitura, "lista vazia" não pode ser afirmado.
          !failures.length && (
            <div className="erros-empty">
              <Icon name="check" />
              <p>Nenhum cliente na lista. Todos recebem o Pix com o botão de copiar.</p>
            </div>
          )
        ) : (
          <ul className="erros-list">
            {entries.map((entry) => (
              <EntryItem
                key={`${entry.sessao}:${entry.jid}`}
                entry={entry}
                token={token}
                ownUserId={data.user?.id}
              />
            ))}
          </ul>
        )}
      </div>
    </NativePanel>
  );
}
