import { Inject, Injectable } from '@nestjs/common';
import {
  boolField,
  toNullableString,
  toNumber,
} from '../../../../../shared/format.ts';
import { PlansServersStore } from './plans-servers.store.ts';
@Injectable()
export class ServersService {
  constructor(
    @Inject(PlansServersStore) private readonly store: PlansServersStore,
  ) {}
  async list(userId: number) {
    const servidores = await this.store.dependencies.queryRows(
      `SELECT s.id, s.nome,
              COALESCE(contagem.clientesTotal, 0) AS clientesTotal,
              COALESCE(contagem.clientesAtivos, 0) AS clientesAtivos,
              COALESCE(contagem.clientesInativos, 0) AS clientesInativos,
              s.testes_total AS testesTotal, s.testes_ativos AS testesAtivos,
              s.testes_inativos AS testesInativos, s.creditos, s.valor_cred AS valorCred, s.sessao,
              s.identificador, s.cobranca_por_telas AS cobrancaPorTelas,
              s.observacao_servidor AS observacaoServidor,
              s.dispositivo_whatsapp AS dispositivoWhatsapp, s.url_app_android AS urlAppAndroid, s.url_app_ios AS urlAppIos,
              s.info_servidor AS infoServidor, s.dns_1 AS dns1, s.dns_2 AS dns2, s.dns_3 AS dns3, s.dns_4 AS dns4,
              s.url_api_xc AS urlApiXc, s.url_api_smarters AS urlApiSmarters, s.epg, s.pix, s.pix_nome AS pixNome,
              s.pix_tipo AS pixTipo, s.url_renovacao AS urlRenovacao
         FROM servidores s
         LEFT JOIN (
           -- Clientes não arquivados com o servidor em qualquer uma das duas
           -- contas; quem tem as duas contas no mesmo servidor conta uma vez só.
           SELECT servidor,
                  COUNT(DISTINCT id) AS clientesTotal,
                  COUNT(DISTINCT CASE WHEN status = 'Ativo' THEN id END) AS clientesAtivos,
                  COUNT(DISTINCT CASE WHEN status = 'Inativo' THEN id END) AS clientesInativos
             FROM (
               SELECT id, status, TRIM(servidor) AS servidor
                 FROM clientes WHERE user_id = :userId AND arquivado = 0
               UNION ALL
               SELECT id, status, TRIM(JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.servidor'))) COLLATE utf8mb4_unicode_ci
                 FROM clientes WHERE user_id = :userId AND arquivado = 0 AND plano_adicional IS NOT NULL
             ) usados
            WHERE servidor IS NOT NULL AND servidor <> ''
            GROUP BY servidor
         ) contagem ON contagem.servidor = TRIM(s.nome)
        WHERE s.user_id = :userId
        ORDER BY s.id DESC`,
      { userId },
    );
    return { title: 'Servidores', servidores };
  }
  async save(userId: number, body: Record<string, unknown>) {
    const id = Number(body.id);
    const action = String(body.action ?? '');
    if (action === 'delete_servidor') {
      await this.store.dependencies.execute(
        'DELETE FROM servidores WHERE id = :id AND user_id = :userId',
        { id, userId },
      );
      return { type: 'success', message: 'Servidor apagado.' };
    } else {
      const data = {
        userId,
        id,
        nome: String(body.nome ?? '').trim(),
        clientesTotal: toNumber(body.clientes_total),
        clientesAtivos: toNumber(body.clientes_ativos),
        clientesInativos: toNumber(body.clientes_inativos),
        testesTotal: toNumber(body.testes_total),
        testesAtivos: toNumber(body.testes_ativos),
        testesInativos: toNumber(body.testes_inativos),
        creditos: Math.trunc(toNumber(body.creditos)), // créditos são sempre inteiros
        valorCred: toNumber(body.valor_cred),
        sessao: String(body.sessao ?? 'Não definido'),
        identificador: toNullableString(body.identificador),
        cobrancaPorTelas: boolField(body.cobranca_por_telas),
        observacaoServidor: toNullableString(body.observacao_servidor),
        dispositivoWhatsapp: toNullableString(body.dispositivo_whatsapp),
        urlAppAndroid: toNullableString(body.url_app_android),
        urlAppIos: toNullableString(body.url_app_ios),
        infoServidor: toNullableString(body.info_servidor),
        dns1: toNullableString(body.dns_1),
        dns2: toNullableString(body.dns_2),
        dns3: toNullableString(body.dns_3),
        dns4: toNullableString(body.dns_4),
        urlApiXc: toNullableString(body.url_api_xc),
        urlApiSmarters: toNullableString(body.url_api_smarters),
        epg: toNullableString(body.epg),
        pix: toNullableString(body.pix),
        pixNome: toNullableString(body.pix_nome),
        pixTipo: toNullableString(body.pix_tipo),
        urlRenovacao: toNullableString(body.url_renovacao),
      };
      const novosSet = `identificador = :identificador, cobranca_por_telas = :cobrancaPorTelas, observacao_servidor = :observacaoServidor, dispositivo_whatsapp = :dispositivoWhatsapp, url_app_android = :urlAppAndroid, url_app_ios = :urlAppIos, info_servidor = :infoServidor, dns_1 = :dns1, dns_2 = :dns2, dns_3 = :dns3, dns_4 = :dns4, url_api_xc = :urlApiXc, url_api_smarters = :urlApiSmarters, epg = :epg, pix = :pix, pix_nome = :pixNome, pix_tipo = :pixTipo, url_renovacao = :urlRenovacao`;
      if (action === 'update_servidor') {
        const atual = await this.store.dependencies.queryOne(
          'SELECT nome FROM servidores WHERE id = :id AND user_id = :userId LIMIT 1',
          { id, userId },
        );
        await this.store.dependencies.execute(
          `UPDATE servidores SET nome = :nome, clientes_total = :clientesTotal, clientes_ativos = :clientesAtivos, clientes_inativos = :clientesInativos, testes_total = :testesTotal, testes_ativos = :testesAtivos, testes_inativos = :testesInativos, creditos = :creditos, valor_cred = :valorCred, sessao = :sessao, ${novosSet} WHERE id = :id AND user_id = :userId`,
          data,
        );
        if (atual?.nome)
          await this.store.rename(
            userId,
            'servidor',
            String(atual.nome),
            data.nome,
          );
        return { type: 'success', message: 'Servidor atualizado.' };
      } else {
        await this.store.dependencies.execute(
          `INSERT INTO servidores (user_id, nome, clientes_total, clientes_ativos, clientes_inativos, testes_total, testes_ativos, testes_inativos, creditos, valor_cred, sessao, identificador, cobranca_por_telas, observacao_servidor, dispositivo_whatsapp, url_app_android, url_app_ios, info_servidor, dns_1, dns_2, dns_3, dns_4, url_api_xc, url_api_smarters, epg, pix, pix_nome, pix_tipo, url_renovacao) VALUES (:userId, :nome, :clientesTotal, :clientesAtivos, :clientesInativos, :testesTotal, :testesAtivos, :testesInativos, :creditos, :valorCred, :sessao, :identificador, :cobrancaPorTelas, :observacaoServidor, :dispositivoWhatsapp, :urlAppAndroid, :urlAppIos, :infoServidor, :dns1, :dns2, :dns3, :dns4, :urlApiXc, :urlApiSmarters, :epg, :pix, :pixNome, :pixTipo, :urlRenovacao)`,
          data,
        );
        return { type: 'success', message: 'Servidor criado.' };
      }
    }
  }
}
