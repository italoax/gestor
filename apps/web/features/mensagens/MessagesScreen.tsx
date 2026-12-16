'use client';
import { showPanelNotice } from '../../lib/browser/panel-feedback.ts';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { PanelSearch } from '../../components/ui/PanelSearch.tsx';
import { WhatsAppText } from '../automacao/WhatsAppText.tsx';
import { ruleDays, ruleWhen } from '../automacao/ruleSummary.ts';
import {
  messageVariables,
  normalizeMessageVariables,
} from '../../../../shared/messageVariables.ts';
const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Dados de exemplo para a prévia mostrar a mensagem como o cliente recebe.
// Servidores e plano são os cadastrados na conta; nome e valor são genéricos.
// "two": duas contas no mesmo servidor; "servers": uma conta em cada servidor.
// Nos dois casos as contas vencem no mesmo dia e o cliente recebe uma mensagem
// só (sem usuário nem senha no resumo).
type SampleAccounts = 'one' | 'two' | 'servers';
type SampleData = {
  servidores?: string[];
  plano?: string;
  // Dias entre o envio e o vencimento (0 = hoje, 1 = amanhã, -2 = venceu há 2 dias).
  dueOffset?: number;
};
// Sem regra usando a mensagem, a data do exemplo segue o próprio texto.
function dueOffsetFromText(text: string) {
  const plain = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\b(venceu|vencid[oa]s?|atrasad[oa])\b/.test(plain)) return -1;
  if (/\bamanha\b/.test(plain)) return 1;
  if (/\bhoje\b/.test(plain)) return 0;
  return 3;
}
function sampleValues(
  accounts: SampleAccounts = 'one',
  real: SampleData = {},
): Record<string, string> {
  const server1 = real.servidores?.[0] || 'Servidor 1';
  const server2 = real.servidores?.[1] || 'Servidor 2';
  const now = new Date();
  const hour = now.getHours();
  const due = new Date(now.getTime() + (real.dueOffset ?? 3) * 86_400_000);
  const dueText = due.toLocaleDateString('pt-BR');
  if (accounts === 'two')
    return {
      ...sampleValues('one', real),
      usuario: '',
      senha: '',
      valor: 'R$70,00',
      servidor: `${server1} (2 contas)`,
      resumo_acessos:
        `As duas contas abaixo vencem em ${dueText}:\n` +
        `${server1} · conta 1 — R$35,00\n` +
        `${server1} · conta 2 — R$35,00\n` +
        'Total: R$70,00',
    };
  if (accounts === 'servers')
    return {
      ...sampleValues('one', real),
      usuario: '',
      senha: '',
      valor: 'R$70,00',
      servidor: `${server1} + ${server2}`,
      resumo_acessos:
        `Os dois servidores abaixo vencem em ${dueText}:\n` +
        `${server1} — R$35,00\n` +
        `${server2} — R$35,00\n` +
        'Total: R$70,00',
    };
  return {
    saudacao: hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite',
    nome: 'Maria Souza',
    primeiro_nome: 'Maria',
    usuario: 'maria2024',
    senha: '483920',
    plano: real.plano || 'Mensal',
    vencimento: due.toLocaleDateString('pt-BR'),
    hora_vencimento: '23:59',
    valor: 'R$35,00',
    servidor: server1,
    resumo_acessos:
      `O servidor abaixo vence em ${dueText}:\n` +
      `${server1} — R$35,00\n` +
      'Total: R$35,00',
    link_cliente: 'https://ixtv.com.br/r/abc123',
    pix: 'pix@seudominio.com',
    pix_bloco: '*Seu Nome*\nE-mail: pix@seudominio.com',
    cobranca_pix: '',
  };
}

