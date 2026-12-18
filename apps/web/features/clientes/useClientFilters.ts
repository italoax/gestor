import { useEffect, useState, useRef } from 'react';
import {
  emptyClientFilters,
  readClientFilters,
  writeClientFilters,
  type ClientFilters,
} from '../../../../shared/clients/filters.ts';

export function useClientFilters(
  query?: string,
  navigate?: (href: string) => void,
) {
  const [filters, setFilters] = useState(() => readClientFilters(query || ''));
  const requestedFilters = useRef<string | null>(null);
  useEffect(() => {
    const restore = () => {
      requestedFilters.current = null;
      setFilters(readClientFilters(window.location.search));
    };
    const loaded = readClientFilters(query ?? window.location.search);
    // Uma resposta anterior não pode apagar texto digitado enquanto a busca
    // mais recente ainda está em andamento.
    if (
      requestedFilters.current === null ||
      requestedFilters.current === writeClientFilters(loaded)
    ) {
      requestedFilters.current = null;
      setFilters(loaded);
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [query]);

  function apply(next: ClientFilters) {
    const clean = readClientFilters(writeClientFilters(next));
    setFilters(clean);
    const url = new URL(window.location.href);
    url.search = writeClientFilters(clean, url.search);
    url.searchParams.delete('pagina');
    url.searchParams.delete('cliente');
    if (navigate) {
      requestedFilters.current = writeClientFilters(clean);
      navigate(url.pathname + url.search + url.hash);
      return;
    }
    window.history.replaceState(
      window.history.state,
      '',
      url.pathname + url.search + url.hash,
    );
  }
  function change(key: keyof ClientFilters, value: string) {
    apply({ ...filters, [key]: value });
  }
  return {
    filters,
    change,
    active: Object.values(filters).some(Boolean),
    clear: () => apply({ ...emptyClientFilters }),
  };
}
