import {
  supportEmail,
  supportEmailUrl,
} from '../../../../src/shared/consumerSupport.ts';

export function ConsumerSupport({ contactUrl }: { contactUrl?: string }) {
  return (
    <section
      id="atendimento"
      className="wrap consumer-support"
      aria-labelledby="consumer-support-title"
    >
      <h2 id="consumer-support-title">
        Atendimento, cancelamento e privacidade
      </h2>
      <p>
        Use estes canais para dúvidas, reclamações, suspensão, cancelamento,
        arrependimento ou pedidos sobre seus dados pessoais.
      </p>
      <nav aria-label="Canais de atendimento ao consumidor">
        <a href={supportEmailUrl('Atendimento e dúvidas')}>
          Atendimento por e-mail
        </a>
        <a href={supportEmailUrl('Cancelamento ou direito de arrependimento')}>
          Solicitar cancelamento ou reembolso
        </a>
        <a
          href={supportEmailUrl(
            'Privacidade — solicitação sobre dados pessoais',
          )}
        >
          Solicitar acesso, correção ou exclusão de dados
        </a>
        {contactUrl?.startsWith('https://wa.me/') && (
          <a href={contactUrl} data-legal-support>
            Atendimento pelo WhatsApp
          </a>
        )}
      </nav>
      <p>
        Nosso e-mail: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>. Se
        a contratação foi pelo WhatsApp, você também pode usar o mesmo canal
        para cancelar.
      </p>
      <p>
        O atendimento está disponível sem aceitar estes termos. Informe apenas
        os dados necessários para localizar o pedido; não envie senhas nem
        códigos de autenticação.
      </p>
    </section>
  );
}
