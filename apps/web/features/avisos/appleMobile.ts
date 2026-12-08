// iPhone, iPod e iPad (o iPadOS se apresenta como Mac com tela de toque).
export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
