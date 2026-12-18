"use client";
import { useRef, useState, useEffect, useLayoutEffect } from "react";
import { PanelNotice } from "../../components/ui/PanelNotice.tsx";
import { describeNoticeError } from "../../lib/browser/panel-feedback.ts";
import { Icon } from "../../components/ui/primitives.tsx";
import { publicAssetUrl } from "../../lib/publicAssets.ts";

export function LoginScreen({ data }: { data?: any }) {
  const [visible, setVisible] = useState(false);
  // Qual formulário está enviando (o botão dele mostra o carregamento).
  const [busy, setBusy] = useState<string | false>(false);
  const [recovery, setRecovery] = useState(false);
  // "Esqueceu a senha?" troca o formulário de login pelo do e-mail.
  const [forgot, setForgot] = useState(false);
  const twoFactor = data.twoFactorRequired === true;
  // Código por e-mail já enviado: a tela abre direto no campo do código.
  const emailCode = !twoFactor && data.emailCode ? data.emailCode : null;
  // Primeiro o e-mail ou usuário; depois a senha ou o código por e-mail.
  const [identifier, setIdentifier] = useState<string>(
    () => data.identifier || "",
  );
  const [step, setStep] = useState<"identify" | "password">(() =>
    data.identifier ? "password" : "identify",
  );
  function changeAccount() {
    setError(null);
    setSuccess(null);
    setVisible(false);
    setStep("identify");
  }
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
    setBusy(form.dataset.busy || "login");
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
  const currentStep = twoFactor
    ? "two-factor"
    : emailCode
      ? "code"
      : forgot
        ? "forgot"
        : step;
  const heading = twoFactor
    ? "Verificação em duas etapas"
    : emailCode
      ? "Confira seu e-mail"
      : forgot
        ? "Recuperar acesso"
        : step === "password"
          ? "Digite sua senha"
          : "Entrar no painel";
  const description = twoFactor
    ? "Digite o código do Google Authenticator para acessar sua conta."
    : emailCode
      ? `Digite o código de 6 dígitos que enviamos para ${emailCode.destination}. Ele vale por 10 minutos.`
      : forgot
        ? "Informe o e-mail da sua conta. Enviaremos um link para criar uma nova senha."
        : step === "password"
          ? "Use sua senha ou receba um código por e-mail."
          : "Digite seu e-mail ou usuário para continuar.";
  const csrf = (
    <input type="hidden" name="_csrf" defaultValue={data.csrfToken} />
  );
  const spinner = (kind: string) =>
    busy === kind && (
      <span className="login-submit-spinner" aria-hidden="true" />
    );
  // A conta escolhida na primeira etapa, com "Alterar" para voltar.
  const identity = (change) => (
    <div className="login-identity">
      <span className="login-identity-avatar" aria-hidden="true">
        <Icon name="user" />
      </span>
      <span className="login-identity-value" title={identifier}>
        {identifier}
      </span>
      {change}
    </div>
  );
  let stepContent;
  if (twoFactor)
    stepContent = (
      <>
        <form
          className="login-form"
          action="/login/segundo-fator"
          method="post"
          data-busy="login"
          onSubmit={submit}
          aria-busy={Boolean(busy)}
        >
          {csrf}
          <div className="login-field">
            <label htmlFor="login-code">
              {recovery ? "Código de recuperação" : "Código do autenticador"}
            </label>
            <div
              className={`login-input${recovery ? "" : " login-code-input"}`}
            >
              <Icon name="key" />
              <input
                id="login-code"
                key={String(recovery)}
                name="code"
                type="text"
                inputMode={recovery ? "text" : "numeric"}
                autoComplete="one-time-code"
                placeholder={recovery ? "xxxx-xxxx-xxxx-xxxx-xxxx" : "000000"}
                maxLength={recovery ? 24 : 6}
                pattern={recovery ? undefined : "[0-9]{6}"}
                autoFocus
                required
              />
            </div>
            <button
              className="login-link login-field-action"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => setRecovery(!recovery)}
            >
              {recovery
                ? "Usar Google Authenticator"
                : "Usar código de recuperação"}
            </button>
          </div>
          <button className="login-btn" type="submit" disabled={Boolean(busy)}>
            {spinner("login")}
            {busy === "login" ? "Verificando…" : "Verificar e entrar"}
          </button>
        </form>
        <form
          className="login-restart"
          action="/login/cancelar"
          method="post"
          data-busy="cancel"
          onSubmit={submit}
        >
          {csrf}
          <button className="login-link" type="submit" disabled={Boolean(busy)}>
            Voltar ao login
          </button>
        </form>
      </>
    );
  else if (emailCode)
    stepContent = (
      <>
        <form
          className="login-identity-form"
          action="/login/cancelar"
          method="post"
          data-busy="cancel"
          onSubmit={submit}
        >
          {csrf}
          {identity(
            <button
              className="login-link"
              type="submit"
              disabled={Boolean(busy)}
            >
              Alterar
            </button>,
          )}
        </form>
        <form
          className="login-form"
          action="/login/codigo/verificar"
          method="post"
          data-busy="login"
          onSubmit={submit}
          aria-busy={Boolean(busy)}
        >
          {csrf}
          <div className="login-field">
            <label htmlFor="login-email-code">Código recebido</label>
            <div className="login-input login-code-input">
              <Icon name="mail" />
              <input
                id="login-email-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                pattern="[0-9]{6}"
                title="Digite os 6 números do código."
                autoFocus
                required
              />
            </div>
          </div>
          <button className="login-btn" type="submit" disabled={Boolean(busy)}>
            {spinner("login")}
            {busy === "login" ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <div className="login-alt-actions">
          <form
            action="/login/codigo"
            method="post"
            data-busy="code"
            onSubmit={submit}
          >
            {csrf}
            <input type="hidden" name="identifier" value={identifier} />
            <button
              className="login-link"
              type="submit"
              disabled={Boolean(busy)}
            >
              {busy === "code" ? "Enviando…" : "Reenviar código"}
            </button>
          </form>
          <form
            action="/login/cancelar"
            method="post"
            data-busy="cancel"
            onSubmit={submit}
          >
            {csrf}
            <input type="hidden" name="step" value="password" />
            <button
              className="login-link"
              type="submit"
              disabled={Boolean(busy)}
            >
              Entrar com senha
            </button>
          </form>
        </div>
      </>
    );
  else if (forgot)
    stepContent = (
      <form
        className="login-form"
        action="/login/esqueci"
        method="post"
        data-busy="forgot"
        onSubmit={submit}
        aria-busy={Boolean(busy)}
      >
        {csrf}
        <div className="login-field">
          <label htmlFor="login-email">E-mail da conta</label>
          <div className="login-input">
            <Icon name="mail" />
            <input
              id="login-email"
              type="email"
              name="email"
              placeholder="voce@exemplo.com"
              autoComplete="email"
              maxLength={254}
              defaultValue={identifier.includes("@") ? identifier : ""}
              autoFocus
              required
            />
          </div>
        </div>
        <button className="login-btn" type="submit" disabled={Boolean(busy)}>
          {spinner("forgot")}
          {busy === "forgot" ? "Enviando…" : "Enviar link"}
        </button>
        <button
          className="login-link login-back"
          type="button"
          disabled={Boolean(busy)}
          onClick={() => setForgot(false)}
        >
          Voltar ao login
        </button>
      </form>
    );
  else if (step === "password")
    stepContent = (
      <>
        <form
          className="login-form"
          action="/login"
          method="post"
          autoComplete="on"
          data-busy="login"
          onSubmit={submit}
          aria-busy={Boolean(busy)}
        >
          {csrf}
          {identity(
            <button
              className="login-link"
              type="button"
              disabled={Boolean(busy)}
              onClick={() => changeAccount()}
            >
              Alterar
            </button>,
          )}
          {/* Gerenciadores de senha salvam a conta junto com a senha. */}
          <input
            className="login-sr-only"
            type="text"
            name="username"
            value={identifier}
            autoComplete="username"
            tabIndex={-1}
            aria-hidden="true"
            readOnly
          />
          <div className="login-field">
            <div className="login-label-row">
              <label htmlFor="login-password">Senha</label>
              <button
                className="login-link"
                type="button"
                disabled={Boolean(busy)}
                onClick={() => {
                  setError(null);
                  setSuccess(null);
                  setForgot(true);
                }}
              >
                Esqueceu a senha?
              </button>
            </div>
            <div className="login-input login-password-control">
              <Icon name="lock" />
              <input
                id="login-password"
                type={visible ? "text" : "password"}
                name="password"
                placeholder="Sua senha"
                autoComplete="current-password"
                enterKeyHint="go"
                autoFocus
                required
              />
              <button
                type="button"
                className="login-reveal"
                aria-controls="login-password"
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={visible}
                title={visible ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setVisible(!visible)}
              >
                <Icon name={visible ? "eye-off" : "eye"} />
              </button>
            </div>
          </div>
          <button className="login-btn" type="submit" disabled={Boolean(busy)}>
            {spinner("login")}
            {busy === "login" ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <div className="login-divider" role="separator">
          <span>ou</span>
        </div>
        <form
          className="login-code-request"
          action="/login/codigo"
          method="post"
          data-busy="code"
          onSubmit={submit}
        >
          {csrf}
          <input type="hidden" name="identifier" value={identifier} />
          <button
            className="login-btn login-btn-secondary"
            type="submit"
            disabled={Boolean(busy)}
          >
            {busy === "code" ? spinner("code") : <Icon name="mail" />}
            {busy === "code" ? "Enviando código…" : "Receber código por e-mail"}
          </button>
        </form>
      </>
    );
  else
    stepContent = (
      <form
        className="login-form"
        autoComplete="on"
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(
            new FormData(event.currentTarget).get("username") ?? "",
          ).trim();
          if (!value) return;
          setError(null);
          setSuccess(null);
          setIdentifier(value);
          setStep("password");
        }}
      >
        {csrf}
        <div className="login-field">
          <label htmlFor="login-username">E-mail ou usuário</label>
          <div className="login-input">
            <Icon name="user" />
            <input
              id="login-username"
              type="text"
              name="username"
              placeholder="voce@exemplo.com"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="next"
              spellCheck={false}
              maxLength={254}
              defaultValue={identifier}
              autoFocus
              required
            />
          </div>
        </div>
        <button className="login-btn" type="submit">
          Continuar
        </button>
      </form>
    );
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
            <div className="login-brand-body">
              <span className="login-eyebrow">Painel de gestão</span>
              <h1 id="login-title">Gestor IXTV</h1>
              <p className="login-subtitle">
                Clientes, cobranças e mensagens da sua operação em um só lugar.
              </p>
              <ul className="login-highlights">
                {[
                  [
                    "chart",
                    "Indicadores em tempo real",
                    "Receita, vencimentos e clientes ativos a cada acesso.",
                  ],
                  [
                    "card",
                    "Cobranças organizadas",
                    "Pagamentos e renovações com histórico completo.",
                  ],
                  [
                    "message",
                    "Mensagens automáticas",
                    "Avisos de vencimento enviados pelo WhatsApp.",
                  ],
                ].map(([icon, title, text]) => (
                  <li className="login-highlight" key={icon}>
                    <span className="login-feature-icon">
                      <Icon name={icon} />
                    </span>
                    <span>
                      <strong>{title}</strong>
                      <span>{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="login-brand-foot">
              <span>IXTV Streaming</span>
              <span className="login-secure">
                <Icon name="lock" />
                Conexão protegida
              </span>
            </div>
          </div>
          <div className="login-card" data-step={currentStep}>
            <div className="login-card-header">
              {twoFactor && (
                <span className="login-kicker">Confirmação de acesso</span>
              )}
              <h2>{heading}</h2>
              <p>{description}</p>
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
            <div
              className="login-step"
              key={currentStep}
            >
              {stepContent}
            </div>
            <p className="login-access-note">
              <Icon name="shield" />
              <span>
                Acesso restrito a usuários autorizados. Precisa de uma conta?
                Fale com o administrador.
              </span>
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
