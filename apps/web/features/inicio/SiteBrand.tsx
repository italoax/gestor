import { publicAssetUrl } from '../../lib/publicAssets.ts';

// Logo do site público. O arquivo tem fundo preto; o filtro SVG remove o
// preto na renderização, preservando a arte original.
export function SiteBrand() {
  return (
    <>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: 'absolute', pointerEvents: 'none' }}
      >
        <defs>
          <filter id="logo-remove-black" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  1 1 1 0 0"
            />
          </filter>
        </defs>
      </svg>
      <a className="brand" href="/" aria-label="ixstreaming, início">
        <span className="brand-image">
          <img
            src={publicAssetUrl('/assets/images/ixlogo.png')}
            alt="ixstreaming"
            width="1280"
            height="1280"
            fetchPriority="high"
          />
        </span>
      </a>
    </>
  );
}
