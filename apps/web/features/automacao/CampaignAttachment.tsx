'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/ui/primitives.tsx';
import {
  CAMPAIGN_MEDIA_ACCEPT,
  MAX_CAMPAIGN_IMAGE_BYTES,
  MAX_CAMPAIGN_VIDEO_BYTES,
  campaignMediaKind,
  campaignMediaType,
  type CampaignMedia,
} from '../../../../shared/campaignMedia.ts';

const megabytes = (size: number) =>
  `${Math.max(0.1, size / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

// O arquivo sobe assim que é escolhido; o formulário envia só o nome dele.
export function CampaignAttachment({
  token,
  value,
  onChange,
  onBusy,
}: {
  token: string;
  value: CampaignMedia | null;
  onChange: (media: CampaignMedia | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<XMLHttpRequest | null>(null);
  // Cada escolha ou cancelamento invalida a anterior.
  const attempt = useRef(0);
  useEffect(
    () => () => {
      attempt.current++;
      request.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  function cancel() {
    attempt.current++;
    request.current?.abort();
    request.current = null;
    setProgress(null);
    onBusy(false);
  }
  function remove() {
    cancel();
    setError('');
    setPreview('');
    onChange(null);
  }

  function select(file: File) {
    cancel();
    setError('');
    const kind = campaignMediaKind(file.type, file.name);
    if (!kind)
      return setError('Escolha uma imagem JPG ou PNG, ou um vídeo MP4 ou MOV.');
    if (kind === 'image' && file.size > MAX_CAMPAIGN_IMAGE_BYTES)
      return setError(`A imagem deve ter até 10 MB. Esta tem ${megabytes(file.size)}.`);
    if (kind === 'video' && file.size > MAX_CAMPAIGN_VIDEO_BYTES)
      return setError(
        `O WhatsApp aceita vídeos de até 64 MB. Este tem ${megabytes(file.size)}.`,
      );
    const current = ++attempt.current;
    onBusy(true);
    setProgress(0);
    const url = URL.createObjectURL(file);
    const discard = () => URL.revokeObjectURL(url);
    const body = new FormData();
    body.set('arquivo', file);
    const upload = new XMLHttpRequest();
    request.current = upload;
    const fail = (message: string) => {
      if (current !== attempt.current) return;
      discard();
      cancel();
      setError(message);
    };
    upload.open('POST', '/api/automacao/midia');
    upload.setRequestHeader('x-csrf-token', token);
    upload.setRequestHeader('Accept', 'application/json');
    upload.upload.onprogress = (event) => {
      if (event.lengthComputable && current === attempt.current)
        setProgress(Math.round((event.loaded / event.total) * 100));
    };
    upload.onabort = discard;
    upload.onerror = () =>
      fail('A conexão foi interrompida. Selecione o arquivo novamente.');
    upload.onload = () => {
      let result: { ok?: boolean; midia?: CampaignMedia; error?: string } = {};
      try {
        result = JSON.parse(upload.responseText);
      } catch {
        /* A hospedagem pode responder em HTML. */
      }
      if (upload.status !== 201 || !result.ok || !result.midia)
        return fail(
          result.error ||
            (upload.status === 401 || upload.status === 403
              ? 'Sua sessão expirou. Recarregue a página para enviar o arquivo.'
              : 'Não foi possível enviar o arquivo. Tente novamente.'),
        );
      if (current !== attempt.current) return;
      cancel();
      setPreview(url);
      onChange({ ...result.midia, nome: file.name });
    };
    upload.send(body);
  }

  const type = campaignMediaType(value?.arquivo);
  const busy = progress !== null;
  return (
    <div className="field campaign-attachment">
      <span id="campaign-attachment-label">Imagem ou vídeo (opcional)</span>
      <input type="hidden" name="midia_arquivo" value={value?.arquivo || ''} />
      <input type="hidden" name="midia_nome" value={value?.nome || ''} />
      <input
        ref={input}
        type="file"
        hidden
        accept={CAMPAIGN_MEDIA_ACCEPT}
        aria-labelledby="campaign-attachment-label"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) select(file);
        }}
      />
      {busy ? (
        <div className="campaign-attachment-box" role="status">
          <div className="campaign-attachment-info">
            <strong>
              {progress === 100 ? 'Conferindo o arquivo…' : `Enviando… ${progress}%`}
            </strong>
            <progress
              max={100}
              value={progress}
              aria-label="Progresso do envio do arquivo"
            />
          </div>
          <button className="btn btn-muted" type="button" onClick={cancel}>
            Cancelar
          </button>
        </div>
      ) : value && type ? (
        <>
          {preview &&
            (type === 'video' ? (
              <video
                className="campaign-attachment-preview"
                src={preview}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <img
                className="campaign-attachment-preview"
                src={preview}
                alt="Imagem anexada"
              />
            ))}
          <div className="campaign-attachment-box">
            <Icon name={type} />
            <div className="campaign-attachment-info">
              <strong>{value.nome}</strong>
              <small className="muted">{megabytes(value.tamanho)}</small>
            </div>
            <button
              className="btn btn-muted"
              type="button"
              onClick={() => input.current?.click()}
            >
              Trocar
            </button>
            <button
              className="cli-ico-btn danger"
              type="button"
              aria-label="Remover anexo"
              title="Remover anexo"
              onClick={remove}
            >
              <Icon name="trash" />
            </button>
          </div>
        </>
      ) : (
        <button
          className="btn btn-muted campaign-attachment-pick"
          type="button"
          onClick={() => input.current?.click()}
        >
          <Icon name="image" /> Escolher arquivo
        </button>
      )}
      {error && (
        <p className="campaign-attachment-error" role="alert">
          {error}
        </p>
      )}
      <small className="muted">
        Imagem JPG ou PNG até 10 MB. Vídeo MP4 ou MOV até 64 MB. A mensagem
        vai como legenda.
      </small>
    </div>
  );
}
