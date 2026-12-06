import { Icon } from '../../components/ui/primitives.tsx';
import type { ApkDownload } from '../../../../shared/apkDownloads.ts';
import { formatApkSize } from './apkFormat.ts';

export function ApkDownloadCard({
  file,
  origin,
  copied,
  onCopy,
  onReplace,
  onRemove,
}: {
  file: ApkDownload;
  origin: string;
  copied: boolean;
  onCopy: () => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="apk-file-card">
      <div className="apk-file-heading">
        <span className="apk-app-icon">
          <Icon name="package" /><small>APK</small>
        </span>
        <div className="apk-file-info">
          <div className="apk-file-title">
            <strong>{file.name}</strong>
            {file.version && <span className="apk-version">v{file.version}</span>}
          </div>
          <small className="apk-file-meta">
            <span title={file.fileName}>{file.fileName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatApkSize(file.size)}</span>
          </small>
        </div>
      </div>
      <div className="apk-share-link">
        <label htmlFor={`apk-link-${file.id}`}>Link de download</label>
        <div className={`apk-share-control${copied ? ' is-copied' : ''}`}>
          <input
            id={`apk-link-${file.id}`}
            readOnly
            value={origin + file.downloadPath}
            onFocus={(event) => event.target.select()}
            aria-label={`Link de download de ${file.name}`}
          />
          <button
            className="btn btn-primary apk-copy-button"
            type="button"
            onClick={onCopy}
            aria-label={copied ? `Link de ${file.name} copiado` : `Copiar link de ${file.name}`}
          >
            <Icon name={copied ? 'check' : 'copy'} />
            <span aria-live="polite">{copied ? 'Copiado!' : 'Copiar link'}</span>
          </button>
        </div>
      </div>
      <div className="apk-file-actions" role="group" aria-label={`Ações de ${file.name}`}>
        <a
          className="apk-secondary-action"
          href={file.downloadPath}
          download
          data-no-ajax="1"
          title={`Baixar ${file.name}`}
          aria-label={`Baixar ${file.name}`}
        >
          <Icon name="download" /><span className="apk-action-label">Baixar</span>
        </a>
        <button
          className="apk-secondary-action"
          type="button"
          title={`Enviar nova versão de ${file.name} mantendo o link`}
          aria-label={`Atualizar ${file.name} mantendo o link`}
          onClick={onReplace}
        >
          <Icon name="renew" /><span className="apk-action-label">Atualizar</span>
        </button>
        <button
          className="apk-secondary-action apk-delete-action"
          type="button"
          title={`Excluir ${file.name}`}
          aria-label={`Excluir ${file.name}`}
          onClick={onRemove}
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}
