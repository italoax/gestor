'use client';
import { useId, useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';

type Acao = 'pix' | 'vencimento' | 'mensagem';
interface Regra {
  id: number;
  nome: string;
  palavras: string;
  ignorar: string;
  modo: 'contem' | 'exata';
  acao: Acao;
  texto: string;
  intervaloMin: number;
  soClientes: boolean;
  ativo: boolean;
}
interface Ultima {
  quando: string;
  resultado: string;
  telefone: string;
  cliente: string;
  regra: string;
}

const ACOES: Record<Acao, { rotulo: string; ajuda: string }> = {
  pix: {
    rotulo: 'Cobrança Pix',
    ajuda:
      'Manda a cobrança Pix com o botão de copiar (ou o link de pagamento, se você não tiver chave Pix). O Pix vai sempre no fim do texto.',
  },
  vencimento: {
    rotulo: 'Data de vencimento',
    ajuda:
      'Manda a data de vencimento. Use {lista_vencimentos} onde a data deve aparecer; quem tem vários acessos recebe todos.',
  },
  mensagem: {
    rotulo: 'Mensagem personalizada',
    ajuda:
      'Manda o texto que você escrever. Bom para "teste", "suporte", "horário", "como instalar"…',
  },
};
const EXEMPLOS: Record<Acao, string> = {
  pix: 'Ex.: {saudacao} {primeiro_nome}! Segue o Pix do plano *{plano}* ({valor}).',
  vencimento: 'Ex.: {saudacao} {primeiro_nome}! {lista_vencimentos}',
  mensagem: 'Ex.: {saudacao} {primeiro_nome}! Para liberar seu teste, me diga o aparelho que você usa.',
};
const RESULTADOS: Record<string, [string, string]> = {
  enviada: ['Enviada', 'badge-green'],
  falhou: ['Falhou', 'badge-red'],
  sem_pix: ['Sem Pix configurado', 'badge-yellow'],
  pendente: ['Enviando', 'badge-gray'],
};
const VARIAVEIS = [
  '{saudacao}',
  '{primeiro_nome}',
  '{nome}',
  '{plano}',
  '{valor}',
  '{vencimento}',
  '{usuario}',
  '{servidor}',
  '{link_cliente}',
];

const telefoneBr = (digits: string) => {
  const d = String(digits || '');
  if (/^55\d{10,11}$/.test(d))
    return `(${d.slice(2, 4)}) ${d.slice(4, -4)}-${d.slice(-4)}`;
  return d ? `+${d}` : '';
};
const quando = (value: string) => {
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : value;
};

// Palavras em etiquetas; listas longas mostram as primeiras e "+N".
function Words({
  lista,
  max = 6,
  muted = false,
}: {
  lista: string;
  max?: number;
  muted?: boolean;
}) {
  const termos = String(lista || '')
    .split(',')
    .map((termo) => termo.trim())
    .filter(Boolean);
  const resto = termos.length - max;
  return (
    <span
      className={`resp-chips${muted ? ' is-muted' : ''}`}
      title={termos.join(', ')}
    >
      {termos.slice(0, max).map((termo) => (
        <span key={termo} className="resp-chip">
          {termo}
        </span>
      ))}
      {resto > 0 && <span className="resp-chip is-more">+{resto}</span>}
    </span>
  );
}

function RuleForm({
  regra,
  token,
  onCancel,
}: {
  regra: Regra | null;
  token?: string;
  onCancel: () => void;
}) {
  const [acao, setAcao] = useState<Acao>(regra?.acao || 'mensagem');
  const formId = useId();
  return (
    <NativeDialog
      width={720}
      className="resp-dialog"
      title={regra ? `Editar regra: ${regra.nome}` : 'Nova regra'}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn btn-muted" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" form={formId} className="btn btn-primary">
            <Icon name="check" />
            <span>{regra ? 'Salvar' : 'Criar regra'}</span>
          </button>
        </>
      }
    >
      <div className="modal-body">
        <form
          id={formId}
          className="rel-card-form resp-form"
          method="post"
          action="/respostas-automaticas"
        >
          <CsrfInput token={token} />
          <input type="hidden" name="action" value="salvar" />
          {regra && <input type="hidden" name="id" value={regra.id} />}
          <label>
            <span>Nome da regra</span>
            <input
              className="input"
              name="nome"
              required
              maxLength={60}
              placeholder="Ex.: Pedido de teste"
              defaultValue={regra?.nome || ''}
              autoFocus
            />
          </label>
          <label>
            <span>Responder com</span>
            <select
              className="input"
              name="acao"
              value={acao}
              onChange={(event) => setAcao(event.target.value as Acao)}
            >
              {(Object.keys(ACOES) as Acao[]).map((key) => (
                <option key={key} value={key}>
                  {ACOES[key].rotulo}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Quando a mensagem</span>
            <select
              className="input"
              name="modo"
              defaultValue={regra?.modo || 'contem'}
            >
              <option value="contem">tiver uma das palavras</option>
              <option value="exata">for exatamente uma das palavras</option>
            </select>
          </label>
          <label>
            <span>Não repetir para o mesmo número por (minutos)</span>
            <input
              className="input"
              name="intervalo_min"
              type="number"
              min={0}
              max={1440}
              step={1}
              defaultValue={regra?.intervaloMin ?? 10}
            />
          </label>
          <label className="resp-wide">
            <span>Palavras que disparam a resposta (separe por vírgula)</span>
            <input
              className="input"
              name="palavras"
              required
              maxLength={500}
              placeholder="teste, testar, quero testar"
              defaultValue={regra?.palavras || ''}
            />
          </label>
          <label className="resp-wide">
            <span>Não responder se a mensagem tiver (opcional)</span>
            <input
              className="input"
              name="ignorar"
              maxLength={500}
              placeholder="paguei, comprovante"
              defaultValue={regra?.ignorar || ''}
            />
          </label>
          <label className="resp-wide">
            <span>Mensagem</span>
            <textarea
              className="input"
              name="texto"
              rows={5}
              maxLength={2000}
              required
              placeholder={EXEMPLOS[acao]}
              defaultValue={regra?.texto || ''}
            />
            <small className="muted">
              {ACOES[acao].ajuda} Variáveis: {VARIAVEIS.join(' ')}
              {acao === 'vencimento' && ' {lista_vencimentos}'}.
            </small>
          </label>
          {acao === 'mensagem' && (
            <label className="cup-check">
              <input
                type="checkbox"
                name="so_clientes"
                value="0"
                defaultChecked={regra ? !regra.soClientes : false}
              />
              <span>
                Responder também números que não estão em Clientes (o nome vem
                do WhatsApp da pessoa)
              </span>
            </label>
          )}
        </form>
      </div>
    </NativeDialog>
  );
}

function ActionForm({
  regra,
  action,
  token,
  title,
  icon,
  label,
  confirm,
  disabled = false,
}: {
  regra: Regra;
  action: string;
  token?: string;
  title: string;
  icon: string;
  label?: string;
  confirm?: string;
  disabled?: boolean;
}) {
  const submit = useNativeSubmit(confirm);
  return (
    <form
      method="post"
      action="/respostas-automaticas"
      onSubmit={confirm ? submit : undefined}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="id" value={regra.id} />
      <button
        type="submit"
        className="btn btn-muted"
        title={title}
        disabled={disabled}
      >
        <Icon name={icon} />
        {label ? (
          <span>{label}</span>
        ) : (
          <span className="sr-only">{title}</span>
        )}
      </button>
    </form>
  );
}

function MasterSwitch({
  ligada,
  dispositivo,
  token,
}: {
  ligada: boolean;
  dispositivo: boolean;
  token?: string;
}) {
  const submit = useNativeSubmit();
  return (
    <form
      method="post"
      action="/respostas-automaticas"
      className={`resp-master${ligada ? ' is-on' : ''}`}
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="ligar" />
      <span>
        <strong>
          {ligada
            ? 'Respostas automáticas ligadas'
            : 'Respostas automáticas desligadas'}
        </strong>
        <small className="muted">
          {dispositivo
            ? ligada
              ? 'O WhatsApp responde sozinho conforme as regras abaixo.'
              : 'Nenhuma mensagem é respondida enquanto estiver desligado.'
            : 'Conecte um WhatsApp na tela WhatsApp para usar as respostas.'}
        </small>
      </span>
      <input
        type="checkbox"
        className="switch"
        name="ligada"
        value="1"
        defaultChecked={ligada}
        disabled={!dispositivo}
        onChange={(event) => event.currentTarget.form.requestSubmit()}
        aria-label="Ligar respostas automáticas"
      />
    </form>
  );
}

export function AutoReplyScreen({ data }: { data?: any }) {
  const respostas = data.respostas || {};
  const regras: Regra[] = respostas.regras || [];
  const ultimas: Ultima[] = respostas.ultimas || [];
  const token = data.page?.csrfToken;
  const [editing, setEditing] = useState<Regra | null | 'novo'>(null);
  return (
    <NativePanel data={data} path="/respostas-automaticas">
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/native-reports.css')}
        precedence="panel"
      />
      <div
        className="container page-cupons page-respostas"
        data-react-page="respostas-automaticas"
      >
        <MasterSwitch
          ligada={Boolean(respostas.ligada)}
          dispositivo={Boolean(respostas.dispositivo)}
          token={token}
        />
        <div className="cup-heading">
          <p className="muted">
            Quando o cliente manda uma mensagem, a{' '}
            <strong>primeira regra da lista</strong> que combinar responde. Use
            as setas para mudar a ordem. No modo "tiver uma das palavras",
            mensagens com mais de 8 palavras são deixadas para você.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setEditing('novo')}
          >
            <Icon name="plus" />
            <span>Nova regra</span>
          </button>
        </div>
        {editing !== null && (
          <RuleForm
            key={editing === 'novo' ? 'novo' : editing.id}
            regra={editing === 'novo' ? null : editing}
            token={token}
            onCancel={() => setEditing(null)}
          />
        )}
        {regras.length === 0 ? (
          <div className="cup-empty">
            <p className="muted">
              Nenhuma regra ainda. Crie uma para o WhatsApp começar a responder.
            </p>
          </div>
        ) : (
          <div className="rel-table-wrap">
            <table className="rel-table">
              <thead>
                <tr>
                  <th>Ordem</th>
                  <th>Regra</th>
                  <th>Quando</th>
                  <th>Responde</th>
                  <th>Situação</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {regras.map((regra, index) => (
                  <tr
                    key={regra.id}
                    className={regra.ativo ? undefined : 'resp-off'}
                  >
                    <td>
                      <div className="cup-actions resp-order">
                        <ActionForm
                          regra={regra}
                          action="subir"
                          token={token}
                          title="Subir"
                          icon="arrow-up"
                          disabled={index === 0}
                        />
                        <ActionForm
                          regra={regra}
                          action="descer"
                          token={token}
                          title="Descer"
                          icon="arrow-down"
                          disabled={index === regras.length - 1}
                        />
                      </div>
                    </td>
                    <td>
                      <strong>{regra.nome}</strong>
                      <small className="muted resp-meta">
                        {regra.intervaloMin
                          ? `Não repete por ${regra.intervaloMin} min`
                          : 'Responde toda vez'}
                        {!regra.soClientes && ' · responde quem não é cliente'}
                      </small>
                    </td>
                    <td className="resp-words">
                      <small className="muted resp-label">
                        {regra.modo === 'exata'
                          ? 'Mensagem igual a'
                          : 'Mensagem com'}
                      </small>
                      <Words lista={regra.palavras} />
                      {regra.ignorar && (
                        <>
                          <small className="muted resp-label">
                            Ignora se tiver
                          </small>
                          <Words lista={regra.ignorar} max={4} muted />
                        </>
                      )}
                    </td>
                    <td>{ACOES[regra.acao]?.rotulo || regra.acao}</td>
                    <td>
                      <span
                        className={`badge ${regra.ativo ? 'badge-green' : 'badge-gray'}`}
                      >
                        {regra.ativo ? 'Ativa' : 'Pausada'}
                      </span>
                    </td>
                    <td>
                      <div className="cup-actions">
                        <button
                          type="button"
                          className="btn btn-muted"
                          onClick={() => setEditing(regra)}
                          title="Editar regra"
                        >
                          <Icon name="edit" />
                          <span className="sr-only">Editar {regra.nome}</span>
                        </button>
                        <ActionForm
                          regra={regra}
                          action="alternar"
                          token={token}
                          title={
                            regra.ativo ? 'Pausar regra' : 'Reativar regra'
                          }
                          icon={regra.ativo ? 'clock' : 'renew'}
                          label={regra.ativo ? 'Pausar' : 'Reativar'}
                        />
                        <ActionForm
                          regra={regra}
                          action="apagar"
                          token={token}
                          title={`Apagar ${regra.nome}`}
                          icon="trash"
                          confirm={`Apagar a regra "${regra.nome}"?`}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h2 className="resp-title">Últimas respostas</h2>
        {ultimas.length === 0 ? (
          <p className="muted resp-none">Nenhuma resposta enviada ainda.</p>
        ) : (
          <div className="rel-table-wrap">
            <table className="rel-table">
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Contato</th>
                  <th>Regra</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {ultimas.map((item, index) => {
                  const [rotulo, cor] = RESULTADOS[item.resultado] || [
                    item.resultado,
                    'badge-gray',
                  ];
                  return (
                    <tr key={index}>
                      <td>{quando(item.quando)}</td>
                      <td>
                        {item.cliente || 'Não é cliente'}
                        <small className="muted resp-meta">
                          {telefoneBr(item.telefone)}
                        </small>
                      </td>
                      <td>{item.regra}</td>
                      <td>
                        <span className={`badge ${cor}`}>{rotulo}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </NativePanel>
  );
}
