import { useId, useState } from 'react';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { DialogTabList, useDialogTabs } from '../../components/ui/DialogTabs.tsx';
import { appHhmm, appTodayIso } from '../../../../shared/dates.ts';
import { formatDateBr } from '../../../../shared/format.ts';

const durations = [[30, '30 min'], [60, '1 hora'], [120, '2 horas'], [360, '6 horas'], [1440, '24 horas']] as const;
const trialTabs = [
  { id: 'pessoa', label: 'Quem vai testar', icon: 'users' },
  { id: 'acesso', label: 'Acesso', icon: 'key' },
  { id: 'termino', label: 'Término', icon: 'clock' },
];
function endAfter(minutes: number) {
  const end = new Date(Date.now() + minutes * 60000);
  return { date: appTodayIso(end), time: appHhmm(end) };
}

export function TrialCreateDialog({ data, onClose }: { data: any; onClose: () => void }) {
  const formId = useId();
  const [duration, setDuration] = useState<number | null>(120);
  const [end, setEnd] = useState(() => endAfter(120));
  const [showPassword, setShowPassword] = useState(false);
  const submit = useNativeSubmit();
  const tabs = useDialogTabs(trialTabs);
  const servers = data.servidores || [];
  return (
    <NativeDialog title={<><Icon name="clock" /> Adicionar teste</>} width={700}
      className="trial-create-dialog" onClose={onClose}
      footer={<>
        <button className="btn btn-muted" type="button" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" type="submit" form={formId} disabled={!servers.length}>Criar teste</button>
      </>}>
      <DialogTabList state={tabs} label="Etapas do teste" />
      <form id={formId} ref={tabs.formRef} method="post" action="/clientes" className="modal-body trial-create-form"
        onSubmit={submit} autoComplete="off">
        <CsrfInput token={data.csrfToken} />
        <input type="hidden" name="action" value="create_teste" />
        <input type="hidden" name="origem_teste" value="1" />
        <p className="muted trial-create-intro">Cadastre quem vai experimentar o serviço e escolha quando o acesso termina.</p>
        <fieldset className="trial-create-section" {...tabs.panel('pessoa')}>
          <div className="trial-create-grid">
            <label className="field">
              <span>Nome *</span>
              <input className="input" name="nome" placeholder="Nome de quem vai testar" required maxLength={190} autoComplete="name" />
            </label>
            <label className="field">
              <span>WhatsApp com DDD *</span>
              <input className="input" type="tel" name="telefone" placeholder="(11) 99999-9999" required maxLength={30} autoComplete="tel" />
              <small className="muted">Para outro país, informe + e o código do país.</small>
            </label>
          </div>
          <label className="field">
            <span>Notas internas (opcional)</span>
            <textarea className="input" name="observacoes" rows={2} maxLength={2000} placeholder="Preferências ou informações sobre este teste" />
          </label>
        </fieldset>
        <fieldset className="trial-create-section" {...tabs.panel('acesso')}>
          <label className="field">
            <span>Servidor *</span>
            <select className="input" name="servidor" required defaultValue="" disabled={!servers.length}>
              <option value="">Selecione o servidor do teste</option>
              {servers.map((server) => <option key={server.id ?? server.nome} value={server.nome}>{server.nome}</option>)}
            </select>
          </label>
          {!servers.length && <p className="muted">Cadastre um <a href="/servidores">servidor</a> para adicionar um teste.</p>}
          <div className="trial-create-grid">
            <label className="field">
              <span>Usuário do acesso</span>
              <input className="input" name="user" placeholder="Usuário criado no servidor" maxLength={190} autoComplete="off" />
            </label>
            <label className="field">
              <span>Senha do acesso</span>
              <div className="trial-password-field">
                <input className="input" type={showPassword ? 'text' : 'password'} name="senha" placeholder="Senha do teste" maxLength={190} autoComplete="new-password" />
                <button className="btn btn-ghost" type="button" onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword}><Icon name="eye" /></button>
              </div>
            </label>
            <label className="field">
              <span>Aplicativo (opcional)</span>
              <select className="input" name="aplicativo" defaultValue="">
                <option value="">Não informado</option>
                {(data.aplicativos || []).map((app) => <option key={app} value={app}>{app}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Dispositivo (opcional)</span>
              <select className="input" name="dispositivo" defaultValue="">
                <option value="">Não informado</option>
                {(data.dispositivos || []).map((device) => <option key={device} value={device}>{device}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
        <fieldset className="trial-create-section" {...tabs.panel('termino')}>
          <div className="trial-duration-options" role="group" aria-label="Duração do teste">
            {durations.map(([minutes, label]) => <button key={minutes} type="button"
              className={`trial-duration-option${duration === minutes ? ' is-selected' : ''}`}
              aria-pressed={duration === minutes} onClick={() => { setDuration(minutes); setEnd(endAfter(minutes)); }}>{label}</button>)}
          </div>
          <div className="trial-create-grid">
            <label className="field">
              <span>Data de término *</span>
              <input className="input" type="date" name="vencimento" value={end.date} required
                min={appTodayIso()} onChange={(event) => { setDuration(null); setEnd({ ...end, date: event.target.value }); }} />
            </label>
            <label className="field">
              <span>Horário de término *</span>
              <input className="input" type="time" name="hora_vencimento" value={end.time} required
                onChange={(event) => { setDuration(null); setEnd({ ...end, time: event.target.value }); }} />
            </label>
          </div>
          <div className="trial-end-summary"><Icon name="calendar" />
            <span>Termina em <strong>{formatDateBr(end.date)} às {end.time}</strong><small>Horário de Brasília</small></span>
          </div>
          <p className="muted trial-reminder-hint">Programe o lembrete de término na aba <a href="/automacao">Automação</a>.</p>
        </fieldset>
      </form>
    </NativeDialog>
  );
}
