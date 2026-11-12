import { legalDocuments } from '../../../../src/shared/legalDocuments.ts';
import { supportEmail } from '../../../../src/shared/consumerSupport.ts';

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
      <div className="terms-acceptance-heading">
        <h2 id="terms-acceptance-title">Termos e privacidade</h2>
        <p
          id="terms-acceptance-description"
          className="terms-acceptance-description"
        >
          Consulte nossos documentos antes de decidir. Você pode navegar e entrar
          em contato sem aceitar. O aceite do site não conclui a contratação de um
          plano.
        </p>
      </div>
      <div className="terms-acceptance-consent">
        <p className="terms-acceptance-choice">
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
          .
        </p>
        <p id="accept-terms-withdrawal" className="terms-acceptance-withdrawal">
          <strong>Direito de arrependimento: 7 dias corridos</strong> nas
          contratações à distância, conforme o art. 49 do CDC.{' '}
          <a
            href="/termos-de-uso#arrependimento"
            target="_blank"
            rel="noopener noreferrer"
          >
            Veja como solicitar cancelamento e reembolso
          </a>
          .
        </p>
        <p id="accept-terms-note" className="terms-acceptance-note">
          Ao aceitar, registramos a data, a hora e a versão dos documentos. Essa
          escolha não autoriza mensagens publicitárias.
        </p>
        <p className="terms-acceptance-note">
          Dúvidas, cancelamento e privacidade:{' '}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.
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
          className="button button-outline"
          data-terms-dismiss
        >
          Recusar
        </button>
        <button
          type="button"
          className="button button-purple"
          data-terms-accept
          aria-describedby="accept-terms-note accept-terms-status accept-terms-error"
        >
          Aceitar
        </button>
      </div>
    </section>
  );
}
