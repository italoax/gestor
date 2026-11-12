'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../../src/frontend/components/ui.tsx';
import type { ApkDownload } from '../../../../src/shared/apkDownloads.ts';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { ApkUploadDialog } from './ApkUploadDialog.tsx';
import { ApkDownloadCard } from './ApkDownloadCard.tsx';

const emptyFiles: ApkDownload[] = [];

export function ApkDownloads({ initialFiles = emptyFiles, csrfToken }: {
  initialFiles?: ApkDownload[];
  csrfToken: string;
}) {
  const [files, setFiles] = useState(initialFiles);
  const [origin, setOrigin] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<ApkDownload | null>(null);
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
      <div>
        <button className="btn btn-primary" type="button" aria-haspopup="dialog"
          onClick={() => { setError(''); setNotice(''); setOpen(true); }}>
          <Icon name="plus" /> Hospedar APK
        </button>
      </div>
      {!open && !removing && error && <p className="apk-feedback apk-feedback-error" role="alert">{error}</p>}
      {!open && !removing && notice && <p className="apk-feedback" role="status">{notice}</p>}
      {files.length > 0 && <section className="avisos-paineis apk-library" aria-labelledby="hosted-apks-heading">
        <div className="ui-catalog-heading">
          <h2 id="hosted-apks-heading">APKs hospedados <span>{files.length}</span></h2>
          <p className="muted">Copie o link e envie ao cliente para baixar.</p>
        </div>
        <ul className="apk-files">
          {files.map((file) => <ApkDownloadCard key={file.id}
            file={file} origin={origin} copied={copiedId === file.id}
            onCopy={() => void copy(file)}
            onRemove={() => { setError(''); setRemoving(file); }} />)}
        </ul>
      </section>}
      {open && <ApkUploadDialog csrfToken={csrfToken}
        onClose={() => setOpen(false)}
        onUploaded={(file) => {
          setFiles((previous) => [file, ...previous]);
          setNotice('APK hospedado. Copie o link abaixo para enviar ao cliente.');
          setOpen(false);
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
