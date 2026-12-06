export function automationsEnabled(config: {
  localMode?: boolean;
  runAutomations?: boolean;
}) {
  return config.localMode === false && config.runAutomations === true;
}
export function startEnabledAutomations(
  config,
  ...starters: Array<() => unknown>
) {
  if (!automationsEnabled(config)) return false;
  for (const start of starters) start();
  return true;
}
// O desenvolvimento usa o banco da produção e não envia nada: quem publica e
// cobra é a produção. As telas mostram o envio como ativo, igual lá.
export function automationsActiveInProduction(config: {
  localMode?: boolean;
  runAutomations?: boolean;
  nodeEnv?: string;
}) {
  return automationsEnabled(config) || config.nodeEnv === 'development';
}