function fillSample(
  text: string,
  accounts: SampleAccounts = 'one',
  real: SampleData = {},
) {
  const values = sampleValues(accounts, real);
  return text
    .replace(/\{([a-z_]+)\}/g, (field, name) =>
      Object.hasOwn(values, name) ? values[name] : field,
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const usageOrigin = {
  regra: { label: 'Regra de automação', href: '/automacao' },
  campanha: { label: 'Envio programado', href: '/automacao?aba=envios' },
  renovacao: { label: 'Confirmação de renovação', href: '' },
};
// Uma linha por uso: de onde vem (regra, envio programado ou renovação),
// o nome dado pelo usuário e quando a mensagem sai.
function MessageUsage({ rule }: { rule: any }) {
  const origin = usageOrigin[rule.origem] || usageOrigin.regra;
  const when =
    rule.origem === 'renovacao'
      ? 'Enviada quando você confirma uma renovação'
      : rule.origem === 'campanha'
        ? [rule.horaEnvio && `às ${rule.horaEnvio}`, ruleDays(rule.diasSemanaLista)]
            .filter(Boolean)
            .join(' · ')
        : [
            ruleWhen(rule),
            rule.horaEnvio && `às ${rule.horaEnvio}`,
            rule.horaEnvio && ruleDays(rule.diasSemanaLista),
          ]
            .filter(Boolean)
            .join(' · ');
  const content = (
    <>
      <Icon name="bolt" />
      <span className="msg-usage-text">
        <span className="msg-usage-head">
          <span className="msg-usage-origin">{origin.label}</span>
          <strong>{rule.titulo}</strong>
          {!rule.ativa && <span className="msg-usage-off">Desativada</span>}
        </span>
        <span className="msg-usage-when">{when}</span>
      </span>
    </>
  );
  return (
    <li className={rule.ativa ? '' : 'is-off'}>
      {origin.href ? (
        <a href={origin.href} title={`Abrir em Automação: ${rule.titulo}`}>
          {content}
        </a>
      ) : (
        <div>{content}</div>
      )}
    </li>
  );
}
function DeleteMessage({ item, token }: { item?: any; token?: string }) {
  const used: string[] = item.usadaEm || [];
  const onSubmit = useNativeSubmit(
    used.length
      ? `Esta mensagem é usada ${used.length === 1 ? 'na regra' : 'nas regras'} ${used.join(', ')}. Se apagar, ${used.length === 1 ? 'ela fica' : 'elas ficam'} sem mensagem e não ${used.length === 1 ? 'envia' : 'enviam'} nada. Apagar mesmo assim?`
      : 'Deseja apagar esta mensagem?',
  );
  return (
    <form
      method="post"
      action="/mensagens"
      className="action-form msg-del-form"
      onSubmit={onSubmit}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="delete_mensagem" />
      <input type="hidden" name="id" value={item.id} />
      <button
        className="cli-ico-btn danger"
        type="submit"
        aria-label={`Apagar ${item.titulo}`}
        title="Excluir mensagem"
      >
        <Icon name="trash" />
      </button>
    </form>
  );
}

export function MessageEditor({
  item,
  token,
  sample,
  onClose,
}: {
  item?: any;
  token?: string;
  sample?: SampleData;
  onClose?: (...args: any[]) => any;
}) {
  const [text, setText] = useState(normalizeMessageVariables(item?.mensagem));
  const [accounts, setAccounts] = useState<SampleAccounts>('one');
  const ruleOffset =
    typeof item?.diasVencimento === 'number' ? item.diasVencimento : null;
  const exampleData = {
    ...sample,
    dueOffset: ruleOffset ?? dueOffsetFromText(text),
  };
  const preview = fillSample(text, accounts, exampleData);
  const examples = sampleValues(accounts, exampleData);
  const textarea = useRef<HTMLTextAreaElement>(null);
  // Coloca o campo onde está o cursor, sem precisar digitar o código.
  function insert(value: string) {
    const field = textarea.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + value + text.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + value.length, start + value.length);
    });
  }
  // Envolve o trecho selecionado com a marcação do WhatsApp (*, _ ou ~).
  function wrap(mark: string) {
    const field = textarea.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || 'texto';
    setText(text.slice(0, start) + mark + selected + mark + text.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + 1, start + 1 + selected.length);
    });
  }
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    const mark =
      key === 'b'
        ? '*'
        : key === 'i'
          ? '_'
          : key === 'x' && event.shiftKey
            ? '~'
            : '';
    if (!mark) return;
    event.preventDefault();
    wrap(mark);
  }
  // Avisos que ajudam a entender a prévia do exemplo escolhido.
  const twoAccounts = accounts !== 'one';
  const previewNotes = [
    twoAccounts &&
      /\{(usuario|senha)\}/.test(text) &&
      'Com as duas contas na mesma mensagem, usuário e senha ficam em branco.',
    twoAccounts &&
      !text.includes('{resumo_acessos}') &&
      'Dica: use "Resumo das contas" para listar cada conta e o total.',
    text.includes('{cobranca_pix}') &&
      'A cobrança Pix chega como um botão de copiar o código. Use sem anexo.',
  ].filter(Boolean) as string[];
  const onSubmit = useNativeSubmit();
  return (
    <NativeDialog
      title={item ? 'Editar mensagem' : 'Nova mensagem'}
      className="template-editor"
      width={1040}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-muted" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            form="react-message-form"
          >
            Salvar
          </button>
        </>
      }
    >
      <form
        method="post"
        action="/mensagens"
        id="react-message-form"
        className="modal-body"
        data-native-submit="1"
        onSubmit={onSubmit}
      >
        <CsrfInput token={token} />
        <input
          type="hidden"
          name="action"
          value={`${item ? 'update' : 'create'}_mensagem`}
        />
        <input type="hidden" name="id" value={item?.id || ''} />
        {/* Sem estes campos, salvar apagaria a imagem/vídeo já anexado. */}
        <input type="hidden" name="media_tipo" value={item?.mediaTipo || ''} />
        <input type="hidden" name="media_path" value={item?.mediaPath || ''} />
        <div className="msg-editor">
          <div className="msg-editor-main">
            <div className="msg-editor-names">
              <label className="field">
                <span>Nome *</span>
                <input
                  className="input"
                  name="titulo"
                  defaultValue={item?.titulo || ''}
                  placeholder="Ex.: Boas-vindas"
                  required
                />
              </label>
              <label className="field">
                <span>
                  Descrição <small className="muted">(opcional)</small>
                </span>
                <input
                  className="input"
                  name="descricao"
                  defaultValue={item?.descricao || ''}
                  placeholder="Para que serve"
                />
              </label>
            </div>
            <div className="msg-editor-compose">
              <div
                className="msg-editor-toolbar"
                role="toolbar"
                aria-label="Formatação"
              >
                <label htmlFor="message-text">Mensagem</label>
                {[
                  ['*', 'B', 'Negrito'],
                  ['_', 'I', 'Itálico'],
                  ['~', 'S', 'Riscado'],
                ].map(([mark, label, name]) => (
                  <button
                    key={mark}
                    type="button"
                    className={`msg-format msg-format-${label.toLowerCase()}`}
                    title={`${name} (${mark}texto${mark})`}
                    aria-label={name}
                    onClick={() => wrap(mark)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <textarea
                ref={textarea}
                id="message-text"
                className="input"
                name="mensagem"
                placeholder="Digite a mensagem..."
                value={text}
                onKeyDown={onKeyDown}
                onChange={(event) =>
                  setText((event.target as HTMLTextAreaElement).value)
                }
              />
              <div className="msg-editor-compose-foot">
                <span>
                  <code>*negrito*</code> <code>_itálico_</code>{' '}
                  <code>~riscado~</code>
                </span>
                <span>{text.length} caracteres</span>
              </div>
            </div>
            <div className="msg-editor-fields" aria-label="Campos da mensagem">
              <p>
                <strong>Inserir campo</strong>
                <span>
                  Clique para colocar no cursor. Passe o mouse para ver um
                  exemplo.
                </span>
              </p>
              {['Cliente', 'Assinatura', 'Pagamentos'].map((group) => (
                <div className="msg-editor-group" key={group}>
                  <span>{group}</span>
                  <div className="msg-editor-chips">
                    {messageVariables
                      .filter((variable) => variable.group === group)
                      .map(({ name, label, description }) => {
                        const used = text.includes(`{${name}}`);
                        const example = examples[name]
                          ? `\nExemplo: ${examples[name].replace(/\n/g, ' · ')}`
                          : '';
                        return (
                          <button
                            key={name}
                            type="button"
                            className={`msg-field-chip${name === 'cobranca_pix' ? ' is-pix' : ''}${used ? ' is-used' : ''}`}
                            title={`{${name}}: ${description}${example}`}
                            aria-label={`Inserir ${label}: ${description}${used ? ' Já está na mensagem.' : ''}`}
                            onClick={() => insert(`{${name}}`)}
                          >
                            {used && (
                              <span
                                className="msg-field-used"
                                aria-hidden="true"
                              >
                                ✓
                              </span>
                            )}
                            {label}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <aside className="msg-editor-preview" aria-label="Como o cliente vê">
            <div className="msg-editor-preview-head">
              <span className="msg-editor-preview-label">
                Como o cliente vê
              </span>
              <small>Dados de exemplo</small>
            </div>
            <div
              className="msg-editor-accounts"
              role="group"
              aria-label="Exemplo de cliente"
              title="Escolha o tipo de cliente do exemplo"
            >
              {(
                [
                  ['one', '1 conta'],
                  ['two', '2 contas, mesmo servidor'],
                  ['servers', '2 servidores'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={accounts === value}
                  onClick={() => setAccounts(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="msg-editor-phone">
              <div className="msg-editor-phone-head" aria-hidden="true">
                <span className="msg-editor-phone-avatar">M</span>
                <span>
                  <strong>Maria Souza</strong>
                  <small>WhatsApp</small>
                </span>
              </div>
              <div className="msg-editor-chat" aria-live="polite">
                <div className="msg-editor-bubble">
                  {preview ? (
                    <WhatsAppText text={preview} />
                  ) : (
                    <span className="muted">A prévia aparece aqui.</span>
                  )}
                  <time>12:00 ✓✓</time>
                  {/* A cobrança Pix chega como botão na própria mensagem. */}
                  {text.includes('{cobranca_pix}') && (
                    <span className="msg-editor-pix-btn">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z" />
                      </svg>
                      Copiar código Pix
                    </span>
                  )}
                </div>
              </div>
            </div>
            {previewNotes.length > 0 && (
              <ul className="msg-editor-notes">
                {previewNotes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </form>
    </NativeDialog>
  );
}

export function MessagesScreen({ data }: { data?: any }) {
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState(null);
  useEffect(() => {
    const url = new URL(location.href);
    let message = '';
    for (const [key, text] of [
      ['saved', 'Mensagem salva com sucesso.'],
      ['updated', 'Mensagem atualizada com sucesso.'],
      ['deleted', 'Mensagem apagada com sucesso.'],
    ]) {
      if (url.searchParams.get(key) === '1') {
        message = text;
        url.searchParams.delete(key);
      }
    }
    if (message) {
      showPanelNotice(message);
      history.replaceState(
        history.state,
        '',
        url.pathname + url.search + url.hash,
      );
    }
  }, []);
  const filtered = data.mensagens.filter((item) =>
    normalize([item.titulo, item.descricao, item.mensagem].join(' ')).includes(
      normalize(search.trim()),
    ),
  );
  return (
    <NativePanel data={data} path="/mensagens">
      <div
        className="container page-mensagens ui-catalog"
        data-react-page="mensagens"
      >
        <div className="ui-toolbar">
          <PanelSearch
            placeholder="Buscar mensagem..."
            label="Buscar mensagem"
            value={search}
            onChange={setSearch}
          />
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => setEditor({ item: null })}
          >
            <Icon name="plus" /> Nova mensagem
          </button>
        </div>
        <p
          className="panel-search-results"
          role="status"
          aria-live="polite"
          hidden={!search.trim()}
        >
          {search.trim() && `${filtered.length} resultado(s)`}
        </p>
        {!filtered.length && (
          <div className="cli-empty">
            <Icon name="message" />
            <h3>
              {data.mensagens.length
                ? 'Nenhuma mensagem encontrada'
                : 'Nenhuma mensagem cadastrada'}
            </h3>
            <p className="muted">
              {data.mensagens.length
                ? 'Tente outra busca.'
                : 'Crie as mensagens usadas nas regras e nos envios.'}
            </p>
          </div>
        )}
        <div className="catalog-grid msg-grid">
          {filtered.map((item) => (
            <article
              className="catalog-card catalog-communication msg-card"
              key={item.id}
              data-message-item={item.id}
            >
              <div className="catalog-card-head catalog-card-head--simple">
                <span className="catalog-card-icon">
                  <Icon name="message" />
                </span>
                <div className="catalog-card-title">
                  <strong>{item.titulo}</strong>
                </div>
              </div>
              <div className="catalog-card-content">
                {item.descricao && (
                  <div className="catalog-card-context">{item.descricao}</div>
                )}
                {item.regras?.length > 0 && (
                  <ul className="msg-usage" aria-label="Onde a mensagem é usada">
                    {item.regras.map((rule) => (
                      <MessageUsage key={`${rule.origem}-${rule.id ?? rule.titulo}`} rule={rule} />
                    ))}
                  </ul>
                )}
                {(!item.regras?.length || item.mediaTipo) && (
                <ul className="auto-rule-facts" aria-label="Detalhes da mensagem">
                  {!item.regras?.length && (
                    <li className="is-muted">
                      Não usada em automações. Envio só manual.
                    </li>
                  )}
                  {item.mediaTipo && (
                    <li>
                      <Icon
                        name={
                          { video: 'video', audio: 'music' }[item.mediaTipo] ||
                          'image'
                        }
                      />
                      {{ video: 'Com vídeo', audio: 'Com áudio' }[
                        item.mediaTipo
                      ] || 'Com imagem'}
                    </li>
                  )}
                </ul>
                )}
                <div className="catalog-message-preview">
                  <span>
                    <WhatsAppText text={item.mensagem} compact />
                  </span>
                </div>
              </div>
              <div className="catalog-card-actions msg-card-actions">
                <button
                  type="button"
                  className="cli-ico-btn"
                  aria-label={`Editar ${item.titulo}`}
                  onClick={() => setEditor({ item })}
                >
                  <Icon name="edit" /> Editar
                </button>
                <DeleteMessage item={item} token={data.page.csrfToken} />
              </div>
            </article>
          ))}
        </div>
      </div>
      {editor && (
        <MessageEditor
          {...editor}
          token={data.page.csrfToken}
          sample={data.exemplo}
          onClose={() => setEditor(null)}
        />
      )}
    </NativePanel>
  );
}
