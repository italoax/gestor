import { Fragment } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import type { useClientForm } from './useClientForm.ts';

export function ClientAppFields({ clientForm, dispositivos, aplicativos }: {
  clientForm: ReturnType<typeof useClientForm>;
  dispositivos: any[];
  aplicativos: any[];
}) {
  return (
    <div
      className={`tab-panel ${clientForm.tab === 'apps' ? 'active' : ''}`}
      data-tab-panel="apps"
    >
      <section className="cli-apps-card">
        <strong data-app-principal="">
          {clientForm.servers[0] || 'Primeiro servidor'}
        </strong>
        <div className="client-app-fields">
          <label className="field">
            <span>
              <Icon name="monitor" />
              Dispositivo *
            </span>
            <select
              className={
                clientForm.errors.dispositivo
                  ? 'input input-error'
                  : 'input'
              }
              name="dispositivo"
              required
              data-required="1"
              data-tab="apps"
              data-field-label="Dispositivo do primeiro servidor"
              aria-invalid={Boolean(clientForm.errors.dispositivo)}
              aria-describedby="cliente-error-dispositivo"
            >
              <option value="">Selecione o dispositivo</option>
              {(typeof dispositivos !== 'undefined'
                ? dispositivos
                : []
              ).map((d, index) => {
                return (
                  <Fragment key={d?.id ?? index}>
                    <option value={d}>{d}</option>
                  </Fragment>
                );
              })}
            </select>
            <small
              className="field-error"
              data-error-for="dispositivo"
              id="cliente-error-dispositivo"
              aria-live="polite"
            >
              {clientForm.errors.dispositivo}
            </small>
          </label>
          <label className="field">
            <span>
              <Icon name="phone" />
              Aplicativo *
            </span>
            <select
              className={
                clientForm.errors.aplicativo
                  ? 'input input-error'
                  : 'input'
              }
              name="aplicativo"
              required
              data-required="1"
              data-tab="apps"
              data-field-label="Aplicativo do primeiro servidor"
              aria-invalid={Boolean(clientForm.errors.aplicativo)}
              aria-describedby="cliente-error-aplicativo"
            >
              <option value="">Selecione o aplicativo</option>
              {(typeof aplicativos !== 'undefined'
                ? aplicativos
                : []
              ).map((a, index) => {
                return (
                  <Fragment key={a?.id ?? index}>
                    <option value={a}>{a}</option>
                  </Fragment>
                );
              })}
            </select>
            <small
              className="field-error"
              data-error-for="aplicativo"
              id="cliente-error-aplicativo"
              aria-live="polite"
            >
              {clientForm.errors.aplicativo}
            </small>
          </label>
        </div>
      </section>
      <section
        className="cli-apps-card"
        data-app-adicional=""
        hidden={!clientForm.additional}
      >
        <strong data-app-segundo="">
          {clientForm.servers[1] || 'Segundo servidor'}
        </strong>
        <div className="client-app-fields">
          <label className="field">
            <span>
              <Icon name="monitor" />
              Dispositivo *
            </span>
            <select
              className={
                clientForm.errors.adicional_dispositivo
                  ? 'input input-error'
                  : 'input'
              }
              name="adicional_dispositivo"
              aria-invalid={Boolean(
                clientForm.errors.adicional_dispositivo,
              )}
              aria-describedby="cliente-error-adicional_dispositivo"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="apps"
              data-field-label="Dispositivo do segundo servidor"
            >
              <option value="">Selecione o dispositivo</option>
              {(typeof dispositivos !== 'undefined'
                ? dispositivos
                : []
              ).map((d, index) => {
                return (
                  <Fragment key={d?.id ?? index}>
                    <option value={d}>{d}</option>
                  </Fragment>
                );
              })}
            </select>
            <small
              className="field-error"
              data-error-for="adicional_dispositivo"
              id="cliente-error-adicional_dispositivo"
              aria-live="polite"
            >
              {clientForm.errors.adicional_dispositivo}
            </small>
          </label>
          <label className="field">
            <span>
              <Icon name="phone" />
              Aplicativo *
            </span>
            <select
              className={
                clientForm.errors.adicional_aplicativo
                  ? 'input input-error'
                  : 'input'
              }
              name="adicional_aplicativo"
              aria-invalid={Boolean(
                clientForm.errors.adicional_aplicativo,
              )}
              aria-describedby="cliente-error-adicional_aplicativo"
              disabled={!clientForm.additional}
              required={clientForm.additional}
              data-required={clientForm.additional ? '1' : undefined}
              data-tab="apps"
              data-field-label="Aplicativo do segundo servidor"
            >
              <option value="">Selecione o aplicativo</option>
              {(typeof aplicativos !== 'undefined'
                ? aplicativos
                : []
              ).map((a, index) => {
                return (
                  <Fragment key={a?.id ?? index}>
                    <option value={a}>{a}</option>
                  </Fragment>
                );
              })}
            </select>
            <small
              className="field-error"
              data-error-for="adicional_aplicativo"
              id="cliente-error-adicional_aplicativo"
              aria-live="polite"
            >
              {clientForm.errors.adicional_aplicativo}
            </small>
          </label>
        </div>
      </section>
    </div>
  );
}
