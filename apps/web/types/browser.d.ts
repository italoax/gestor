export {};

declare global {
  interface Navigator {
    connection?: { saveData?: boolean; effectiveType?: string };
  }
  interface Window {
    __gestorAbort?: AbortController;
    __gestorShellAbort?: AbortController;
    csrfFetch?: typeof fetch;
    gestorClientFieldTools?: Record<string, (...args: any[]) => any>;
    gestorNavigate?: (href: string) => Promise<boolean>;
    gestorPolling?: any;
    __gestorWhatsappSnapshot?: { key: string; at: number; state: any };
    gestorRefresh?: () => void;
    gestorSetModalState?: (modal: HTMLElement, open: boolean) => void;
    getCsrfToken?: () => string;
    pushStatus?: () => Promise<any>;
    pushSubscribe?: () => Promise<any>;
    pushUnsubscribe?: () => Promise<any>;
    gestorShowNotice?: (text: string, error?: boolean) => void;
    gestorConfirmAction?: (
      message: string,
      source?: HTMLElement,
      trigger?: HTMLElement,
    ) => Promise<boolean>;
  }
}
