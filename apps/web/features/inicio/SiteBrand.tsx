import { publicAssetUrl } from '../../lib/publicAssets.ts';

// Logo do site público: SVG com fundo transparente (menos de 1 KB), nítido em
// qualquer tela e sem recortes ou mesclagem para esconder um fundo preto.
export function SiteBrand() {
  return (
    <a className="brand" href="/" aria-label="IXTV Streaming, início">
      <span className="brand-image">
        <img
          src={publicAssetUrl('/assets/images/ixlogo.svg')}
          alt="IXTV Streaming"
          width="828"
          height="350"
          fetchPriority="high"
        />
      </span>
    </a>
  );
}
