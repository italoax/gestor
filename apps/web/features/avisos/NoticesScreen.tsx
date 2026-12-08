'use client';
import { Icon } from '../../components/ui/primitives.tsx';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { useEffect, useRef, useState } from 'react';
import type { ApkDownload } from '../../../../shared/apkDownloads.ts';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { ApkUploadDialog } from './ApkUploadDialog.tsx';
import { ApkDownloadCard } from './ApkDownloadCard.tsx';

const panels = [
  { name: 'Painel Genial', url: 'https://dashgen.net/' },
  { name: 'Painel UniTV', url: 'https://panel-web.revenda.watch/' },
  { name: 'UniTV Web', url: 'https://www.unitvprime.vip/' },
  { name: 'Manager Apps', url: 'https://reseller.multi-player.app/' },
];

// Códigos para digitar no app Downloader (Android TV / TV Box). Só informativo.
const downloaderCodes = [
  { name: 'UNITV', code: '1269805' },
];

function DownloaderCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button
      type="button"
      className={`painel-link-code${copied ? ' is-copied' : ''}`}
      onClick={() => void copy()}
      title="Copiar código"
      aria-label={copied ? `Código ${code} copiado` : `Copiar código ${code}`}
    >
      <span aria-live="polite">{copied ? 'Copiado!' : code}</span>
      <Icon name={copied ? 'check' : 'copy'} />
    </button>
  );
}

const emptyFiles: ApkDownload[] = [];

