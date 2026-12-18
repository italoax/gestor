import { publicPageMetadata, publicViewport } from '../../lib/publicMetadata.ts';
import {
  LegalContact,
  LegalDocument,
} from '../../features/legal/LegalDocument.tsx';
import { legalDocuments } from '../../../../shared/legalDocuments.ts';

export const viewport = publicViewport;

export const metadata = publicPageMetadata({
  title: 'Política de Privacidade | IXTV Streaming',
  description:
    'Saiba como a IXTV Streaming utiliza dados pessoais e como entrar em contato para exercer seus direitos.',
  path: '/politica-de-privacidade',
});

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Política de Privacidade"
      version={legalDocuments.privacyVersion}
      introduction="Esta política explica o uso de dados pessoais no site ixstreaming.com.br, no atendimento e nos recursos de acesso e pagamento da IXTV Streaming."
    >
      <section>
        <h2>1. Responsável e contato</h2>
        <p>
          A IXTV Streaming é a responsável pelo atendimento e pela gestão dos
          dados relacionados aos serviços que oferece neste site. Para dúvidas
          sobre privacidade ou solicitações sobre seus dados, procure o{' '}
          <LegalContact />. Informe que sua solicitação é sobre privacidade; não
          envie senhas ou códigos de autenticação.
        </p>
      </section>
      <section>
        <h2>2. Dados utilizados</h2>
        <ul>
          <li>
            Registro de aceite: código do registro, data e hora, versões dos
            termos e da política de privacidade e texto da declaração marcada. O
            registro é opcional e não verifica sua identidade. O código fica
            no registro interno e não é incluído nas mensagens de WhatsApp.
            Esse aceite não é
            autorização para publicidade nem confirmação da compra de um plano.
          </li>
          <li>
            Atendimento: nome, telefone e informações que você enviar ao
            conversar conosco.
          </li>
          <li>
            Serviço: identificação do cliente, usuário de acesso, plano,
            aparelho, quantidade de telas, vencimento e histórico de atendimento
            e renovação.
          </li>
          <li>
            Pagamento: valor, situação da cobrança, identificador da transação e
            dados do pagador solicitados pela instituição de pagamento, conforme
            a modalidade escolhida.
          </li>
          <li>
            Acesso e segurança: endereço IP, informações do navegador, registros
            de acesso e sessão, além de preferências salvas no dispositivo.
          </li>
        </ul>
        <p>
          A navegação pelas páginas informativas não exige cadastro. Dados
          necessários para atendimento, ativação ou pagamento serão solicitados
          ao utilizar esses recursos.
        </p>
      </section>
      <section>
        <h2>3. Finalidades e bases legais</h2>
        <p>
          Usamos os dados para responder a pedidos, prestar o serviço,
          administrar acessos, processar pagamentos e comunicar vencimentos.
          Essas operações se relacionam à contratação e à execução do serviço.
          Obrigações legais e o exercício de direitos também podem justificar a
          guarda de registros. A prevenção de fraudes e a segurança podem se
          apoiar em legítimo interesse, respeitados os direitos do titular.
          Quando uma atividade depender de consentimento, ele será solicitado de
          forma específica e poderá ser revogado.
        </p>
        <p>
          Não é necessário aceitar os termos para tirar dúvidas, pedir
          cancelamento ou exercer direitos sobre dados. O registro opcional das
          regras do site serve para documentar a declaração feita pelo
          visitante; a política de privacidade é um aviso sobre o tratamento de
          dados.
        </p>
      </section>
      <section>
        <h2>4. Compartilhamento e serviços externos</h2>
        <p>
          Conforme o recurso utilizado, os dados necessários podem ser tratados
          por fornecedores de hospedagem, comunicação, operação do acesso e
          processamento de pagamentos, ou apresentados a autoridades quando
          houver obrigação legal. O compartilhamento deve se limitar à
          finalidade correspondente.
        </p>
        <p>
          Ao abrir o WhatsApp, o Instagram ou uma página de pagamento externa,
          você também estará sujeito às políticas do respectivo fornecedor.
          Esses serviços podem tratar dados em outros países, conforme suas
          condições e os mecanismos de transferência previstos na legislação.
        </p>
      </section>
      <section>
        <h2>5. Cookies e armazenamento no dispositivo</h2>
        <p>
          As áreas autenticadas e o registro de aceite utilizam cookies de
          sessão para proteger operações. Nas áreas autenticadas, eles também
          mantêm o acesso. Preferências de aparência e efeitos visuais podem ser
          salvas no armazenamento local. O aplicativo instalável também pode
          manter arquivos estáticos no dispositivo para facilitar o
          carregamento.
        </p>
        <p>
          Você pode apagar esses dados nas configurações do navegador. Bloquear
          cookies pode impedir o login e recursos que dependem da sessão; as
          páginas de privacidade e termos continuam acessíveis sem login.
        </p>
        <div className="legal-table-scroll">
          <table>
            <caption>Armazenamento utilizado nesta versão do site</caption>
            <thead>
              <tr>
                <th scope="col">Recurso</th>
                <th scope="col">Finalidade</th>
                <th scope="col">Duração e controle</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Cookies de sessão</th>
                <td>Proteção do login e do registro opcional de aceite.</td>
                <td>
                  Cookies de sessão ou até a expiração informada pelo recurso;
                  sessões anônimas no servidor têm expiração padrão de 8 horas.
                  Você pode removê-los no navegador.
                </td>
              </tr>
              <tr>
                <th scope="row">ixstreaming:terms-choice</th>
                <td>
                  Lembrar se você aceitou ou recusou o aviso, junto das versões
                  dos documentos apresentados, sem adicionar dados às mensagens.
                </td>
                <td>
                  Fica no armazenamento local deste navegador até você rever a
                  escolha ou limpar os dados do site. O aviso volta a aparecer
                  quando os termos ou a política de privacidade são atualizados.
                </td>
              </tr>
              <tr>
                <th scope="row">gestor-theme e gestor:pause-effects</th>
                <td>Guardar a aparência e a preferência de efeitos visuais.</td>
                <td>
                  Ficam no armazenamento local até você alterar a preferência ou
                  limpar os dados do site.
                </td>
              </tr>
              <tr>
                <th scope="row">Cache do aplicativo instalável</th>
                <td>
                  Arquivos estáticos e aviso de indisponibilidade de rede.
                </td>
                <td>
                  Renovado com as versões do aplicativo ou apagado ao limpar os
                  dados do site. Páginas dinâmicas com dados de clientes não são
                  guardadas nesse cache.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Esta versão não integra ferramentas de publicidade ou análise de
          audiência de terceiros. Serviços externos acessados por links têm suas
          próprias práticas.
        </p>
      </section>
      <section>
        <h2>6. Conservação e segurança</h2>
        <p>
          Os dados são mantidos pelo período necessário às finalidades
          descritas, incluindo obrigações legais e a resolução de pendências.
          Encerradas essas necessidades, devem ser excluídos ou anonimizados,
          considerando os ciclos de cópias de segurança e as hipóteses legais de
          conservação.
        </p>
        <p>
          O sistema utiliza controles de acesso e medidas de proteção de sessões
          e credenciais. Nenhum ambiente elimina todos os riscos; mantenha seus
          dados de acesso em sigilo e avise o atendimento se identificar uso
          indevido.
        </p>
      </section>
      <section>
        <h2>7. Seus direitos</h2>
        <p>
          Nos termos da LGPD, você pode solicitar confirmação do tratamento,
          acesso, correção, informações sobre compartilhamento, anonimização,
          bloqueio ou eliminação de dados irregulares e, quando cabíveis,
          portabilidade e exclusão. Também pode revogar consentimento, se opor a
          tratamento irregular e apresentar petição à autoridade de proteção de
          dados.
        </p>
        <p>
          Faça seu pedido pelo <LegalContact />. Podemos solicitar informações
          proporcionais para confirmar sua identidade e proteger seus dados. A
          resposta observará os prazos legais e explicará eventuais limites de
          atendimento, como uma obrigação de conservar registros.
        </p>
        <p>
          Para confirmação e acesso, a LGPD prevê resposta simplificada imediata
          ou declaração completa em até 15 dias. Outros pedidos seguem seus
          prazos aplicáveis. Quando necessário, será pedida uma confirmação de
          identidade proporcional ao risco, sem exigir o envio de senhas.
        </p>
        <p>
          Consulte a{' '}
          <a href="https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html">
            Lei Geral de Proteção de Dados Pessoais (LGPD)
          </a>
          .
        </p>
      </section>
      <section>
        <h2>8. Atualizações desta política</h2>
        <p>
          Esta página poderá ser atualizada para refletir mudanças no serviço ou
          nas regras aplicáveis. A data da versão está no início do documento.
          Alterações que exijam informação específica ou novo consentimento
          serão comunicadas pelo canal adequado.
        </p>
        <p>
          Veja também os <a href="/termos-de-uso">Termos de Uso</a>.
        </p>
      </section>
    </LegalDocument>
  );
}
