// Endereço inexistente aberto no navegador (GET/HEAD) volta para a página
// inicial. Os demais métodos recebem o 404 abaixo.
export const NOT_FOUND_REDIRECT = '/';
export function redirectsNotFound(method: string | undefined) {
  return method === 'GET' || method === 'HEAD' || !method;
}

// Resposta pública sem consultar sessão ou banco, compartilhada pelos dois transportes.
export const notFoundDocument = `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Página não encontrada | Gestor IXTV</title>
<link rel="stylesheet" href="/assets/css/style.min.css"></head><body>
<main class="container"><h1>Página não encontrada</h1>
<p>Confira o endereço ou volte para uma página do site.</p>
<a class="btn btn-primary" href="/dashboard">Abrir painel</a>
<a class="btn btn-muted" href="/">Ir para o início</a></main></body></html>`;
