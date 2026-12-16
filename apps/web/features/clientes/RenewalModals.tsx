import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { DateInput } from '../../components/ui/DateInput.tsx';
import { opcoesRenovacao } from '../../../../shared/clients/renewal.ts';
import {
  formatDateBr,
  formatMoney,
  normalizeDateInput,
} from '../../../../shared/format.ts';
import { appTodayIso } from '../../../../shared/dates.ts';

const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
const plural = (n: number, um: string, varios: string) =>
  `${n.toLocaleString('pt-BR')} ${Math.abs(n) === 1 ? um : varios}`;

// Resumo da renovação: o que o cliente compra, de quando até quando e quanto sobra.
function RenewalDetails({ single }) {
  const detalhes = single.detalhes;
  if (!detalhes) return null;
  const hoje = appTodayIso();
  const atual = single.vencimentoAtual;
  const novo = normalizeDateInput(single.vencimento);
  const valor = Number(single.valor) || 0;
  const custo = Number(single.custo_pagamento) || 0;
  const lucro = valor - custo;
  const situacao = !atual
    ? ''
    : atual < hoje
      ? `vencido há ${plural(diasEntre(atual, hoje), 'dia', 'dias')}`
      : atual === hoje
        ? 'vence hoje'
        : `vence em ${plural(diasEntre(hoje, atual), 'dia', 'dias')}`;
  const contaDeHoje = !atual || atual <= hoje;
  const ganho = novo ? diasEntre(single.base || hoje, novo) : 0;
  return (
    <div className="renewal-details full" data-renovacao-periodo="">
      <div className="renewal-timeline">
        <div>
          <span>Vencimento atual</span>
          <strong className={atual && atual < hoje ? 'is-late' : undefined}>
            {atual ? formatDateBr(atual) : '—'}
          </strong>
          {situacao && <small>{situacao}</small>}
        </div>
        <div className="renewal-timeline-step" aria-hidden="true">
          <span>+{detalhes.duracao}</span>
        </div>
        <div>
          <span>Novo vencimento</span>
          <strong className="is-new">{novo ? formatDateBr(novo) : '—'}</strong>
          {ganho > 0 && <small>+{plural(ganho, 'dia', 'dias')} de acesso</small>}
        </div>
      </div>
      <dl className="renewal-stats">
        <div>
          <dt>Valor</dt>
          <dd>{formatMoney(valor)}</dd>
          {detalhes.meses > 1 && <small>{formatMoney(valor / detalhes.meses)}/mês</small>}
        </div>
        <div>
          <dt>Créditos</dt>
          <dd>{detalhes.creditos.toLocaleString('pt-BR')}</dd>
          <small>custo {formatMoney(custo)}</small>
        </div>
        <div>
          <dt>Lucro</dt>
          <dd className={lucro < 0 ? 'is-late' : 'is-new'}>{formatMoney(lucro)}</dd>
          {valor > 0 && <small>{Math.round((lucro / valor) * 100)}% do valor</small>}
        </div>
      </dl>
      <p>
        {contaDeHoje
          ? `Já venceu: o período de ${detalhes.duracao} conta a partir de hoje.`
          : `O período de ${detalhes.duracao} conta a partir do vencimento atual, sem perder os dias que restam.`}
      </p>
    </div>
  );
}

function Field({
  formId,
  name,
  label,
  error,
  children,
  full = false,
}: {
  formId?: string;
  name?: string;
  label?: React.ReactNode;
  error?: any;
  children?: React.ReactNode;
  full?: boolean;
}) {
  return (
    <label className={full ? 'field full' : 'field'}>
      <span>{label}</span>
      {children}
      <small
        className="field-error"
        data-error-for={name}
        id={`${formId}-error-${name}`}
        aria-live="polite"
      >
        {error}
      </small>
    </label>
  );
}

function Modal({
  id,
  title,
  titleId,
  children,
  footer,
  summary,
}: {
  id?: any;
  title?: React.ReactNode;
  titleId?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  summary?: React.ReactNode;
}) {
  return (
    <div
      className="modal-overlay client-modal"
      id={id}
      aria-hidden="true"
      inert
    >
      <div className="modal renewal-editor">
        <div className="modal-header">
          <h3 id={titleId}>{title}</h3>
          <button
            className="modal-close"
            type="button"
            data-close-modal=""
            aria-label="Fechar"
          >
            ×
          </button>
        </div>
        {children}
        <div className="modal-footer">
          {summary}
          <button className="btn btn-muted" type="button" data-close-modal="">
            Cancelar
          </button>
          {footer}
        </div>
      </div>
    </div>
  );
}

