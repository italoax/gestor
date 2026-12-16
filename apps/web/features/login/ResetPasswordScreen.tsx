'use client';
import { useLayoutEffect, useState } from 'react';
import { PanelNotice } from '../../components/ui/PanelNotice.tsx';
import { describeNoticeError } from '../../lib/browser/panel-feedback.ts';
import { publicAssetUrl } from '../../lib/publicAssets.ts';

// Tela aberta pelo link do e-mail "Crie uma nova senha".
export function ResetPasswordScreen({ data }: { data?: any }) {
  const valid = data.valid === true;
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    data.error?.[0] ? describeNoticeError(data.error[0]) : null,
  );
  useLayoutEffect(() => {
    document.body.className = 'login-page';
    document.body.dataset.siteReady = '1';
  }, []);
  return (
    <>
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/native-login.css')}
        precedence="panel"
      />
      <main className="login-shell" data-react-page="redefinir-senha">
        <section className="login-grid is-single" aria-labelledby="reset-title">
          <div className="login-card">
            <div className="login-card-header">
              <h2 id="reset-title">Criar nova senha</h2>
              <p>
                {valid
                  ? 'Escolha uma senha com pelo menos 15 caracteres. Depois, entre com ela no painel.'
                  : 'Este link é inválido, já foi usado ou venceu (vale 30 minutos).'}
              </p>
            </div>
            {error && (
              <PanelNotice
                inline
                error
                title={error.title}
                text={error.text}
                onClose={() => setError(null)}
              />
            )}
            {valid ? (
              <form
                className="login-form"
                action="/login/redefinir"
                method="post"
                onSubmit={(event) => {
                  const form = event.currentTarget;
                  if (form.password.value !== form.password_confirm.value) {
                    event.preventDefault();
                    setError(
                      describeNoticeError(
                        'A confirmação não confere com a nova senha.',
                      ),
                    );
                    return;
                  }
                  setBusy(true);
                }}
                aria-busy={busy}
              >
                <input type="hidden" name="_csrf" defaultValue={data.csrfToken} />
                <input type="hidden" name="token" defaultValue={data.token} />
                <label className="login-field">
                  <span>Nova senha</span>
                  <div className="login-password-control">
                    <input
                      id="reset-password"
                      type={visible ? 'text' : 'password'}
                      name="password"
                      autoComplete="new-password"
                      minLength={15}
                      autoFocus
                      required
                    />
                    <button
                      type="button"
                      aria-controls="reset-password"
                      aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-pressed={visible}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                </label>
                <label className="login-field">
                  <span>Confirme a nova senha</span>
                  <input
                    type={visible ? 'text' : 'password'}
                    name="password_confirm"
                    autoComplete="new-password"
                    minLength={15}
                    required
                  />
                </label>
                <button className="login-btn" type="submit" disabled={busy}>
                  {busy && (
                    <span className="login-submit-spinner" aria-hidden="true" />
                  )}
                  {busy ? 'Salvando…' : 'Salvar nova senha'}
                </button>
              </form>
            ) : (
              <a className="login-btn" href="/login">
                Voltar ao login
              </a>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
