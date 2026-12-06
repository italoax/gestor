'use client';
import { showPanelNotice } from '../../lib/browser/panel-feedback.ts';
import { useEffect, useRef, useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { PanelSearch } from '../../components/ui/PanelSearch.tsx';
import { WhatsAppText } from '../automacao/WhatsAppText.tsx';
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
function sampleValues(): Record<string, string> {
  const now = new Date();
  const hour = now.getHours();
  const due = new Date(now.getTime() + 3 * 86_400_000);
  return {
    saudacao: hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite',
    nome: 'Maria Souza',
    primeiro_nome: 'Maria',
    usuario: 'maria2024',
    senha: '483920',
    plano: 'Mensal',
    vencimento: due.toLocaleDateString('pt-BR'),
    hora_vencimento: '23:59',
    valor: 'R$35,00',
    servidor: 'Servidor 1',
    resumo_acessos: 'Mensal · vence ' + due.toLocaleDateString('pt-BR'),
    link_cliente: 'https://ixtv.com.br/r/abc123',
    pix: 'pix@seudominio.com',
    pix_bloco: '*Seu Nome*\nE-mail: pix@seudominio.com',
    cobranca_pix: '',
  };
}

function fillSample(text: string) {
  const values = sampleValues();
  return text
    .replace(/\{([a-z_]+)\}/g, (field, name) =>
      Object.hasOwn(values, name) ? values[name] : field,
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
  onClose,
}: {
  item?: any;
  token?: string;
  onClose?: (...args: any[]) => any;
}) {
  const [text, setText] = useState(normalizeMessageVariables(item?.mensagem));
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
                onChange={(event) =>
                  setText((event.target as HTMLTextAreaElement).value)
                }
              />
            </div>
            <div className="msg-editor-fields" aria-label="Campos da mensagem">
              <p>
                <strong>Inserir campo</strong> — no envio vira o dado do
                cliente. Passe o mouse para ver o que é.
              </p>
              {['Cliente', 'Assinatura', 'Pagamentos'].map((group) => (
                <div className="msg-editor-group" key={group}>
                  <span>{group}</span>
                  {messageVariables
                    .filter((variable) => variable.group === group)
                    .map(({ name, description }) => (
                      <button
                        key={name}
                        type="button"
                        className={`msg-field-chip${name === 'cobranca_pix' ? ' is-pix' : ''}`}
                        title={description}
                        aria-label={`Inserir ${name}: ${description}`}
                        onClick={() => insert(`{${name}}`)}
                      >
                        {name.replace(/_/g, ' ')}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </div>
          <aside className="msg-editor-preview" aria-label="Como o cliente vê">
            <span className="msg-editor-preview-label">
              Como o cliente vê <small>· dados de exemplo</small>
            </span>
            <div className="msg-editor-chat" aria-live="polite">
              <div className="msg-editor-bubble">
                {fillSample(text) ? (
                  <WhatsAppText text={fillSample(text)} />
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
                <ul className="auto-rule-facts" aria-label="Uso da mensagem">
                  {item.usadaEm?.length ? (
                    item.usadaEm.map((rule) => (
                      <li key={rule}>
                        <Icon name="bolt" />
                        {rule}
                      </li>
                    ))
                  ) : (
                    <li className="is-muted">Não usada em regras</li>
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
          onClose={() => setEditor(null)}
        />
      )}
    </NativePanel>
  );
}
