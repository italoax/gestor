import { publicPageMetadata, publicViewport } from '../../lib/publicMetadata.ts';
import {
  LegalContact,
  LegalDocument,
} from '../../features/legal/LegalDocument.tsx';
import { legalDocuments } from '../../../../shared/legalDocuments.ts';

export const viewport = publicViewport;

export const metadata = publicPageMetadata({
  title: 'Termos de Uso | IXTV Streaming',
  description:
    'Conheça as condições de uso do site e de contratação, pagamento, suporte e cancelamento na IXTV Streaming.',
  path: '/termos-de-uso',
});

export default function TermsPage() {
  return (
    <LegalDocument
      title="Termos de Uso"
      version={legalDocuments.termsVersion}
      introduction="Estes termos apresentam as condições de uso do site ixstreaming.com.br e dos recursos de atendimento e contratação da IXTV Streaming. Leia as condições do plano antes de contratar."
    >
      <section>
        <h2>1. Site e atendimento</h2>
        <p>
          O site apresenta planos de TV online, informações de compatibilidade e
          canais de atendimento. A contratação e a ativação são combinadas com o{' '}
          <LegalContact />. A simples navegação não cria uma assinatura nem
          autoriza cobranças.
        </p>
        <p>
          O registro de aceite desta página se refere às regras do site. A
          contratação de um plano exige uma oferta identificada e sua
          confirmação pelo atendimento. Dúvidas, reclamações, cancelamentos e
          pedidos sobre privacidade podem ser feitos sem aceitar estes termos
          novamente.
        </p>
      </section>
      <section>
        <h2>2. Planos e contratação</h2>
        <p>
          Antes de pagar, confirme o preço, a duração, o modelo do aparelho, o
          aplicativo necessário, a quantidade de telas e as condições de
          ativação e renovação. A marca do aparelho, por si só, não garante
          compatibilidade. Cada crédito corresponde a uma tela, conforme a
          oferta apresentada.
        </p>
        <p>
          Os testes, quando disponíveis, seguem as condições anunciadas para
          cada plano e aparelho. Eles não substituem a confirmação dos detalhes
          da contratação. Guarde as informações da oferta e os comprovantes.
        </p>
        <p>
          Antes da confirmação, o atendimento deve apresentar por escrito o
          resumo do pedido, o preço total e eventuais custos adicionais, a forma
          de pagamento, o prazo de ativação e as restrições do serviço. Você
          pode corrigir os dados antes de concluir e receber uma cópia
          conservável da oferta e do contrato após a contratação.
        </p>
      </section>
      <section>
        <h2>3. Pagamentos e renovação</h2>
        <p>
          Confira os dados e o valor da cobrança antes de concluir o pagamento.
          A confirmação pode depender do processamento da instituição
          financeira. Se o pagamento estiver aprovado e o acesso ainda não tiver
          sido atualizado, procure o atendimento antes de realizar outro
          pagamento.
        </p>
        <p>
          O prazo do plano, o vencimento e as condições de renovação devem ser
          informados na contratação. Qualquer alteração de preço para períodos
          futuros deverá ser comunicada previamente, respeitando a oferta e o
          período já contratado.
        </p>
        <p>
          Confira as condições de qualquer recorrência antes de autorizar o
          pagamento. O aceite dos termos do site não autoriza renovação ou
          débito automático.
        </p>
      </section>
      <section>
        <h2>4. Uso responsável e proteção do acesso</h2>
        <p>
          Forneça informações corretas, mantenha suas credenciais em sigilo e
          respeite o limite de telas contratado. Não utilize o site para
          fraudes, tentativas de invasão, acesso a dados de terceiros ou
          atividades que violem a legislação ou direitos autorais. Não
          redistribua acessos ou conteúdos sem autorização.
        </p>
        <p>
          Se suspeitar de acesso indevido à sua conta, comunique o atendimento.
        </p>
      </section>
      <section>
        <h2>5. Compatibilidade, disponibilidade e suporte</h2>
        <p>
          A experiência depende da conexão à internet, do aparelho e do
          aplicativo utilizado. Informe o modelo e a dificuldade encontrada para
          receber orientação. Manutenções e falhas técnicas podem afetar o
          acesso e serão tratadas pelo atendimento, preservados os direitos do
          consumidor diante de falhas na prestação do serviço.
        </p>
        <p>
          Links para aplicativos, redes sociais e instituições de pagamento
          possuem condições próprias. Consulte essas condições antes de utilizar
          os respectivos serviços.
        </p>
      </section>
      <section id="arrependimento">
        <h2>6. Direito de arrependimento em 7 dias e cancelamento</h2>
        <p className="legal-withdrawal-notice">
          <strong>
            Você tem 7 dias corridos para se arrepender da contratação à
            distância.
          </strong>{' '}
          O prazo é contado da assinatura do contrato ou do recebimento do
          produto ou serviço, conforme o caso, nos termos do artigo 49 do Código
          de Defesa do Consumidor.
        </p>
        <p>
          Para pedir cancelamento, informar uma cobrança indevida ou solicitar
          reembolso, procure o <LegalContact /> e identifique a contratação, sem
          enviar senhas. Você também pode usar a mesma ferramenta pela qual
          contratou. Para exercer o direito de arrependimento dentro do prazo,
          não é necessário apresentar justificativa.
        </p>
        <p>
          Ao exercer o direito de arrependimento nesse prazo, você tem direito à
          devolução integral e imediata dos valores pagos, monetariamente
          atualizados, na forma da lei. Outros pedidos serão analisados conforme
          a oferta, o ocorrido e a legislação, sem exclusão dos direitos por
          falha do serviço.
        </p>
        <p>
          Consulte o{' '}
          <a href="https://legis.senado.gov.br/norma/549954/publicacao/34619932">
            Código de Defesa do Consumidor
          </a>
          .
        </p>
      </section>
      <section>
        <h2>7. Privacidade</h2>
        <p>
          O uso de dados pessoais, cookies, serviços externos e os canais para
          exercer seus direitos estão descritos na{' '}
          <a href="/politica-de-privacidade">Política de Privacidade</a>.
        </p>
        <p>
          Aceitar as regras de uso não equivale a consentir com publicidade ou
          com tratamentos de dados para qualquer finalidade. Pedidos sobre seus
          dados podem ser enviados gratuitamente pelos canais de atendimento.
        </p>
      </section>
      <section>
        <h2>8. Atualizações e legislação aplicável</h2>
        <p>
          Estes termos seguem a legislação brasileira. Atualizações serão
          publicadas com a data da versão e não afastam direitos legais ou
          condições de ofertas já contratadas. Dúvidas e solicitações podem ser
          encaminhadas ao <LegalContact />.
        </p>
      </section>
    </LegalDocument>
  );
}
