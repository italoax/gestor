import { protectIptvPassword } from '../../core/security/storedSecrets.ts';
import { normalizeDateInput } from '../../../../../shared/format.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';

export function createTrialWorkflow({ crypto, queryOne, withTransaction, recordClientActivity, CreditosError }) {
  return async (userId: number, body: Record<string, unknown>) => {
    const text = (field: string, max = 190) => {
      const value = String(body[field] ?? '').trim();
      if (value.length > max) throw new CreditosError('Confira o tamanho dos campos do teste.');
      return value;
    };
    const nome = text('nome');
    const phone = text('telefone', 30);
    let digits = phone.replace(/\D/g, '');
    if (!phone.startsWith('+') && (digits.length === 10 || digits.length === 11)) digits = '55' + digits;
    if (!nome) throw new CreditosError('Informe o nome de quem vai testar.');
    if (!/^[+\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15)
      throw new CreditosError('Informe um WhatsApp válido, com DDD.');
    const vencimento = normalizeDateInput(body.vencimento);
    const hora = text('hora_vencimento', 5);
    const end = new Date(`${vencimento}T${hora}:00-03:00`);
    if (!vencimento || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora) || !Number.isFinite(end.getTime()) || end.getTime() <= Date.now())
      throw new CreditosError('Escolha uma data e um horário futuros para o fim do teste.');
    const servidor = text('servidor');
    const server = await queryOne('SELECT nome FROM servidores WHERE user_id = :userId AND nome = :servidor LIMIT 1', { userId, servidor });
    if (!server) throw new CreditosError('Selecione um servidor cadastrado na sua conta.');
    const aplicativo = text('aplicativo');
    const dispositivo = text('dispositivo');
    const observacoes = text('observacoes', 2000);
    const user = text('user');
    const rawPassword = String(body.senha ?? '');
    if (rawPassword.length > 190) throw new CreditosError('A senha do acesso deve ter até 190 caracteres.');
    const senha = protectIptvPassword(rawPassword || null, userId);
    const telefone = '+' + digits;
    const pagamentoToken = crypto.randomBytes(16).toString('hex');
    return withTransaction(async (connection) => {
      // Teste tem seu próprio contrato: campos de cobrança enviados pelo
      // navegador são ignorados, e nenhum plano pago é necessário.
      const [created] = await connection.execute(
        `INSERT INTO clientes (user_id, nome, telefone, user, senha, servidor, plano,
          valor, telas, status, vencimento, hora_vencimento, creditos_gastos,
          pago_em, valor_pago, custo_pagamento, forma_pagamento,
          aplicativo, dispositivo, observacoes, data_inicio, enviar_boas_vindas, pagamento_token)
         VALUES (:userId, :nome, :telefone, :user, :senha, :servidor, 'Teste',
          0, 1, 'Teste', :vencimento, :hora, 0, NULL, NULL, NULL, NULL,
          :aplicativo, :dispositivo, :observacoes, :inicio, 0, :pagamentoToken)`,
        { userId, nome, telefone, user, senha, servidor: server.nome, vencimento, hora,
          aplicativo: aplicativo || null, dispositivo: dispositivo || null,
          observacoes: observacoes || null, inicio: appTodayIso(), pagamentoToken },
      );
      await recordClientActivity({
        userId, clientId: Number(created.insertId), type: 'cadastro', title: 'Teste criado',
        detail: `Teste até ${vencimento.split('-').reverse().join('/')} às ${hora} (horário de Brasília).`,
      }, connection);
      return Number(created.insertId);
    });
  };
}
