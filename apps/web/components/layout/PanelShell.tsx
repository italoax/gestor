'use client';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import Link from 'next/link';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { Icon, CsrfInput } from '../ui/primitives.tsx';
import { PanelInteractions } from './PanelInteractions.tsx';
import { panelShellData } from '../../lib/panelData.ts';
import { ThemeSelector } from '../ui/ThemeSelector.tsx';

const menu = [
  ['Dashboard', '/dashboard', 'chart'],
  ['Clientes', '/clientes', 'users'],
  ['Teste', '/clientes-em-teste', 'clock'],
  ['Avisos', '/avisos', 'warning'],
  ['Transações', '/transacoes', 'card'],
  ['Relatórios', '/relatorios', 'file'],
  ['Cupons', '/cupons', 'tag'],
  ['Planos', '/planos', 'package'],
  ['Servidores', '/servidores', 'server'],
  ['Aplicativos', '/aplicativos', 'phone'],
  ['Dispositivos', '/dispositivos', 'monitor'],
  ['Status', '/status', 'image'],
  ['Mensagens', '/mensagens', 'message'],
  ['Automação', '/automacao', 'bolt'],
  ['Respostas automáticas', '/respostas-automaticas', 'whatsapp'],
];
const menuGroups = [
  { label: 'Operação', paths: ['/dashboard', '/clientes', '/clientes-em-teste', '/transacoes', '/relatorios', '/cupons'] },
  { label: 'Cadastros', paths: ['/planos', '/servidores', '/aplicativos', '/dispositivos'] },
  { label: 'Comunicação', paths: ['/avisos', '/status', '/mensagens', '/automacao', '/respostas-automaticas'] },
];

const PanelDataContext = createContext<((data: any) => void) | null>(null);

// O layout do painel permanece montado entre as rotas. As telas publicam
// seus dados para atualizar o título e a sessão sem recriar os controles.
export function PersistentPanel({
  data,
  children,
}: {
  data: any;
  children: React.ReactNode;
}) {
  const [currentData, setCurrentData] = useState(data);
  useLayoutEffect(() => {
    document.body.className = 'page-app';
  }, []);
  useEffect(() => {
    document.dispatchEvent(
      new CustomEvent('gestor:navigated', { detail: { url: location.href } }),
    );
  }, [currentData.currentPath]);
  useEffect(
    () => () => {
      window.__gestorShellAbort?.abort();
    },
    [],
  );
  return (
    <PanelDataContext.Provider value={setCurrentData}>
      <PanelFrame data={currentData} persistent>
        {children}
      </PanelFrame>
    </PanelDataContext.Provider>
  );
}

export function PanelShell({
  data,
  children,
}: {
  data?: any;
  children?: React.ReactNode;
}) {
  const updatePanel = useContext(PanelDataContext);
  useLayoutEffect(() => {
    if (updatePanel) updatePanel(panelShellData(data));
  }, [updatePanel, data]);
  return updatePanel ? (
    children
  ) : (
    <PanelFrame data={data}>{children}</PanelFrame>
  );
}

