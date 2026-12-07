'use client';
import { useEffect, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { useSearchParams } from 'next/navigation';
import { CampaignEditor, ScheduledMessages } from './ScheduledMessages.tsx';
import { DeliveryDetail } from './DeliveryDetail.tsx';
import { DeliveryCenter } from './DeliveryCenter.tsx';
import { WhatsAppText } from './WhatsAppText.tsx';
import { DeliveryPreview } from './DeliveryPreview.tsx';
import {
  DialogTabList,
  useDialogTabs,
} from '../../components/ui/DialogTabs.tsx';

const ruleTabs = [
  { id: 'quando', label: 'Quando enviar', icon: 'clock' },
  { id: 'mensagem', label: 'Mensagem', icon: 'message' },
  { id: 'envio', label: 'Envio', icon: 'settings' },
  { id: 'clientes', label: 'Clientes', icon: 'users' },
];

const triggers = [
  ['Todos', 'Todos os clientes'],
  ['Vencimento', 'Antes do vencimento do plano'],
  ['Vence hoje', 'No dia do vencimento do plano'],
  ['Vencidos', 'Após vencimento do plano'],
  ['Apos cadastro', 'Após cadastro'],
  ['Fim do teste', 'Antes do término do teste'],
];
const triggerPresentation = {
  Todos: ['Todos os clientes', 'Envie para toda a base.'],
  Vencimento: ['Antes de vencer', 'Lembrete antecipado.'],
  'Vence hoje': ['No vencimento', 'No dia em que o plano vence.'],
  Vencidos: ['Após vencer', 'Cobrança após o vencimento.'],
  'Apos cadastro': ['Após o cadastro', 'Boas-vindas para novos clientes.'],
  'Fim do teste': ['Teste acabando', 'Lembrete antes do término do teste.'],
};
const truthy = (value) => Boolean(Number(value));
const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
function ruleDays(list?: string[]) {
  const days = [...new Set((list || []).map(Number))]
    .filter((day) => day >= 0 && day <= 6)
    .sort();
  if (!days.length || days.length === 7) return 'Todos os dias';
  if (days.join() === '1,2,3,4,5') return 'Seg a sex';
  return days.map((day) => weekDays[day]).join(', ');
}
// Quando a regra pega o cliente, em linguagem direta.
function ruleWhen(item) {
  const amount = Number(item.periodo) || 0;
  const unit = String(item.tipoPeriodo || 'Dias').toLowerCase();
  const span = `${amount} ${amount === 1 ? unit.replace(/s$/, '') : unit}`;
  switch (String(item.tipo || '').toLowerCase()) {
    case 'vencimento':
      return `${span} antes do vencimento`;
    case 'vence hoje':
      return 'No dia do vencimento';
    case 'vencidos':
      return `${span} após o vencimento`;
    case 'apos cadastro':
      return `${span} após o cadastro`;
    case 'fim do teste':
      return `${span} antes do fim do teste`;
    default:
      return triggerLabel(item.tipo);
  }
}
function triggerLabel(type?: string) {
  return (
    triggers.find(
      ([value]) => value.toLowerCase() === type?.toLowerCase(),
    )?.[1] || 'Todos os clientes'
  );
}
function ActionForm({
  item,
  token,
  action,
  children,
  confirm,
}: {
  item?: any;
  token?: string;
  action?: string;
  children?: React.ReactNode;
  confirm?: any;
}) {
  const submit = useNativeSubmit(confirm);
  return (
    <form
      method="post"
      action="/automacao"
      className={
        action === 'toggle_regra'
          ? 'auto-toggle-form catalog-rule-toggle'
          : 'action-form'
      }
      onSubmit={submit}
    >
      <CsrfInput token={token} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="id" value={item.id} />
      {children}
    </form>
  );
}
function RuleEditor({
  item,
  data,
  onClose,
}: {
  item?: any;
  data?: any;
  onClose?: (...args: any[]) => any;
}) {
  const [type, setType] = useState(
    triggers.find(
      ([value]) => value.toLowerCase() === item?.tipo?.toLowerCase(),
    )?.[0] || 'Vencimento',
  );
  const [message, setMessage] = useState(String(item?.mensagemId || ''));
  const [batches, setBatches] = useState(truthy(item?.envioLotes));
  const [preview, setPreview] = useState<string | null>(null);
  const selectedMessage = data.mensagens.find(
    (row) => String(row.id) === message,
  );
  function showPreview() {
    const form = document.getElementById('react-rule-form') as HTMLFormElement;
    const body = new URLSearchParams();
    new FormData(form).forEach((value, key) => body.append(key, String(value)));
    body.set('rascunho', '1');
    setPreview(body.toString());
  }
  const submit = useNativeSubmit();
  const tabs = useDialogTabs(ruleTabs);
  const days = item
    ? item.diasSemanaLista || []
    : ['0', '1', '2', '3', '4', '5', '6'];
  const input = (label, name, value, props: Record<string, any> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        name={name}
        defaultValue={value ?? ''}
        {...props}
      />
    </label>
  );
  return (
    <>
      <NativeDialog
        title={
          <>
            {item ? 'Editar regra' : 'Nova regra'}
            <span className="auto-rule-subtitle">
              Defina quando e como enviar sua mensagem.
            </span>
          </>
        }
        width={760}
        className="automation-rule-dialog"
        onClose={onClose}
        footer={
          <>
            <button className="btn btn-muted" type="button" onClick={onClose}>
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              type="submit"
              form="react-rule-form"
            >
              Salvar regra
            </button>
          </>
        }
      >
        <DialogTabList state={tabs} label="Etapas da regra" />
        <form
          method="post"
          action="/automacao"
          id="react-rule-form"
          className="modal-body"
          ref={tabs.formRef}
          onSubmit={submit}
        >
          <CsrfInput token={data.page.csrfToken} />
          <input
            type="hidden"
            name="action"
            value={`${item ? 'update' : 'create'}_regra`}
          />
          <input type="hidden" name="id" value={item?.id || ''} />
          <input
            type="hidden"
            name="rodape_antiban"
            value={truthy(item?.rodapeAntiban) ? '1' : '0'}
          />
          <section className="auto-form-section" {...tabs.panel('quando')}>
            {input('Nome da regra *', 'nome', item?.titulo, {
              required: true,
              placeholder: 'Ex.: Lembrete de renovação',
            })}
            <fieldset className="auto-rule-triggers">
              <legend>Escolha o gatilho</legend>
              <div className="auto-trigger-list">
                {triggers.map(([value]) => (
                  <label
                    key={value}
                    className={`auto-trigger ${type === value ? 'is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="tipo"
                      value={value}
                      checked={type === value}
                      onChange={() => setType(value)}
                    />
                    <span className="auto-trigger-copy">
                      <strong>{triggerPresentation[value][0]}</strong>
                      <small>{triggerPresentation[value][1]}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div
              className="auto-period"
              hidden={
                ![
                  'Vencimento',
                  'Vencidos',
                  'Apos cadastro',
                  'Fim do teste',
                ].includes(type)
              }
            >
              <span className="auto-label">
                {type === 'Fim do teste'
                  ? 'Quantos minutos antes do término do teste?'
                  : type === 'Vencimento'
                    ? 'Quanto tempo antes do vencimento do plano?'
                    : type === 'Vencidos'
                      ? 'Quanto tempo após o vencimento do plano?'
                      : 'Quanto tempo após o cadastro?'}
              </span>
              <div className="auto-period-row">
                {input('Período', 'periodo', item?.periodo ?? 3, {
                  type: 'number',
                  min: type === 'Fim do teste' ? 1 : 0,
                })}
                <fieldset className="auto-rule-units">
                  <legend>Unidade</legend>
                  <div className="auto-rule-unit-options">
                    {type === 'Fim do teste' ? (
                      <>
                        <input
                          type="hidden"
                          name="tipo_periodo"
                          value="Minutos"
                        />
                        <span>Minutos</span>
                      </>
                    ) : (
                      ['Dias', 'Minutos'].map((unit) => (
                        <label className="auto-seg sm" key={unit}>
                          <input
                            type="radio"
                            name="tipo_periodo"
                            value={unit}
                            defaultChecked={
                              unit.toLowerCase() ===
                              String(item?.tipoPeriodo || 'Dias').toLowerCase()
                            }
                          />
                          <span>{unit}</span>
                        </label>
                      ))
                    )}
                  </div>
                </fieldset>
              </div>
            </div>
          </section>
          <section className="auto-form-section" {...tabs.panel('mensagem')}>
            <label className="field full">
              <span>Template de mensagem *</span>
              <select
                className="input"
                name="mensagem_id"
                value={message}
                onChange={(event) =>
                  setMessage((event.target as HTMLSelectElement).value)
                }
              >
                <option value="">Selecione um template...</option>
                {data.mensagens.map((row) => (
                  <option value={row.id} key={row.id}>
                    {row.titulo}
                  </option>
                ))}
              </select>
            </label>
            <div className="auto-rule-message-heading">
              <span>Conteúdo da mensagem</span>
              <button
                className="btn btn-muted auto-rule-preview-action"
                type="button"
                onClick={showPreview}
              >
                <Icon name="eye" /> Ver prévia
              </button>
            </div>
            <div
              className="auto-preview auto-rule-message-preview"
              data-empty={!selectedMessage?.mensagem}
            >
              {selectedMessage?.mensagem ||
                'O conteúdo aparece aqui ao selecionar um template.'}
            </div>
            <small className="muted">
              As variáveis serão substituídas pelos dados reais no envio.
            </small>
          </section>
          <section className="auto-form-section" {...tabs.panel('envio')}>
            <label className="switch-field">
              <span>Regra ativa</span>
              <input
                type="checkbox"
                name="ativa"
                className="switch"
                value="1"
                defaultChecked={!item || item.status === 'Ativo'}
              />
            </label>
            <div className="auto-box">
              <div className="auto-box-title">Agendamento</div>
              {type === 'Fim do teste' ? (
                <p className="muted">
                  O horário é calculado pelo término de cada teste. O lembrete é
                  enviado apenas enquanto o teste estiver em andamento, nos dias
                  selecionados abaixo.
                </p>
              ) : (
                input(
                  'Horário',
                  'hora_envio',
                  String(item?.horaEnvio || '09:00').slice(0, 5),
                  { type: 'time' },
                )
              )}
              {type !== 'Fim do teste' && (
                <small className="muted">
                  Este é o horário de início. Os contatos recebem as mensagens
                  em sequência, respeitando o intervalo entre envios; por isso,
                  algumas podem chegar mais tarde.
                </small>
              )}
              <div className="auto-days">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(
                  (label, index) => (
                    <label className="auto-day" key={label}>
                      <input
                        type="checkbox"
                        name="dias_semana[]"
                        value={index}
                        defaultChecked={days
                          .map(String)
                          .includes(String(index))}
                      />
                      <span>{label}</span>
                    </label>
                  ),
                )}
              </div>
            </div>
            <div className="auto-box">
              <div className="auto-box-title">Intervalo entre envios</div>
              <small className="muted">
                Tempo aleatório entre cada mensagem para evitar bloqueios.
              </small>
              <div className="form-grid">
                {input('Mín (seg)', 'min_delay', item ? item.minDelay : 5, {
                  type: 'number',
                  min: 0,
                })}
                {input('Máx (seg)', 'max_delay', item ? item.maxDelay : 15, {
                  type: 'number',
                  min: 0,
                })}
              </div>
            </div>
            <div className="auto-box">
              <label className="switch-field">
                <span>Envio em lotes</span>
                <input
                  type="checkbox"
                  name="envio_lotes"
                  value="1"
                  className="switch"
                  checked={batches}
                  onChange={(event) =>
                    setBatches((event.target as HTMLInputElement).checked)
                  }
                />
              </label>
              <div className="form-grid" hidden={!batches}>
                {input(
                  'Mensagens por lote',
                  'lote_tamanho',
                  item?.loteTamanho ?? 20,
                  { type: 'number', min: 1 },
                )}
                {input(
                  'Pausa entre lotes (seg)',
                  'lote_pausa',
                  item?.lotePausa ?? 60,
                  { type: 'number', min: 0 },
                )}
              </div>
            </div>
          </section>
          <section className="auto-form-section" {...tabs.panel('clientes')}>
            <div className="auto-box">
              <div className="auto-box-title">Para quais clientes enviar?</div>
              <div className="form-grid">
                {[
                  [
                    'Servidor',
                    'filtro_servidor',
                    data.servidores,
                    item?.filtroServidor,
                  ],
                  ['Plano', 'filtro_plano', data.planos, item?.filtroPlano],
                ].map(([label, name, rows, value]) => (
                  <label className="field" key={name}>
                    <span>{label}</span>
                    <select
                      className="input"
                      name={name}
                      defaultValue={value || ''}
                    >
                      <option value="">Todos</option>
                      {rows.map((row) => (
                        <option key={row.id}>{row.nome}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="field">
                  <span>Arquivados</span>
                  <select
                    className="input"
                    name="filtro_arquivados"
                    defaultValue={item?.filtroArquivados || ''}
                  >
                    <option value="">Não arquivado</option>
                    <option>Arquivado</option>
                    <option value="todos">Todos</option>
                  </select>
                </label>
              </div>
            </div>
          </section>
        </form>
      </NativeDialog>
      {preview !== null && (
        <DeliveryPreview
          request={preview}
          token={data.page.csrfToken}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}
function Recipients({
  item,
  onClose,
}: {
  item?: any;
  onClose?: (...args: any[]) => any;
}) {
  const [state, setState] = useState<{
    loading: boolean;
    clientes: any[];
    error?: boolean;
    more: boolean;
  }>({ loading: true, clientes: [], more: false });
  const [page, setPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: false }));
    fetch(
      `/automacao/regra/${encodeURIComponent(item.id)}/recebedores?pendentes=1&pagina=${page}`,
      {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(20000),
        ]),
      },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!data.ok || !Array.isArray(data.clientes)) throw new Error();
        if (!controller.signal.aborted)
          setState({
            loading: false,
            clientes: data.clientes,
            more: Boolean(data.temMais),
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState({
            loading: false,
            error: true,
            clientes: [],
            more: false,
          });
      });
    return () => controller.abort();
  }, [item.id, page]);
  return (
    <NativeDialog
      title="Envios pendentes"
      className="recipients-dialog"
      onClose={onClose}
      width={400}
      footer={
        <button type="button" className="btn btn-muted" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <div className="modal-body">
        <p className="recipients-rule">{item.titulo}</p>
        <div className="receb-list" aria-busy={state.loading}>
          {state.loading ? (
            <p className="recipients-state" role="status">
              Carregando...
            </p>
          ) : state.error ? (
            <PanelNotice inline error>
              Não foi possível carregar os clientes.
            </PanelNotice>
          ) : !state.clientes.length ? (
            <p className="recipients-state">
              Nenhum cliente com envio pendente nesta regra.
            </p>
          ) : (
            <ul className="receb-name-list">
              {state.clientes.map((client) => (
                <li key={client.id}>{client.nome}</li>
              ))}
            </ul>
          )}
        </div>
        {!state.loading && !state.error && (state.more || page > 1) && (
          <div className="recipients-pagination">
            <button
              type="button"
              className="btn btn-muted"
              disabled={page === 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Anterior
            </button>
            <span>Página {page}</span>
            <button
              type="button"
              className="btn btn-muted"
              disabled={!state.more}
              onClick={() => setPage((value) => value + 1)}
            >
              Próxima
            </button>
          </div>
        )}
      </div>
    </NativeDialog>
  );
}
export function AutomationScreen({ data }: { data?: any }) {
  const params = useSearchParams();
  const requestedTab =
    params?.get('aba') === 'disparos' ? 'central' : params?.get('aba');
  const [tab, setTab] = useState(
    ['central', 'envios'].includes(requestedTab) ? requestedTab : 'regras',
  );
  const [editor, setEditor] = useState(null);
  const [scheduledEditor, setScheduledEditor] = useState<{ item: any } | null>(
    null,
  );
  const [recipients, setRecipients] = useState(null);
  const [previewRule, setPreviewRule] = useState(null);
  useEffect(() => {
    setTab(
      ['central', 'envios'].includes(requestedTab) ? requestedTab : 'regras',
    );
  }, [requestedTab]);
  return (
    <NativePanel data={data} path="/automacao">
      <div
        className="container page-automacao ui-catalog"
        data-react-page="automacao"
      >
        <div className="auto-tabs auto-toolbar">
          <div
            className="auto-tab-options"
            role="group"
            aria-label="Abas de automação"
          >
            {['regras', 'central', 'envios'].map((value) => (
              <button
                type="button"
                key={value}
                className={`auto-tab ${tab === value ? 'active' : ''}`}
                aria-pressed={tab === value}
                onClick={() => setTab(value)}
              >
                {value === 'regras'
                  ? 'Regras'
                  : value === 'central'
                    ? 'Central de envios'
                    : 'Envios agendados'}
              </button>
            ))}
          </div>
          {tab !== 'central' && (
            <button
              type="button"
              className="btn btn-primary auto-new"
              onClick={() =>
                tab === 'envios'
                  ? setScheduledEditor({ item: null })
                  : setEditor({ item: null })
              }
            >
              <Icon name="plus" />
              {tab === 'envios' ? 'Novo envio' : 'Nova regra'}
            </button>
          )}
        </div>
        {tab === 'central' ? (
          <DeliveryCenter token={data.page.csrfToken} />
        ) : tab === 'envios' ? (
          <ScheduledMessages
            data={data}
            onEdit={(item) => setScheduledEditor({ item })}
            onPending={setRecipients}
          />
        ) : (
          <div className="catalog-grid auto-list">
            {!data.regras.some((item) => !item.campanha) && (
              <div className="auto-empty-state">
                <Icon name="bolt" />
                <h3>Nenhuma regra criada</h3>
                <p>
                  Crie uma regra para enviar mensagens antes ou depois do
                  vencimento.
                </p>
              </div>
            )}
            {data.regras
              .filter((item) => !item.campanha)
              .map((item) => (
                <article
                  className={`catalog-card catalog-communication ${item.status === 'Ativo' ? '' : 'catalog-rule-inactive'}`}
                  key={item.id}
                  data-rule-item={item.id}
                >
                  <div className="catalog-card-head">
                    <span className="catalog-card-icon">
                      <Icon name="bolt" />
                    </span>
                    <div className="catalog-card-title">
                      <strong>{item.titulo}</strong>
                    </div>
                    <ActionForm
                      item={item}
                      token={data.page.csrfToken}
                      action="toggle_regra"
                    >
                      <label className="auto-toggle-control">
                        <input
                          type="checkbox"
                          role="switch"
                          className="switch"
                          aria-label={`Ativar regra ${item.titulo}`}
                          defaultChecked={item.status === 'Ativo'}
                          onChange={(event) =>
                            (
                              event.target as HTMLInputElement
                            ).form.requestSubmit()
                          }
                        />
                        <span>
                          {item.status === 'Ativo' ? 'Ativado' : 'Desativado'}
                        </span>
                      </label>
                    </ActionForm>
                  </div>
                  <div className="catalog-card-content">
                    <ul className="auto-rule-facts" aria-label="Quando envia">
                      <li>
                        <Icon name="calendar" />
                        {ruleWhen(item)}
                      </li>
                      {item.horaEnvio && (
                        <li>
                          <Icon name="clock" />
                          {String(item.horaEnvio).slice(0, 5)} ·{' '}
                          {ruleDays(item.diasSemanaLista)}
                        </li>
                      )}
                    </ul>
                    <div className="catalog-message-preview">
                      <span>
                        {item.mensagemTexto ? (
                          <WhatsAppText text={item.mensagemTexto} compact />
                        ) : (
                          'Nenhuma mensagem escolhida. Edite a regra para escolher.'
                        )}
                      </span>
                    </div>
                    {item.envioHoje && (
                      <div
                        className="auto-delivery"
                        data-state={item.envioHoje.estado}
                        aria-label="Envio de hoje"
                      >
                        <strong>{item.envioHoje.rotulo}</strong>
                        {item.envioHoje.estado !== 'vazio' && (
                          <DeliveryDetail
                            summary={item.envioHoje}
                            title={item.titulo}
                            onPending={() => setRecipients(item)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                  <div className="catalog-card-actions auto-card-actions">
                    <ActionForm
                      item={item}
                      token={data.page.csrfToken}
                      action="delete_regra"
                      confirm="Deseja apagar esta regra?"
                    >
                      <button
                        className="cli-ico-btn danger"
                        type="submit"
                        aria-label={`Apagar ${item.titulo}`}
                        title="Excluir regra"
                      >
                        <Icon name="trash" />
                      </button>
                    </ActionForm>
                    <button
                      className="cli-ico-btn"
                      type="button"
                      aria-label={`Editar ${item.titulo}`}
                      onClick={() => setEditor({ item })}
                    >
                      <Icon name="edit" /> Editar
                    </button>
                    <button
                      className="cli-ico-btn"
                      type="button"
                      onClick={() => setPreviewRule(item)}
                      aria-label={`Ver prévia de ${item.titulo}`}
                    >
                      <Icon name="eye" /> Prévia
                    </button>
                    <ActionForm
                      item={item}
                      token={data.page.csrfToken}
                      action="dispatch_regra"
                      confirm="Forçar o envio dos pendentes desta regra hoje? Envios confirmados, em andamento ou sem confirmação segura não serão repetidos."
                    >
                      {(() => {
                        // Nada a enviar quando todos já receberam hoje.
                        const blocked = {
                          enviado: 'Enviado hoje',
                          enviando: 'Enviando…',
                          vazio: 'Nada a enviar',
                        }[item.envioHoje?.estado];
                        return (
                          <button
                            className="btn btn-primary auto-force-send"
                            type="submit"
                            disabled={Boolean(blocked)}
                            title={
                              {
                                enviado:
                                  'Todos os clientes desta regra já receberam hoje.',
                                enviando:
                                  'O envio desta regra está em andamento.',
                                vazio: 'Nenhum cliente atende à regra hoje.',
                              }[item.envioHoje?.estado]
                            }
                            aria-label={
                              blocked
                                ? `${item.titulo}: ${blocked}`
                                : `Enviar: ${item.titulo}`
                            }
                          >
                            <Icon
                              name={
                                item.envioHoje?.estado === 'enviado'
                                  ? 'check'
                                  : 'bolt'
                              }
                            />
                            {blocked || 'Enviar agora'}
                          </button>
                        );
                      })()}
                    </ActionForm>
                  </div>
                </article>
              ))}
          </div>
        )}
      </div>
      {editor && (
        <RuleEditor {...editor} data={data} onClose={() => setEditor(null)} />
      )}
      {scheduledEditor && (
        <CampaignEditor
          item={scheduledEditor.item}
          data={data}
          onClose={() => setScheduledEditor(null)}
        />
      )}
      {recipients && (
        <Recipients item={recipients} onClose={() => setRecipients(null)} />
      )}
      {previewRule && (
        <DeliveryPreview
          request={new URLSearchParams({
            id: String(previewRule.id),
          }).toString()}
          token={data.page.csrfToken}
          onClose={() => setPreviewRule(null)}
        />
      )}
    </NativePanel>
  );
}
