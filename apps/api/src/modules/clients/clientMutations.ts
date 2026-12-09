// Fluxo de negocio compartilhado pelos controllers Nest e pela entrada Express.
// As dependencias sao injetadas; importar este modulo nao abre banco ou servicos.
// Cada ação do formulário de clientes vive no seu próprio arquivo; aqui ficam
// as ações curtas e a escolha de qual ação executar.
import { createTrialWorkflow } from './createTrial.ts';
import type { MessageAttachmentFile } from '../whatsapp/messageAttachment.ts';
import {
  createClientMutationHelpers,
  type ClientActionContext,
  type ClientMutationDeps,
  type ClientMutationResult,
} from './clientMutationContext.ts';
import { createPaymentAction, createPlanRenewalAction } from './clientRenewalActions.ts';
import { createWhatsappMessageAction } from './clientWhatsappAction.ts';
import { createClientSaveAction } from './clientSaveAction.ts';

export function createClientMutationWorkflow(dependencies: ClientMutationDeps) {
  const deps: ClientMutationDeps = {
    ...dependencies,
    recordClientActivity:
      dependencies.recordClientActivity ?? (async (_event: any, _connection?: any) => {}),
    runClientOperation:
      dependencies.runClientOperation ??
      ((_userId, _body, run, _file?: MessageAttachmentFile) =>
        run(dependencies.enviarMensagemModelo)),
  };
  const { crypto, execute, queryOne, withTransaction, CreditosError, recordClientActivity, runClientOperation, appTodayIso } = deps;
  const createTrial = createTrialWorkflow({ crypto, queryOne, withTransaction, recordClientActivity, CreditosError, appTodayIso });
  const helpers = createClientMutationHelpers(deps);
  // Map (e não objeto) para que "constructor" ou "__proto__" vindos do
  // formulário nunca virem uma ação.
  const actions = new Map<string, (ctx: ClientActionContext) => Promise<ClientMutationResult>>([
    ['renovar_planos', createPlanRenewalAction(deps, helpers)],
    ['add_pagamento', createPaymentAction(deps, helpers)],
    ['send_whatsapp', createWhatsappMessageAction(deps, helpers)],
  ]);
  // Qualquer outra ação (create_cliente, update_cliente...) salva o cadastro.
  const salvarCliente = createClientSaveAction(deps, helpers);

  async function mutateClient(
    userId,
    body,
    sendMessage,
    file?: MessageAttachmentFile,
  ): Promise<ClientMutationResult> {
    const notices = [];
    const flash = (type, message) => notices.push({ type, message });
    const redirect = (path) => ({
      redirect: body.origem_teste === '1' && path === '/clientes'
        ? '/clientes-em-teste' : path,
      notices,
    });
    try {
      const action = String(body.action ?? '');
      const id = Number(body.id);
      if (action === 'create_teste') {
        await createTrial(userId, body);
        flash('success', 'Teste criado.');
        return redirect('/clientes-em-teste');
      }
      if (action === 'delete_cliente') {
        await execute(
          'DELETE FROM clientes WHERE id = :id AND user_id = :userId',
          { id, userId },
        );
        flash('success', 'Cliente apagado.');
        return redirect('/clientes');
      }
      if (action === 'arquivar_cliente') {
        await execute(
          'UPDATE clientes SET arquivado = 1 WHERE id = :id AND user_id = :userId',
          { id, userId },
        );
        flash('success', 'Cliente arquivado.');
        return redirect('/clientes');
      }
      if (action === 'desarquivar_cliente') {
        await execute(
          'UPDATE clientes SET arquivado = 0 WHERE id = :id AND user_id = :userId',
          { id, userId },
        );
        flash('success', 'Cliente desarquivado.');
        return redirect('/clientes?arquivados=1');
      }
      const ctx: ClientActionContext = { userId, body, action, id, sendMessage, file, notices, flash, redirect };
      return await (actions.get(action) ?? salvarCliente)(ctx);
    } catch (error) {
      if (error instanceof CreditosError) {
        flash('modal-error', error.message);
        return redirect('/clientes');
      }
      throw error;
    }
  }
  return (userId, body, file?: MessageAttachmentFile) =>
    runClientOperation(
      userId,
      body,
      (sendMessage) => mutateClient(userId, body, sendMessage, file),
      file,
    );
}
