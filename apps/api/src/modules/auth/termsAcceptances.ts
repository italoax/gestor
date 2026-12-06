import { legalDocuments } from '../../../../../shared/legalDocuments.ts';
import { utcTimestamp } from '../../../../../shared/displayDate.ts';

const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function createTermsAcceptanceRecorder({
  execute,
  queryOne,
  ensureSchema,
  now = () => new Date(),
}) {
  return async (body: Record<string, unknown>) => {
    if (
      body.accepted !== true ||
      typeof body.requestId !== 'string' ||
      !uuid.test(body.requestId)
    ) {
      return {
        status: 400,
        data: { ok: false, error: 'Confirme o aceite dos Termos de Uso.' },
      };
    }
    if (
      body.termsVersion !== legalDocuments.termsVersion ||
      body.privacyVersion !== legalDocuments.privacyVersion
    ) {
      return {
        status: 409,
        data: {
          ok: false,
          error:
            'Os documentos foram atualizados. Recarregue a página e leia a versão atual antes de aceitar.',
        },
      };
    }

    await ensureSchema();
    const id = body.requestId.toLowerCase();
    const acceptedAt = now().toISOString();
    await execute(
      `INSERT INTO site_terms_acceptances
        (id, accepted_at, terms_version, privacy_version, acceptance_text, source)
       VALUES (:id, :acceptedAt, :termsVersion, :privacyVersion, :acceptanceText, 'site')
       ON DUPLICATE KEY UPDATE id = site_terms_acceptances.id`,
      {
        id,
        acceptedAt: acceptedAt.slice(0, 23).replace('T', ' '),
        termsVersion: legalDocuments.termsVersion,
        privacyVersion: legalDocuments.privacyVersion,
        acceptanceText: legalDocuments.acceptanceText,
      },
    );
    // Repetir uma tentativa após timeout devolve o mesmo registro e sua data original.
    const saved = await queryOne(
      `SELECT id, accepted_at AS acceptedAt, terms_version AS termsVersion,
              privacy_version AS privacyVersion, acceptance_text AS acceptanceText
       FROM site_terms_acceptances WHERE id = :id`,
      { id },
    );
    if (
      !saved ||
      saved.termsVersion !== legalDocuments.termsVersion ||
      saved.privacyVersion !== legalDocuments.privacyVersion ||
      saved.acceptanceText !== legalDocuments.acceptanceText
    ) {
      throw new Error('Registro de aceite não confirmado.');
    }
    const savedAt = utcTimestamp(saved.acceptedAt);
    if (!savedAt) throw new Error('Data do registro de aceite inválida.');
    return {
      status: 200,
      data: { ok: true, acceptanceId: saved.id, acceptedAt: savedAt },
    };
  };
}
