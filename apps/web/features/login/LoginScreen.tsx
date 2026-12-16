"use client";
import { useRef, useState, useEffect, useLayoutEffect } from "react";
import { PanelNotice } from "../../components/ui/PanelNotice.tsx";
import { describeNoticeError } from "../../lib/browser/panel-feedback.ts";
import { Icon } from "../../components/ui/primitives.tsx";
import { publicAssetUrl } from "../../lib/publicAssets.ts";

export function LoginScreen({ data }: { data?: any }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  // "Esqueceu a senha?" troca o formulário de login pelo do e-mail.
  const [forgot, setForgot] = useState(false);
  const twoFactor = data.twoFactorRequired === true;
  const [success, setSuccess] = useState<string | null>(
    () => data.success?.[0] || null,
  );
  const [error, setError] = useState(() =>
    data.error?.[0] ? describeNoticeError(data.error[0]) : null,
  );
  const submitting = useRef(false);
  useLayoutEffect(() => {
    document.body.className = "login-page";
    document.body.dataset.siteReady = "1";
    // Erro no "Esqueceu a senha?": a página volta com ?esqueci=1.
    if (new URLSearchParams(location.search).has("esqueci")) setForgot(true);
  }, []);
  useEffect(() => {
    const reset = () => {
      submitting.current = false;
      setBusy(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    submitting.current = true;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      // Uma aba antiga pode guardar o token anterior a um login/logout.
      // Atualize o token e confirme o cookie antes de enviar a senha uma vez.
      const response = await fetch("/login", {
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "text/html" },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok)
        throw new Error("Não foi possível preparar o login. Tente novamente.");
      if (new URL(response.url).pathname !== "/login") {
        location.assign(response.url);
        return;
      }
      const document = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
      );
      const token = (
        document.querySelector(
          '.login-form input[name="_csrf"]',
        ) as HTMLInputElement
      )?.value;
      if (!token)
        throw new Error(
          "Não foi possível atualizar sua sessão. Reabra a página de login.",
        );
      const check = await fetch("/login?session_check=1", {
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json", "x-csrf-token": token },
        signal: AbortSignal.timeout(15000),
      });
      if (new URL(check.url).pathname !== "/login") {
        location.assign(check.url);
        return;
      }
      if (!check.ok || !(await check.json()).ok)
        throw new Error(
          "O navegador não manteve sua sessão. Permita cookies para este site e tente novamente.",
        );
      form.elements._csrf.value = token;
      HTMLFormElement.prototype.submit.call(form);
    } catch (failure) {
      setError(
        describeNoticeError(
          failure,
          "Não foi possível entrar. Tente novamente em alguns instantes.",
        ),
      );
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <link
        rel="stylesheet"
        href={publicAssetUrl("/assets/css/native-login.css")}
        precedence="panel"
      />
      <main className="login-shell" data-react-page="login">
        <section className="login-grid" aria-labelledby="login-title">
          <div className="login-brand">
            <div className="login-brand-top">
              <span className="login-brand-logo">
                <img
                  src={publicAssetUrl("/assets/images/ixlogo.svg")}
                  width="828"
                  height="350"
                  alt="IXTV Streaming"
                />
              </span>
            </div>
            <h1 id="login-title">Gestor IXTV</h1>
            <p className="login-subtitle">
              Controle clientes, cobranças e mensagens em um ambiente seguro e
              rápido.
            </p>
            <div className="login-highlights">
              {[
                [
                  "chart",
                  "Monitoramento em tempo real",
                  "Indicadores atualizados a cada acesso.",
                ],
                [
                  "card",
                  "Fluxo de pagamentos",
                  "Histórico de cobranças com filtros inteligentes.",
                ],
                [
                  "message",
                  "Mensagens automatizadas",
                  "Templates prontos para comunicação rápida.",
                ],
              ].map(([icon, title, description]) => (
                <div className="login-highlight" key={icon}>
                  <span className="login-feature-icon">
                    <Icon name={icon} />
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <span>{description}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="login-footer-note">
              <span>Precisa de acesso? Fale com o administrador.</span>
            </div>
          </div>
          <div className="login-card">
            <div className="login-card-header">
              <div className="login-card-heading">
                <span className="login-kicker">
                  {twoFactor ? "CONFIRMAÇÃO DE ACESSO" : "BEM-VINDO DE VOLTA"}
                </span>
                <span className="login-chip">
                  <Icon name="shield" />
                  Acesso restrito
                </span>
              </div>
              <h2>
                {twoFactor
                  ? "Verificação em duas etapas"
                  : forgot
                    ? "Esqueceu a senha?"
                    : "Entrar no painel"}
              </h2>
              <p>
                {twoFactor
                  ? "Digite o código do Google Authenticator para acessar sua conta."
                  : forgot
                    ? "Informe o e-mail da sua conta. Enviaremos um link para criar uma nova senha."
                    : "Informe seu usuário e sua senha para continuar."}
              </p>
            </div>
            {error && (
              <PanelNotice
                inline
                error
                title={
                  error.title === "Não foi possível concluir"
                    ? "Não foi possível entrar"
                    : error.title
                }
                text={error.text}
                onClose={() => setError(null)}
              />
            )}
            {success && !error && (
              <PanelNotice
                inline
                title="Pronto"
                text={success}
                onClose={() => setSuccess(null)}
              />
            )}
            {forgot && !twoFactor ? (
              <form
                className="login-form"
                action="/login/esqueci"
                method="post"
                onSubmit={submit}
                aria-busy={busy}
              >
                <input
                  type="hidden"
                  name="_csrf"
                  defaultValue={data.csrfToken}
                />
                <label className="login-field">
                  <span>E-mail da conta</span>
                  <input
                    type="email"
                    name="email"
                    placeholder="voce@exemplo.com"
                    autoComplete="email"
                    maxLength={254}
                    autoFocus
                    required
                  />
                </label>
                <button className="login-btn" type="submit" disabled={busy}>
                  {busy && (
                    <span className="login-submit-spinner" aria-hidden="true" />
                  )}
                  {busy ? "Enviando…" : "Enviar link"}
                </button>
                <button
                  className="login-link login-back"
                  type="button"
                  disabled={busy}
                  onClick={() => setForgot(false)}
                >
                  Voltar ao login
                </button>
              </form>
            ) : (
              <form
                className="login-form"
                action={twoFactor ? "/login/segundo-fator" : "/login"}
                method="post"
                autoComplete="on"
                onSubmit={submit}
                aria-busy={busy}
              >
                <input
                  type="hidden"
                  name="_csrf"
                  defaultValue={data.csrfToken}
                />
                {twoFactor ? (
                  <label className="login-field">
                    <span>
                      {recovery
                        ? "Código de recuperação"
                        : "Código do autenticador"}
                    </span>
                    <input
                      key={String(recovery)}
                      name="code"
                      type="text"
                      inputMode={recovery ? "text" : "numeric"}
                      autoComplete="one-time-code"
                      placeholder={
                        recovery ? "xxxx-xxxx-xxxx-xxxx-xxxx" : "000000"
                      }
                      maxLength={recovery ? 24 : 6}
                      pattern={recovery ? undefined : "[0-9]{6}"}
                      autoFocus
                      required
                    />
                  </label>
                ) : (
                  <>
                    <label className="login-field">
                      <span>Nome de usuário</span>
                      <input
                        type="text"
                        name="username"
                        placeholder="Seu usuário"
                        autoComplete="username"
                        required
                      />
                    </label>
                    <label className="login-field">
                      <span>Senha</span>
                      <div className="login-password-control">
                        <input
                          id="login-password"
                          type={visible ? "text" : "password"}
                          name="password"
                          placeholder="Sua senha"
                          autoComplete="current-password"
                          required
                        />
                        <button
                          type="button"
                          aria-controls="login-password"
                          aria-label={
                            visible ? "Ocultar senha" : "Mostrar senha"
                          }
                          aria-pressed={visible}
                          onClick={() => setVisible(!visible)}
                        >
                          {visible ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>
                    </label>
                  </>
                )}
                <div className="login-row">
                  {twoFactor ? (
                    <button
                      className="login-link"
                      type="button"
                      disabled={busy}
                      onClick={() => setRecovery(!recovery)}
                    >
                      {recovery
                        ? "Usar Google Authenticator"
                        : "Usar código de recuperação"}
                    </button>
                  ) : (
                    <button
                      className="login-link"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setError(null);
                        setSuccess(null);
                        setForgot(true);
                      }}
                    >
                      Esqueceu a senha?
                    </button>
                  )}
                </div>
                <button className="login-btn" type="submit" disabled={busy}>
                  {busy && (
                    <span className="login-submit-spinner" aria-hidden="true" />
                  )}
                  {busy
                    ? "Entrando…"
                    : twoFactor
                      ? "Verificar e entrar"
                      : "Acessar painel"}
                </button>
              </form>
            )}
            {twoFactor && (
              <form
                className="login-restart"
                action="/login/cancelar"
                method="post"
              >
                <input
                  type="hidden"
                  name="_csrf"
                  defaultValue={data.csrfToken}
                />
                <button className="login-link" type="submit" disabled={busy}>
                  Voltar ao login
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
