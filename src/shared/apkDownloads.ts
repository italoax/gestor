export const MAX_APK_BYTES = 100 * 1024 * 1024;
export const APK_MIME_TYPE = 'application/vnd.android.package-archive';

export interface ApkDownload {
  id: number;
  name: string;
  version: string;
  fileName: string;
  size: number;
  createdAt: string;
  downloadPath: string;
}

export function apkDownloadPath(token: string) {
  return '/a/' + token;
}

export function isApkDownloadPath(pathname: string) {
  return /^\/a\/(?:\d{6}|[a-z0-9]{8})\/?$/.test(pathname) ||
    /^\/downloads\/apk\/[a-f0-9]{48}\/?$/.test(pathname);
}
