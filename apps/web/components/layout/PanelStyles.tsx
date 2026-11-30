import { publicAssetUrl } from '../../lib/publicAssets.ts';

export function PanelStyles({
  scope = 'panel',
}: {
  scope?: 'panel' | 'login';
} = {}) {
  const sheets = scope === 'login'
    ? ['style']
    : ['style', 'panel-base', 'modals', 'panel-ui', 'visual-effects'];
  const styles = sheets.map((name) => (
    <link
      key={name}
      rel="stylesheet"
      href={publicAssetUrl(`/assets/css/${name}.css`)}
      precedence="panel"
    />
  ));
  return (
    <>
      {styles}
      <link
        rel="stylesheet"
        href={publicAssetUrl('/assets/css/themes.css')}
        precedence="panel-theme"
      />
    </>
  );
}
