// Pausa pedida pelo servidor quando há consultas demais, em milissegundos.
// Entre 1 e 5 minutos; zero quando a consulta pode continuar no ritmo normal.
export function pollingPause(response: Response) {
  if (response.status !== 429) return 0;
  const seconds = Number(response.headers.get('retry-after')) || 60;
  return Math.max(60, Math.min(300, seconds)) * 1000;
}

// Quase todo Pix é pago nos primeiros minutos; depois a tela consulta menos.
export function pixCheckDelay(elapsed: number) {
  if (elapsed < 5 * 60_000) return 5000;
  return elapsed < 15 * 60_000 ? 15_000 : 30_000;
}
