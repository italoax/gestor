import { legalDocuments } from '../../../../shared/legalDocuments.ts';
import { supportEmail } from '../../../../shared/consumerSupport.ts';

export function TermsAcceptance() {
  return (
    <section
      id="terms-acceptance-banner"
      className="terms-acceptance"
      aria-labelledby="terms-acceptance-title"
      aria-describedby="terms-acceptance-description"
      data-terms-acceptance
      data-terms-version={legalDocuments.termsVersion}
      data-privacy-version={legalDocuments.privacyVersion}
      hidden
    >
      <span className="terms-acceptance-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          <path
            d="M12 3 5 6v5.5c0 4.3 2.9 8.2 7 9.5 4.1-1.3 7-5.2 7-9.5V6l-7-3Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="m9 12 2.2 2.2L15.5 10"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <div className="terms-acceptance-body">
        <h2 id="terms-acceptance-title">Termos e privacidade</h2>
        <p
          id="terms-acceptance-description"
          className="terms-acceptance-choice"
        >
          Ao clicar em Aceitar, você concorda com os{' '}
          <a href="/termos-de-uso" target="_blank" rel="noopener noreferrer">
            Termos de Uso do site
          </a>{' '}
          e declara estar ciente da{' '}
          <a
            href="/politica-de-privacidade"
            target="_blank"
            rel="noopener noreferrer"
          >
            Política de Privacidade
          </a>
          . Você pode navegar e falar conosco sem aceitar, e o aceite não
          contrata nenhum plano.
        </p>
        <p id="accept-terms-withdrawal" className="terms-acceptance-withdrawal">
          <strong>7 dias para desistir</strong> de contratações à distância
          (art. 49 do CDC).{' '}
          <a
            href="/termos-de-uso#arrependimento"
            target="_blank"
            rel="noopener noreferrer"
          >
            Como cancelar e pedir reembolso
          </a>
        </p>
        <p id="accept-terms-note" className="terms-acceptance-note">
          Ao aceitar, registramos a data, a hora e a versão dos documentos. Isso
          não autoriza mensagens publicitárias. Dúvidas:{' '}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
        </p>
        <p
          id="accept-terms-status"
          className="terms-acceptance-status"
          role="status"
          aria-live="polite"
        />
        <p
          id="accept-terms-error"
          className="terms-acceptance-error"
          role="alert"
          hidden
        >
          Não foi possível registrar o aceite. Você pode navegar e procurar
          atendimento sem aceitar.
        </p>
      </div>
      <div className="terms-acceptance-actions">
        <button
          type="button"
          className="lp-btn lp-btn-outline"
          data-terms-dismiss
        >
          Recusar
        </button>
        <button
          type="button"
          className="lp-btn lp-btn-primary"
          data-terms-accept
          aria-describedby="accept-terms-note accept-terms-status accept-terms-error"
        >
          Aceitar
        </button>
      </div>
    </section>
  );
}
