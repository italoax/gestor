import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import { MAX_APK_BYTES, type ApkDownload } from '../../../../shared/apkDownloads.ts';
import { isAppleMobile } from './appleMobile.ts';
import { NativeDialog } from '../../components/ui/NativeDialog.tsx';
import { formatApkSize } from './apkFormat.ts';


export function ApkUploadDialog({ csrfToken, replacing, onClose, onUploaded }: {
  csrfToken: string;
  /** APK já hospedado: o arquivo é trocado e o link continua o mesmo. */
  replacing?: ApkDownload;
  onClose: () => void;
  onUploaded: (file: ApkDownload) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  // No iPhone não há arrastar e soltar: o texto pede um toque no lugar.
  const [touchOnly, setTouchOnly] = useState(false);
  useEffect(() => setTouchOnly(isAppleMobile()), []);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadFormId = useId();
  const currentUpload = useRef<XMLHttpRequest | null>(null);
  useEffect(() => () => {
    const request = currentUpload.current;
    if (!request) return;
    request.onload = null;
    request.onerror = null;
    request.onloadend = null;
    request.upload.onprogress = null;
    request.abort();
  }, []);

  function selectFile(file: File | null) {
    setError('');
    setSelectedFile(null);
    if (!file) return;
    if (!file.size || !/\.apk$/i.test(file.name)) {
      setError('Selecione um arquivo .apk válido.');
      return;
    }
    if (file.size > MAX_APK_BYTES) {
      setError('O APK deve ter até 100 MB.');
      return;
    }
    setSelectedFile(file);
  }

  function closeUpload() {
    if (!uploading) onClose();
  }

  function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = selectedFile;
    setError('');
    if (!(file instanceof File) || !file.size || !/\.apk$/i.test(file.name)) {
      setError('Selecione um arquivo .apk.');
      return;
    }
    if (file.size > MAX_APK_BYTES) {
      setError('O APK deve ter até 100 MB.');
      return;
    }
    body.set('apk_file', file);
    const request = new XMLHttpRequest();
    currentUpload.current = request;
    setUploading(true);
    setProgress(0);
    request.open('POST', replacing ? `/api/avisos/apks/${replacing.id}/substituir` : '/api/avisos/apks');
    request.setRequestHeader('x-csrf-token', csrfToken);
    request.setRequestHeader('Accept', 'application/json');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      let result: { ok?: boolean; file?: ApkDownload; error?: string };
      try { result = JSON.parse(request.responseText); } catch {}
      if (request.status >= 200 && request.status < 300 && result?.ok && result.file) {
        form.reset();
        setSelectedFile(null);
        onUploaded(result.file);
      } else setError(result?.error || (request.status === 403
        ? 'Sua sessão expirou. Recarregue a página para enviar o APK.'
        : request.status === 404 || request.status === 409
        ? result?.error || 'Este APK foi alterado ou removido. Atualize a página.'
        : 'Não foi possível hospedar o APK. Confira a conexão e tente novamente.'));
    };
    request.onerror = () => setError('A conexão foi interrompida. Confira a lista antes de tentar novamente.');
    request.onloadend = () => { currentUpload.current = null; setUploading(false); };
    request.send(body);
  }

  return (
    <NativeDialog width={640} className="apk-upload-dialog"
      title={<span className="apk-dialog-title"><span className="apk-dialog-icon"><Icon name={replacing ? 'renew' : 'package'} /></span>{replacing ? `Atualizar ${replacing.name}` : 'Hospedar APK'}</span>}
      onClose={closeUpload}
      footer={<>
        <button className="btn btn-muted" type="button" disabled={uploading} onClick={closeUpload}>Cancelar</button>
        <button className="btn btn-primary" type="submit" form={uploadFormId} disabled={uploading || !selectedFile}>
          {uploading ? <><span className="apk-upload-spinner" aria-hidden="true" />{progress === 100 ? 'Finalizando…' : 'Enviando…'}</> : replacing ? <><Icon name="renew" /> Atualizar APK</> : <><Icon name="plus" /> Hospedar APK</>}
        </button>
      </>}>
      <div className="modal-body apk-upload-body">
        <p className="apk-upload-intro muted">{replacing
          ? <>Envie a nova versão. <strong>O link continua o mesmo</strong>: quem já recebeu passa a baixar o arquivo novo.</>
          : 'Envie o aplicativo para gerar um link de download para seus clientes.'}</p>
        <form id={uploadFormId} className="apk-upload-form" onSubmit={upload} encType="multipart/form-data">
          <fieldset disabled={uploading}>
            <div className={`apk-dropzone${selectedFile ? ' has-file' : ''}${dragging ? ' is-dragging' : ''}`}
              onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (!uploading) selectFile(event.dataTransfer.files[0] || null);
              }}>
              <input ref={fileInput} type="file" name="apk_file" hidden
                accept=".apk,application/vnd.android.package-archive" aria-label="Selecionar arquivo APK"
                onChange={(event) => { selectFile(event.target.files?.[0] || null); event.target.value = ''; }} />
              <button className="apk-file-picker" type="button" onClick={() => {
                const input = fileInput.current;
                if (!input) return;
                // O iOS não conhece o tipo .apk e deixa o arquivo cinza no seletor
                // quando há filtro; a extensão é conferida em selectFile.
                if (isAppleMobile()) input.removeAttribute('accept');
                input.click();
              }}
                aria-describedby={`${uploadFormId}-file-help`}>
                <span className="apk-picker-icon"><Icon name={selectedFile ? 'file' : 'package'} /></span>
                <span className="apk-picker-copy">
                  <strong>{selectedFile ? selectedFile.name : touchOnly ? 'Toque para escolher o APK' : 'Arraste seu APK para cá'}</strong>
                  <small>{selectedFile ? `${formatApkSize(selectedFile.size)} · Pronto para enviar` : touchOnly ? 'Ele fica no app Arquivos do iPhone' : 'ou clique para escolher o arquivo'}</small>
                </span>
                <span className="apk-picker-action">{selectedFile ? 'Trocar arquivo' : 'Selecionar APK'}</span>
              </button>
              <div className="apk-picker-details" id={`${uploadFormId}-file-help`}>
                <span><span className="apk-format-badge">APK</span> Até 100 MB por arquivo</span>
                {selectedFile && <button className="apk-clear-file" type="button" onClick={() => selectFile(null)}>Remover arquivo</button>}
              </div>
            </div>
            <label className="field">
              <span>Nome do aplicativo <small className="muted">(opcional)</small></span>
              <input className="input" name="name" maxLength={120}
                defaultValue={replacing?.name}
                placeholder={selectedFile ? selectedFile.name.replace(/\.apk$/i, '').slice(0, 120) : 'Ex.: UniTV'} />
              <small className="muted">{replacing ? 'Se deixar em branco, mantemos o nome atual.' : 'Se deixar em branco, usaremos o nome do arquivo.'}</small>
            </label>
            <label className="field">
              <span>Versão <small className="muted">(opcional)</small></span>
              <input className="input" name="version" maxLength={60} placeholder={replacing?.version ? `Atual: ${replacing.version}` : 'Ex.: 4.22'} />
            </label>
          </fieldset>
        </form>
        {uploading && <div className="apk-upload-progress" role="status" aria-live="polite">
          <div className="apk-progress-label"><strong>{progress === 100 ? 'Preparando seu link…' : 'Enviando aplicativo…'}</strong><span>{progress}%</span></div>
          <progress max={100} value={progress} aria-label="Progresso do envio do APK" />
        </div>}
        {error && <p className="apk-feedback apk-feedback-error" role="alert">{error}</p>}
        <div className="apk-upload-tip"><Icon name="download" /><p>{replacing ? 'O arquivo antigo é apagado assim que o novo terminar de enviar.' : <>Após o envio, o link para copiar aparecerá em <strong>Avisos</strong>.</>}</p></div>
      </div>
    </NativeDialog>
  );
}
