// Imagem ou vídeo anexado a um envio agendado.
export const MAX_CAMPAIGN_IMAGE_BYTES = 10 * 1024 * 1024;
// Limite do WhatsApp, que não restringe a duração; o sendwpp usa o mesmo.
export const MAX_CAMPAIGN_VIDEO_BYTES = 64 * 1024 * 1024;
export const CAMPAIGN_MEDIA_ACCEPT =
  'image/jpeg,image/png,video/mp4,video/quicktime,.jpg,.jpeg,.png,.mp4,.m4v,.mov';

export interface CampaignMedia {
  arquivo: string;
  nome: string;
  tamanho: number;
}

const FILE = /^[a-f0-9-]{36}\.(jpg|png|mp4)$/;

export function campaignMediaType(arquivo: unknown): 'image' | 'video' | null {
  const extension = FILE.exec(String(arquivo ?? ''))?.[1];
  return extension ? (extension === 'mp4' ? 'video' : 'image') : null;
}

export function campaignMediaKind(mime: string, filename: string) {
  if (/^image\/(jpeg|png)$/i.test(mime)) return 'image';
  if (/^video\/(mp4|quicktime|x-m4v)$/i.test(mime)) return 'video';
  // Alguns navegadores não informam o tipo; a extensão decide.
  if (mime && mime !== 'application/octet-stream') return null;
  if (/\.(jpe?g|png)$/i.test(filename)) return 'image';
  return /\.(mp4|m4v|mov)$/i.test(filename) ? 'video' : null;
}

// Endereço público com código aleatório: é por ele que o WhatsApp busca o arquivo.
export function campaignMediaPath(userId: number, arquivo: string) {
  return `/envios/midia/${userId}/${arquivo}`;
}

export function isCampaignMediaPath(pathname: string) {
  return /^\/envios\/midia\/\d+\/[a-f0-9-]{36}\.(?:jpg|png|mp4)$/.test(pathname);
}