function PaymentOptions() {
  return (
    <>
      <option value="">Selecione</option>
      <option>PIX</option>
      <option>Dinheiro</option>
      <option>Cartão</option>
    </>
  );
}

export function RenewalModals({
  renewal,
  planos,
  servidores,
  mensagens,
  csrfToken,
}: {
  renewal?: any;
  planos?: any;
  servidores?: any;
  mensagens?: any;
  csrfToken?: any;
}) {
  const { single, multi, preference, singleErrors, multiErrors } = renewal;
  const singleId = 'modal-add-pagamento-form',
    multiId = 'renovar-planos-form';
  const blocked = (kind) =>
    renewal.sendMessage[kind] && (preference.pending || !preference.ready);
  function props(name, kind = 'single', type = 'input', required = true) {
    const state = kind === 'single' ? single : multi;
    const errors = kind === 'single' ? singleErrors : multiErrors;
    const update =
      kind === 'single' ? renewal.updateSingle : renewal.updateMulti;
    const selected =
      kind === 'single'
        ? Boolean(single.servidor)
        : multi.escolhas.some((group) => group.selecao === multi.selecao);
    const isRequired =
      required &&
      (name === (kind === 'single' ? 'servidor' : 'selecao') || selected);
    const handler = (event) => update(name, event.currentTarget.value);
    return {
      name,
      value: state[name],
      className: errors[name] ? 'input input-error' : 'input',
      required: isRequired,
      'data-required': isRequired ? '1' : undefined,
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': `${kind === 'single' ? singleId : multiId}-error-${name}`,
      onChange: type === 'select' ? handler : () => {},
      onInput: type === 'select' ? undefined : handler,
      onBlur: type === 'select' ? undefined : handler,
    };
  }
  function message(kind) {
    const id = kind === 'single' ? singleId : multiId;
    const errors = kind === 'single' ? singleErrors : multiErrors;
    const checked = renewal.sendMessage[kind];
    const error = checked
      ? preference.error || errors.mensagem_pagamento_id
      : '';
    return (
      <div className="field full">
        <input
          type="hidden"
          name="enviar_mensagem_renovacao"
          value={checked ? '1' : '0'}
        />
        <label
          className="renewal-message-toggle"
          htmlFor={`${id}-send-message`}
        >
          <input
            type="checkbox"
            id={`${id}-send-message`}
            checked={checked}
            onChange={(event) =>
              renewal.toggleMessage(kind, event.currentTarget.checked)
            }
          />
          <span>Enviar mensagem no WhatsApp</span>
        </label>
        <small>
          {checked
            ? 'A renovação só será salva após a confirmação do envio.'
            : 'A renovação será salva sem enviar mensagem.'}
        </small>
        <label htmlFor={`${id}-message`} hidden={!checked}>
          Modelo da mensagem
        </label>
        <select
          className="input"
          id={`${id}-message`}
          name="mensagem_pagamento_id"
          data-last-message-select=""
          value={preference.value}
          disabled={!checked || preference.pending}
          hidden={!checked}
          onChange={(event) => renewal.saveMessage(event.currentTarget.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-error-mensagem_pagamento_id`}
        >
          <option value="">Selecione uma mensagem</option>
          {mensagens.map((m) => (
            <option key={m.id} value={m.id}>
              {m.titulo}
            </option>
          ))}
        </select>
        {checked && preference.pending && (
          <small role="status">Sincronizando mensagem…</small>
        )}
        <small
          className="field-error"
          id={`${id}-error-mensagem_pagamento_id`}
          data-error-for="mensagem_pagamento_id"
          role="alert"
        >
          {error}
        </small>
        {checked && preference.error && (
          <button
            className="btn btn-muted"
            type="button"
            onClick={renewal.reloadMessage}
          >
            Tentar novamente
          </button>
        )}
      </div>
    );
  }
  const group = multi.escolhas.find((g) => g.selecao === multi.selecao);
  const option = group?.opcoes.find(
    (o) => Number(o.periodos) === Number(multi.periodos),
  );
  const itemDuration = (item, count) =>
    opcoesRenovacao(item, item.valor).find(
      (entry) => entry.periodos === Number(count),
    )?.label;
  const durationLabel = (count) => {
    const labels = [
      ...new Set<string>(
        group.dados.itens.map((item) => itemDuration(item, count)),
      ),
    ];
    return labels.length === 1 && labels[0]
      ? labels[0]
      : `${count} ${Number(count) === 1 ? 'período' : 'períodos'} por servidor`;
  };
  const missingCatalog = single.id && (!single.plano || !single.servidor);
  return (
    <>
      <Modal
        id="modal-add-pagamento"
        titleId="pagamento-title"
        title="Renovar"
        summary={
          single.servidor && (
            <div
              className="renewal-total"
              aria-live="polite"
              aria-atomic="true"
            >
              <span>Total</span>
              <strong data-single-total="">{formatMoney(single.valor)}</strong>
            </div>
          )
        }
        footer={
          <button
            className="btn btn-primary"
            type="submit"
            form={singleId}
            disabled={
              blocked('single') || !single.id || renewal.submitting.single
            }
          >
            {renewal.submitting.single ? 'Renovando…' : 'Renovar'}
          </button>
        }
      >
        <form
          method="post"
          action="/clientes"
          id={singleId}
          ref={renewal.singleRef}
          className="modal-body"
          data-native-submit="1"
          noValidate
          onSubmit={(event) => renewal.validate(event, 'single')}
        >
          <CsrfInput token={csrfToken} />
          <input type="hidden" name="action" value="add_pagamento" />
          <input type="hidden" name="id" value={single.id} />
          <div className="renewal-customer">
            <span className="renewal-customer-icon">
              <Icon name="users" />
            </span>
            <strong>{single.nome}</strong>
          </div>
          <div id="modal-add-pagamento-error">
            {missingCatalog && (
              <PanelNotice
                inline
                error
                title="Confira o servidor e o plano"
                text={
                  !single.originalServer?.nome
                    ? 'Defina o servidor em Editar cliente.'
                    : 'Selecione o servidor e o plano.'
                }
              />
            )}
          </div>
          <Field
            formId={singleId}
            full
            name="servidor"
            label="Servidor *"
            error={singleErrors.servidor}
          >
            <select
              {...props('servidor', 'single', 'select')}
              data-renovacao-servidor=""
            >
              <option value="">Selecione</option>
              {servidores
                .filter((s) => s.nome === single.originalServer?.nome)
                .map((s) => (
                  <option key={s.id} value={s.nome}>
                    {s.nome}
                  </option>
                ))}
              {single.originalServer?.nome &&
                !servidores.some(
                  (s) => s.nome === single.originalServer.nome,
                ) && (
                  <option value={single.originalServer.nome}>
                    {single.originalServer.nome} (atual)
                  </option>
                )}
            </select>
          </Field>
          <fieldset
            className="renewal-fields"
            hidden={!single.servidor}
            disabled={!single.servidor}
          >
            <div className="renewal-grid">
              <Field
                formId={singleId}
                full
                name="plano"
                label="Plano *"
                error={singleErrors.plano}
              >
                <select
                  {...props('plano', 'single', 'select')}
                  data-renovacao-plano=""
                >
                  <option value="">Selecione</option>
                  {planos
                    .filter((p) => p.ativo)
                    .map((p) => (
                      <option key={p.id} value={p.nome}>
                        {p.nome}
                      </option>
                    ))}
                  {single.originalPlan?.nome &&
                    !planos.some(
                      (p) => p.ativo && p.nome === single.originalPlan.nome,
                    ) && (
                      <option value={single.originalPlan.nome}>
                        {single.originalPlan.nome} (atual)
                      </option>
                    )}
                </select>
              </Field>
              <Field
                formId={singleId}
                name="telas"
                label="Telas *"
                error={singleErrors.telas}
              >
                <input
                  {...props('telas')}
                  type="number"
                  min="1"
                  step="1"
                  data-telas-input=""
                />
              </Field>
              <Field
                formId={singleId}
                name="valor"
                label="Valor (R$) *"
                error={singleErrors.valor}
              >
                <input
                  {...props('valor')}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0,00"
                />
              </Field>
              <Field
                formId={singleId}
                name="pago_em"
                label="Pago em"
                error={singleErrors.pago_em}
              >
                <DateInput
                  {...props('pago_em', 'single', 'input', false)}
                  placeholder="dd/mm/aaaa"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  pattern="\d{2}/\d{2}/\d{4}"
                  title="Use dd/mm/aaaa"
                  data-date-mask=""
                />
              </Field>
              <Field
                formId={singleId}
                name="hora_vencimento"
                label="Horário *"
                error={singleErrors.hora_vencimento}
              >
                <input {...props('hora_vencimento')} type="time" />
              </Field>
              <Field
                formId={singleId}
                name="forma_pagamento"
                label="Pagamento *"
                error={singleErrors.forma_pagamento}
              >
                <select {...props('forma_pagamento', 'single', 'select')}>
                  <PaymentOptions />
                </select>
              </Field>
              <Field
                formId={singleId}
                name="vencimento"
                label="Vencimento *"
                error={singleErrors.vencimento}
              >
                <DateInput
                  {...props('vencimento')}
                  placeholder="dd/mm/aaaa"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  pattern="\d{2}/\d{2}/\d{4}"
                  title="Use dd/mm/aaaa"
                  data-date-mask=""
                />
              </Field>
              <input
                type="hidden"
                name="creditos_gastos"
                value={single.creditos_gastos}
                data-creditos-input=""
              />
              <RenewalDetails single={single} />
              {message('single')}
            </div>
          </fieldset>
        </form>
      </Modal>
      <Modal
        id="modal-renovar-planos"
        title="Renovar servidores"
        summary={
          <div className="renewal-total" aria-live="polite" aria-atomic="true">
            <span>Total</span>
            <strong data-multi-total="">
              {option ? formatMoney(option.valor) : '—'}
            </strong>
          </div>
        }
        footer={
          <button
            className="btn btn-primary"
            type="submit"
            form={multiId}
            disabled={
              blocked('multi') ||
              multi.loading ||
              Boolean(multi.error) ||
              !multi.chave ||
              renewal.submitting.multi
            }
          >
            {renewal.submitting.multi ? 'Renovando…' : 'Renovar'}
          </button>
        }
      >
        <form
          method="post"
          action="/clientes"
          id={multiId}
          ref={renewal.multiRef}
          className="modal-body"
          data-native-submit="1"
          noValidate
          onSubmit={(event) => renewal.validate(event, 'multi')}
        >
          <CsrfInput token={csrfToken} />
          <input type="hidden" name="action" value="renovar_planos" />
          <input type="hidden" name="id" value={multi.id} />
          <input type="hidden" name="chave" value={multi.chave} />
          <div className="renewal-customer">
            <span className="renewal-customer-icon">
              <Icon name="users" />
            </span>
            <strong data-multi-nome="">{multi.nome}</strong>
          </div>
          <div data-multi-erro="" hidden={!multi.loading && !multi.error}>
            {(multi.loading || multi.error) && (
              <PanelNotice
                inline
                pending={multi.loading}
                error={!multi.loading}
                title={multi.loading ? 'Carregando planos…' : undefined}
                text={multi.error || 'Aguarde um instante.'}
              />
            )}
          </div>
          <div className="renewal-grid">
            <Field
              formId={multiId}
              full
              name="selecao"
              label="Servidores *"
              error={multiErrors.selecao}
            >
              <select
                {...props('selecao', 'multi', 'select')}
                disabled={multi.loading}
              >
                <option value="">Selecione os servidores</option>
                {multi.escolhas.map((g) => (
                  <option key={g.selecao} value={g.selecao}>
                    {g.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <fieldset
            className="renewal-fields"
            hidden={!group}
            disabled={!group}
          >
            <div className="renewal-grid">
              <Field
                formId={multiId}
                full
                name="periodos"
                label="Duração *"
                error={multiErrors.periodos}
              >
                <select
                  {...props('periodos', 'multi', 'select')}
                  disabled={multi.loading}
                >
                  {group?.opcoes.map((o) => (
                    <option key={o.periodos} value={o.periodos}>
                      {durationLabel(o.periodos)} · {formatMoney(o.valor)}
                    </option>
                  ))}
                </select>
              </Field>
              <div
                className="field full renewal-summary"
                data-multi-resumo=""
                aria-live="polite"
                aria-atomic="true"
              >
                {option &&
                  group.dados.itens.map((item, index) => {
                    const dateName =
                      item.chave === 'principal'
                        ? 'vencimento_principal'
                        : 'vencimento_adicional';
                    return (
                      <article
                        className="renewal-server"
                        key={`${item.servidor}-${index}`}
                      >
                        <div className="renewal-server-heading">
                          <strong>{item.servidor}</strong>
                          <strong>
                            {formatMoney(item.valor * option.periodos)}
                          </strong>
                        </div>
                        <p className="renewal-server-plan">
                          {item.plano} · {itemDuration(item, option.periodos)}
                        </p>
                        <div className="renewal-server-date">
                          <Field
                            formId={multiId}
                            name={dateName}
                            label="Vencimento *"
                            error={multiErrors[dateName]}
                          >
                            <DateInput
                              {...props(dateName, 'multi')}
                              placeholder="dd/mm/aaaa"
                              inputMode="numeric"
                              autoComplete="off"
                              maxLength={10}
                              pattern="\d{2}/\d{2}/\d{4}"
                              title="Use dd/mm/aaaa"
                              data-date-mask=""
                            />
                          </Field>
                        </div>
                      </article>
                    );
                  })}
              </div>
              <Field
                formId={multiId}
                full
                name="forma_pagamento"
                label="Pagamento *"
                error={multiErrors.forma_pagamento}
              >
                <select {...props('forma_pagamento', 'multi', 'select')}>
                  <PaymentOptions />
                </select>
              </Field>
              {message('multi')}
            </div>
          </fieldset>
        </form>
      </Modal>
    </>
  );
}
