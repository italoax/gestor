'use client';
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
  clienteId: number | null;
  cliente: string | null;
  arquivado: boolean;
  userId: number;
}

function RestoreButtonForm({ entry, token }: { entry: PixTextEntry; token?: string }) {
  const submit = useNativeSubmit(
    `Voltar a mandar o botão "Copiar código Pix" para ${entry.cliente || entry.telefone}? Se o botão não chegar de novo, o cliente volta para esta lista sozinho.`,
  );
  return (
    <form className="erro-resolve" method="post" action="/admin/pix-texto/remover" onSubmit={submit}>
      <CsrfInput token={token} />
      <input type="hidden" name="sessao" value={entry.sessao} />
      <input type="hidden" name="jid" value={entry.jid} />
      <button type="submit" className="btn btn-muted" title="Tira da lista: a próxima cobrança vai com o botão">
        <Icon name="renew" />
        <span>Voltar ao botão</span>
      </button>
    </form>
  );
}

export function PixTextOnlyScreen({ data }: { data?: any }) {
  const entries: PixTextEntry[] = data.entries || [];
  const failures: string[] = data.failures || [];
  return (
    <NativePanel data={data} path="/admin/pix-texto">
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/native-errors.css')} precedence="panel" />
      <div className="container page-erros page-pix-texto" data-react-page="pix-texto">
        <div className="erros-heading">
          <p className="muted">
            Quando a mensagem com o botão &quot;Copiar código Pix&quot; não chega ao aparelho do cliente,
            o código é reenviado em texto e o cliente entra nesta lista. Daí em diante ele recebe a
            cobrança direto em texto, com o código numa mensagem separada.
          </p>
        </div>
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
              <li className="erro-item" key={`${entry.sessao}:${entry.jid}`}>
                <div className="erro-head">
                  <span className="badge badge-yellow">Só texto</span>
                  <strong className="erro-message">
                    {!entry.clienteId ? (
                      'Número sem cliente cadastrado'
                    ) : entry.userId === data.user?.id ? (
                      // A lista de clientes só abre cadastros da própria conta.
                      <a href={`/clientes?cliente=${entry.clienteId}`}>{entry.cliente}</a>
                    ) : (
                      entry.cliente
                    )}
                  </strong>
                  <RestoreButtonForm entry={entry} token={data.page?.csrfToken} />
                </div>
                <p className="erro-meta muted">
                  <span>WhatsApp: {entry.telefone}</span>
                  <span>Conta: {entry.conta}</span>
                  <span>Aparelho: {entry.aparelho}</span>
                  {entry.arquivado && <span>Cliente arquivado</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </NativePanel>
  );
}