function PanelFrame({
  data,
  children,
  persistent = false,
}: {
  data: any;
  children?: React.ReactNode;
  persistent?: boolean;
}) {
  const currentPath = data.currentPath || '/clientes';
  const isActive = (href) =>
    currentPath === href || currentPath.startsWith(href + '/');
  // Em tela baixa o menu rola: mantém o item da tela atual à vista.
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.sidebar-nav');
    const link = nav?.querySelector<HTMLElement>('.sidebar-link.active');
    if (!nav || !link) return;
    const area = nav.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    if (item.top < area.top + 8) nav.scrollTop -= area.top + 32 - item.top;
    else if (item.bottom > area.bottom - 20)
      nav.scrollTop += item.bottom - area.bottom + 32;
  }, [currentPath]);
  const pageTitle = menu.find(([, href]) => isActive(href))?.[0] || data.title;
  return (
    <div
      className="app-shell"
      data-shell=""
      data-ajax-panel=""
      data-persistent-panel={persistent ? '' : undefined}
      data-release-login={data.page.releaseNoticeLoginId || undefined}
      data-session-expires-at={data.page.sessionExpiresAt || undefined}
    >
      <a className="panel-skip-link" href="#panel-main" data-no-pjax=""
        onClick={() => document.getElementById('panel-main')?.focus()}>
        Pular para o conteúdo
      </a>
      <PanelInteractions path={currentPath} />
      <aside className="sidebar" id="panel-sidebar" data-sidebar="" tabIndex={-1}>
        <a
          className="sidebar-brand sidebar-brand-custom"
          href="/dashboard"
          aria-label="Gestor IXTV - Dashboard"
        >
          <span
            className="sidebar-brand-image"
            style={{
              display: 'block',
              position: 'relative',
              width: 144,
              maxWidth: '100%',
              aspectRatio: '300 / 145',
              overflow: 'hidden',
            }}
          >
            <img
              src={publicAssetUrl('/assets/images/ixlogo.png')}
              alt="Gestor IXTV"
              width="243"
              height="243"
            />
          </span>
        </a>
        <nav className="sidebar-nav" aria-label="Menu principal">
          {menuGroups.map((group) => <div className="sidebar-group" key={group.label} role="group" aria-label={group.label}>
            <span className="sidebar-group-label" aria-hidden="true">{group.label}</span>
          {menu.filter(([, href]) => group.paths.includes(href)).map(([label, href, icon]) => {
            const content = (
              <>
                <span className="sidebar-ico">
                  <Icon name={icon} />
                </span>
                <span className="sidebar-label">{label}</span>
              </>
            );
            const props = {
              className: `sidebar-link${isActive(href) ? ' active' : ''}`,
              href,
              'aria-current': isActive(href) ? ('page' as const) : undefined,
            };
            return (
              <Link key={href} prefetch={false} {...props}>
                {content}
              </Link>
            );
          })}
          </div>)}
          {data.user?.isAdmin && (
            <div className="sidebar-group" role="group" aria-label="Sistema">
              <span className="sidebar-group-label" aria-hidden="true">Sistema</span>
              <Link
                prefetch={false}
                className={`sidebar-link${isActive('/admin/erros') ? ' active' : ''}`}
                href="/admin/erros"
                aria-current={isActive('/admin/erros') ? 'page' : undefined}
              >
                <span className="sidebar-ico">
                  <Icon name="shield" />
                </span>
                <span className="sidebar-label">Erros do sistema</span>
              </Link>
            </div>
          )}
        </nav>
        <div className="sidebar-foot">
          <form method="post" action="/logout" className="sidebar-logout-form">
            <CsrfInput token={data.page.csrfToken} />
            <button className="sidebar-logout" type="submit" title="Sair">
              <span className="sidebar-ico">
                <Icon name="logout" />
              </span>
              <span className="sidebar-label">Sair</span>
            </button>
          </form>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar2">
          <div className="topbar2-title">
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar2-actions">
            <a
              className="topbar-chip"
              href="/whatsapp"
              data-wa-chip=""
              data-wa-state-key={`gestor:wa-state:${data.user.id}`}
              title="Status do WhatsApp"
            >
              <span className="wa-dot" />
              <span className="wa-ico">
                <Icon name="phone" />
              </span>
            </a>
            <ThemeSelector />
            <div className="notif-wrap" data-notif-wrap="">
              <button
                className="topbar-icon notif-bell-btn"
                type="button"
                data-notif-toggle=""
                aria-label="Notificações"
                aria-expanded="false"
              >
                <svg
                  className="notif-bell-svg"
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span
                  className="topbar-badge"
                  data-notif-count=""
                  style={{ display: 'none' }}
                />
              </button>
              <div className="notif-panel" data-notif-panel="" hidden>
                <div className="notif-panel-head">
                  <div className="notif-head-title">
                    <strong>Notificações</strong>
                  </div>
                  <button
                    type="button"
                    className="notif-clear-all"
                    data-notif-clear=""
                  >
                    Limpar tudo
                  </button>
                </div>
                <ul className="notif-list" data-notif-list="">
                  <li className="notif-empty">
                    <span className="notif-empty-title">Tudo em dia</span>
                    <span className="notif-empty-sub">
                      Pagamentos, créditos e alertas de envios aparecem aqui.
                    </span>
                  </li>
                </ul>
                <div className="notif-panel-foot">
                  <a href="/minha-conta">Ajustar notificações</a>
                </div>
              </div>
            </div>
            <div className="account-menu-wrap" data-account-menu-wrap="">
              <button
                className="topbar-avatar"
                type="button"
                data-account-menu-toggle=""
                title="Menu da conta"
                aria-label="Abrir menu da conta"
                aria-expanded="false"
                aria-controls="account-menu"
              >
                {(data.user.name || 'U').slice(0, 1).toUpperCase()}
              </button>
              <nav
                className="account-menu"
                id="account-menu"
                aria-label="Conta"
                data-account-menu=""
                hidden
              >
                <a href="/minha-conta">
                  <Icon name="settings" />
                  <span>Configurações</span>
                </a>
                <a href="/integracao-pagamento">
                  <Icon name="card" />
                  <span>Integração de pagamento</span>
                </a>
              </nav>
            </div>
          </div>
        </header>
        <main className="app-content" id="panel-main" tabIndex={-1}>{children}</main>
      </div>
      <nav className="mobile-dock" aria-label="Atalhos principais">
        <a href="/dashboard" data-dock-link="">
          <Icon name="chart" />
          <span>Dashboard</span>
        </a>
        <Link
          href="/clientes"
          prefetch={false}
          data-dock-link=""
          className={isActive('/clientes') ? 'is-active' : undefined}
          aria-current={isActive('/clientes') ? 'page' : undefined}
        >
          <Icon name="users" />
          <span>Clientes</span>
        </Link>
        <a href="/automacao" data-dock-link="">
          <Icon name="bolt" />
          <span>Automação</span>
        </a>
        <button
          type="button"
          data-sidebar-mobile=""
          aria-controls="panel-sidebar"
          aria-expanded="false"
          aria-label="Abrir menu"
        >
          <Icon name="menu" />
          <span>Menu</span>
        </button>
      </nav>
      <button
        className="sidebar-backdrop"
        type="button"
        data-sidebar-backdrop=""
        aria-label="Fechar menu"
        tabIndex={-1}
      />
    </div>
  );
}
