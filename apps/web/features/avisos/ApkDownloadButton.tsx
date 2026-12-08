'use client';
import { useRef, useState } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import type { ApkDownload } from '../../../../shared/apkDownloads.ts';
import { isAppleMobile } from './appleMobile.ts';

type Stage = 'idle' | 'loading' | 'ready' | 'error';

const labels: Record<Stage, string> = {
  idle: 'Baixar',
  loading: 'Preparando…',
  ready: 'Salvar em Arquivos',
  error: 'Tentar de novo',
};

// No iPhone um link de download só abre a prévia do arquivo (no app da tela
// inicial nem existe a opção de baixar). Lá o APK é carregado aqui e entregue
// à folha de compartilhar, que oferece "Salvar em Arquivos". Nos demais
// aparelhos o link baixa direto, como sempre.
export function ApkDownloadButton({ file }: { file: ApkDownload }) {
  const [stage, setStage] = useState<Stage>('idle');
  const [progress, setProgress] = useState(0);
  const prepared = useRef<File | null>(null);

  async function share(apk: File) {
    try {
      await navigator.share({ files: [apk] });
      prepared.current = null;
      setStage('idle');
    } catch (error) {
      // Cancelado: o arquivo continua pronto para um novo toque.
      // NotAllowedError: o download demorou e o iOS pede um toque novo.
      const name = (error as DOMException)?.name;
      setStage(name === 'AbortError' || name === 'NotAllowedError' ? 'ready' : 'error');
    }
  }

  async function download(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!isAppleMobile() || typeof navigator.share !== 'function') return;
    // Sem compartilhamento de arquivos (iOS antigo), fica o link normal: a
    // checagem com um arquivo vazio evita baixar o APK inteiro à toa.
    const probe = new File([], file.fileName, { type: 'application/octet-stream' });
    if (navigator.canShare && !navigator.canShare({ files: [probe] })) return;
    event.preventDefault();
    if (stage === 'loading') return;
    if (prepared.current) return share(prepared.current);
    setProgress(0);
    setStage('loading');
    try {
      const response = await fetch(file.downloadPath, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok || !response.body) throw new Error('download');
      // Lê em partes para mostrar o progresso: são dezenas de MB no celular.
      const total = Number(response.headers.get('content-length')) || file.size;
      const reader = response.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (total > 0) setProgress(Math.min(99, Math.floor((received / total) * 100)));
      }
      const apk = new File(chunks, file.fileName, { type: 'application/octet-stream' });
      prepared.current = apk;
      await share(apk);
    } catch {
      setStage('error');
    }
  }

  const shortLabel =
    stage === 'loading' ? (progress > 0 ? `${progress}%` : '…')
      : stage === 'ready' ? 'Salvar'
        : stage === 'error' ? 'Tentar' : '';

  return (
    <a
      className="apk-secondary-action apk-download-action"
      data-stage={stage}
      href={file.downloadPath}
      download
      data-no-ajax="1"
      title={`Baixar ${file.name}`}
      aria-label={stage === 'idle' ? `Baixar ${file.name}` : `${labels[stage]}: ${file.name}`}
      aria-busy={stage === 'loading'}
      onClick={(event) => void download(event)}
    >
      <Icon name={stage === 'ready' ? 'check' : 'download'} />
      <span className="apk-action-label" aria-hidden="true">
        {labels[stage]}
        {stage === 'loading' && progress > 0 && ` ${progress}%`}
      </span>
      {/* Celular: texto curto para não espremer o nome do arquivo. */}
      <span className="apk-action-short" aria-hidden="true">{shortLabel}</span>
      {/* Anúncio para leitor de tela, sem repetir cada porcentagem. */}
      <span className="apk-action-status" aria-live="polite">
        {stage === 'idle' ? '' : labels[stage]}
      </span>
    </a>
  );
}