function ApkDownloads({ initialFiles = emptyFiles, csrfToken }: {
  initialFiles?: ApkDownload[];
  csrfToken: string;
}) {
  const [files, setFiles] = useState(initialFiles);
  const [origin, setOrigin] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<ApkDownload | null>(null);
  const [replacing, setReplacing] = useState<ApkDownload | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => setFiles(initialFiles), [initialFiles]);
  useEffect(() => {
    setOrigin(window.location.origin);
    return () => {
      clearTimeout(copiedTimer.current);
    };
  }, []);

  async function copy(file: ApkDownload) {
    const link = new URL(file.downloadPath, window.location.origin).href;
    setError('');
    setNotice('');
    const copied = () => {
      clearTimeout(copiedTimer.current);
      setCopiedId(file.id);
      copiedTimer.current = setTimeout(() => setCopiedId(null), 2500);
    };
    try {
      await navigator.clipboard.writeText(link);
      copied();
    } catch {
      const input = document.getElementById(`apk-link-${file.id}`) as HTMLInputElement;
      input?.focus();
      input?.select();
      let success = false;
      try { success = document.execCommand('copy'); } catch {}
      if (success) copied();
      else setNotice('O link está selecionado. Copie e envie ao cliente.');
    }
  }

  async function remove() {
    if (!removing || deleting) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/avisos/apks/${removing.id}/excluir`, {
        method: 'POST', headers: { 'x-csrf-token': csrfToken, Accept: 'application/json' },
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.error || 'Não foi possível remover o APK.');
      setFiles((previous) => previous.filter((file) => file.id !== removing.id));
      setRemoving(null);
      setNotice('APK removido. O link antigo não permite mais baixar o arquivo.');
    } catch (error) { setError((error as Error).message); }
    finally { setDeleting(false); }
  }

  return (
    <>
      {!open && !removing && !replacing && error && <p className="apk-feedback apk-feedback-error" role="alert">{error}</p>}
      {!open && !removing && !replacing && notice && <p className="apk-feedback" role="status">{notice}</p>}
      <section className="avisos-paineis apk-library" aria-labelledby="hosted-apks-heading">
        <div className="ui-catalog-heading apk-library-heading">
          <div>
            <h2 id="hosted-apks-heading">APKs hospedados <span>{files.length}</span></h2>
            <p className="muted">Copie o link e envie ao cliente para baixar.</p>
          </div>
          <button className="btn btn-primary" type="button" aria-haspopup="dialog"
            onClick={() => { setError(''); setNotice(''); setOpen(true); }}>
            <Icon name="plus" /> Hospedar APK
          </button>
        </div>
        {files.length === 0 && <p className="muted apk-library-empty">Nenhum APK hospedado ainda.</p>}
        {files.length > 0 && <ul className="apk-files">
          {files.map((file) => <ApkDownloadCard key={file.id}
            file={file} origin={origin} copied={copiedId === file.id}
            onCopy={() => void copy(file)}
            onReplace={() => { setError(''); setNotice(''); setReplacing(file); }}
            onRemove={() => { setError(''); setRemoving(file); }} />)}
        </ul>}
      </section>
      {open && <ApkUploadDialog csrfToken={csrfToken}
        onClose={() => setOpen(false)}
        onUploaded={(file) => {
          setFiles((previous) => [file, ...previous]);
          setNotice('APK hospedado. Copie o link abaixo para enviar ao cliente.');
          setOpen(false);
        }} />}
      {replacing && <ApkUploadDialog csrfToken={csrfToken} replacing={replacing}
        onClose={() => setReplacing(null)}
        onUploaded={(file) => {
          setFiles((previous) => previous.map((item) => item.id === file.id ? file : item));
          setNotice(`${file.name} atualizado. O link continua o mesmo.`);
          setReplacing(null);
        }} />}
      {removing && <NativeDialog title="Remover APK" width={460} onClose={() => { if (!deleting) setRemoving(null); }}
        footer={<>
          <button className="btn btn-muted" type="button" disabled={deleting} onClick={() => setRemoving(null)}>Cancelar</button>
          <button className="btn btn-primary" type="button" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Removendo…' : 'Remover APK'}</button>
        </>}>
        <div className="modal-body">
          <p>Remover <strong>{removing.name}</strong>? O link compartilhado deixará de funcionar.</p>
          {error && <p className="apk-feedback apk-feedback-error" role="alert">{error}</p>}
        </div>
      </NativeDialog>}
    </>
  );
}

export function NoticesScreen({ data }: { data?: any }) {
  return (
    <NativePanel data={data} path="/avisos">
      <div className="container page-avisos" data-react-page="avisos">
        <ApkDownloads initialFiles={data.apkFiles} csrfToken={data.page.csrfToken} />
        <section className="avisos-paineis" aria-labelledby="downloader-heading">
          <div className="ui-catalog-heading">
            <h2 id="downloader-heading">
              Códigos do Downloader <span>{downloaderCodes.length}</span>
            </h2>
            <p className="muted">Digite o código no app Downloader do aparelho Android.</p>
          </div>
          <ul className="painel-links">
            {downloaderCodes.map((item) => (
              <li key={item.code}>
                <div className="painel-link">
                  <span className="aviso-icon">
                    <Icon name="download" />
                  </span>
                  <span className="painel-link-info">
                    <strong>{item.name}</strong>
                    <span>Android TV, TV Box e Fire Stick</span>
                  </span>
                  <DownloaderCode code={item.code} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="avisos-paineis" aria-labelledby="paineis-heading">
          <div className="ui-catalog-heading">
            <h2 id="paineis-heading">
              Painéis e aplicativos <span>{panels.length}</span>
            </h2>
            <p className="muted">Acesse os painéis pelos atalhos abaixo.</p>
          </div>
          <ul className="painel-links">
            {panels.map((panel) => (
              <li key={panel.url}>
                <div className="painel-link">
                  <span className="aviso-icon">
                    <Icon name="monitor" />
                  </span>
                  <span className="painel-link-info">
                    <strong>{panel.name}</strong>
                    <span>{new URL(panel.url).hostname}</span>
                  </span>
                  <a
                    className="painel-link-action"
                    href={panel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir ${panel.name} em nova aba`}
                  >
                    <span>Abrir</span>
                    <Icon name="external" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </NativePanel>
  );
}
