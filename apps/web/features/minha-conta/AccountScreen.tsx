'use client';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { IdentityConfirmation } from '../../components/ui/IdentityConfirmation.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { AccountSection } from './AccountSection.tsx';
import { NotificationSettings } from './NotificationSettings.tsx';
import { PasswordSettings } from './PasswordSettings.tsx';
import { PixSettings } from './PixSettings.tsx';
import { ProfileSettings } from './ProfileSettings.tsx';
import { SessionSettings } from './SessionSettings.tsx';
import { TwoFactorSettings } from './TwoFactorSettings.tsx';

export function AccountScreen({ data }: { data?: any }) {
  const account = data.account || {};
  const token = data.page.csrfToken;
  return (
    <IdentityConfirmation token={token}>
      <NativePanel data={data} path="/minha-conta">
        <link
          rel="stylesheet"
          href={publicAssetUrl('/assets/css/native-account.css')}
          precedence="panel"
        />
        <div className="container page-account" data-react-page="minha-conta">
          <AccountSection
            id="perfil"
            title="Perfil"
            description="Seus dados de acesso ao painel."
          >
            <ProfileSettings account={account} token={token} />
          </AccountSection>
          <AccountSection
            id="seguranca"
            title="Segurança"
            description="Como você entra e quem está com a conta aberta."
          >
            <PasswordSettings account={account} token={token} />
            <TwoFactorSettings csrfToken={token} />
            <SessionSettings token={token} />
          </AccountSection>
          <AccountSection
            id="pix"
            title="Recebimento por Pix"
            description="A chave que vai nas cobranças enviadas pelo WhatsApp."
          >
            <PixSettings account={account} token={token} />
          </AccountSection>
          <AccountSection
            id="notificacoes"
            title="Notificações"
            description="Avisos no aparelho, mesmo com o painel fechado."
          >
            <NotificationSettings />
          </AccountSection>
        </div>
      </NativePanel>
    </IdentityConfirmation>
  );
}
