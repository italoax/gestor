'use client';
import { useState } from 'react';
import { CsrfInput, Icon } from '../../components/ui/primitives.tsx';
import { useNativeSubmit } from '../../hooks/useNativeSubmit.ts';
import { NativePanel } from '../../components/layout/NativePanel.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { formatDateBr, formatMoney } from '../../../../shared/format.ts';

interface Coupon {
  id: number;
  codigo: string;
  tipo: 'percentual' | 'valor';
  valor: number;
  descricao: string;
  validade: string;
  limiteUsos: number | null;
  usoUnicoCliente: boolean;
  ativo: boolean;
  situacao: 'Ativo' | 'Pausado' | 'Expirado' | 'Esgotado';
  usos: number;
  descontoTotal: number;
  receita: number;
}

const badge = {
  Ativo: 'badge-green',
  Pausado: 'badge-gray',
  Expirado: 'badge-yellow',
  Esgotado: 'badge-yellow',
};

function CouponForm({
  coupon,
  token,
  focusCode,
  onCancel,
}: {
  coupon: Coupon | null;
  token?: string;
  focusCode: boolean;
  onCancel: () => void;
}) {
  const [tipo, setTipo] = useState(coupon?.tipo || 'percentual');
  return (
    <form className="rel-card-form" method="post" action="/cupons">
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="salvar" />
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <label>
        <span>Código</span>
        <input
          className="input cup-code"
          name="codigo"
          required
          maxLength={30}
          pattern="[A-Za-z0-9_\-]{3,30}"
          title="De 3 a 30 letras, números, hífen ou sublinhado"
          placeholder="VOLTA10"
          defaultValue={coupon?.codigo || ''}
          autoComplete="off"
          autoFocus={focusCode}
          onInput={(event) => {
            const input = event.currentTarget;
            input.value = input.value.toUpperCase().replace(/\s+/g, '');
          }}
        />
      </label>
      <label>
        <span>Tipo de desconto</span>
        <select className="input" name="tipo" value={tipo} onChange={(event) => setTipo(event.target.value as Coupon['tipo'])}>
          <option value="percentual">Porcentagem (%)</option>
          <option value="valor">Valor fixo (R$)</option>
        </select>
      </label>
      <label>
        <span>{tipo === 'percentual' ? 'Desconto (%)' : 'Desconto (R$)'}</span>
        <input
          className="input"
          name="valor"
          required
          inputMode="decimal"
          placeholder={tipo === 'percentual' ? '10' : '5,00'}
          defaultValue={coupon ? String(coupon.valor).replace('.', ',') : ''}
        />
      </label>
      <label>
        <span>Válido até (opcional)</span>
        <input className="input" name="validade" type="date" defaultValue={coupon?.validade || ''} />
      </label>
      <label>
        <span>Limite de usos (opcional)</span>
        <input
          className="input"
          name="limite_usos"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          placeholder="Sem limite"
          defaultValue={coupon?.limiteUsos ?? ''}
        />
      </label>
      <label className="cup-check">
        <input type="hidden" name="uso_unico_cliente" value="0" />
        <input type="checkbox" name="uso_unico_cliente" value="1" defaultChecked={coupon ? coupon.usoUnicoCliente : true} />
        <span>Cada cliente usa uma vez só</span>
      </label>
      <div className="cup-form-actions">
        <button type="button" className="btn btn-muted" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary">
          <Icon name="check" />
          <span>{coupon ? 'Salvar' : 'Criar cupom'}</span>
        </button>
      </div>
    </form>
  );
}

function ToggleForm({ coupon, token }: { coupon: Coupon; token?: string }) {
  return (
    <form method="post" action="/cupons">
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="alternar" />
      <input type="hidden" name="id" value={coupon.id} />
      <button type="submit" className="btn btn-muted" title={coupon.ativo ? 'Pausar: o código para de funcionar' : 'Reativar o código'}>
        <Icon name={coupon.ativo ? 'clock' : 'renew'} />
        <span>{coupon.ativo ? 'Pausar' : 'Reativar'}</span>
      </button>
    </form>
  );
}

function DeleteForm({ coupon, token }: { coupon: Coupon; token?: string }) {
  const submit = useNativeSubmit(
    coupon.usos
      ? `O cupom ${coupon.codigo} já foi usado, então será pausado em vez de apagado (o histórico continua nos relatórios). Continuar?`
      : `Apagar o cupom ${coupon.codigo}?`,
  );
  return (
    <form method="post" action="/cupons" onSubmit={submit}>
      <CsrfInput token={token} />
      <input type="hidden" name="action" value="apagar" />
      <input type="hidden" name="id" value={coupon.id} />
      <button type="submit" className="btn btn-muted" title="Apagar cupom">
        <Icon name="trash" />
        <span className="sr-only">Apagar {coupon.codigo}</span>
      </button>
    </form>
  );
}

export function CouponsScreen({ data }: { data?: any }) {
  const coupons: Coupon[] = data.cupons || [];
  const token = data.page?.csrfToken;
  const [editing, setEditing] = useState<Coupon | null | 'novo'>(coupons.length ? null : 'novo');
  // Sem cupons, o formulário já vem aberto ao entrar na página; o campo só
  // recebe o foco quando a pessoa clica em Novo cupom ou Editar.
  const [openedByClick, setOpenedByClick] = useState(false);
  const openForm = (target: Coupon | 'novo') => {
    setOpenedByClick(true);
    setEditing(target);
  };
  const totais = coupons.reduce(
    (soma, cupom) => ({ usos: soma.usos + cupom.usos, desconto: soma.desconto + cupom.descontoTotal, receita: soma.receita + cupom.receita }),
    { usos: 0, desconto: 0, receita: 0 },
  );
  return (
    <NativePanel data={data} path="/cupons">
      <link rel="stylesheet" href={publicAssetUrl('/assets/css/native-reports.css')} precedence="panel" />
      <div className="container page-cupons" data-react-page="cupons">
        <div className="cup-heading">
          <p className="muted">
            O cliente digita o código na página de pagamento (link de renovação ou área do cliente) e o PIX sai com desconto.
            Divulgue o código numa mensagem ou use na sequência de recuperação em Relatórios.
          </p>
          {editing === null && (
            <button type="button" className="btn btn-primary" onClick={() => openForm('novo')}>
              <Icon name="plus" />
              <span>Novo cupom</span>
            </button>
          )}
        </div>
        {editing !== null && (
          <CouponForm
            key={editing === 'novo' ? 'novo' : editing.id}
            coupon={editing === 'novo' ? null : editing}
            token={token}
            focusCode={openedByClick}
            onCancel={() => setEditing(null)}
          />
        )}
        {coupons.length > 0 && (
          <div className="rel-stats">
            <div className="rel-stat">
              <span>Usos</span>
              <strong>{totais.usos}</strong>
            </div>
            <div className="rel-stat">
              <span>Desconto dado</span>
              <strong>{formatMoney(totais.desconto)}</strong>
            </div>
            <div className="rel-stat is-green">
              <span>Recebido com cupom</span>
              <strong>{formatMoney(totais.receita)}</strong>
            </div>
          </div>
        )}
        {coupons.length === 0 ? (
          editing === null && (
            <div className="cup-empty">
              <p className="muted">Nenhum cupom ainda.</p>
            </div>
          )
        ) : (
          <div className="rel-table-wrap">
            <table className="rel-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Desconto</th>
                  <th>Situação</th>
                  <th>Validade</th>
                  <th className="num">Usos</th>
                  <th className="num">Recebido</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr key={coupon.id}>
                    <td className="cup-code">{coupon.codigo}</td>
                    <td>
                      {coupon.descricao}
                      {coupon.usoUnicoCliente && <span className="muted"> · 1 por cliente</span>}
                    </td>
                    <td>
                      <span className={`badge ${badge[coupon.situacao]}`}>{coupon.situacao}</span>
                    </td>
                    <td>{coupon.validade ? formatDateBr(coupon.validade) : 'Sem validade'}</td>
                    <td className="num">
                      {coupon.usos}
                      {coupon.limiteUsos !== null && <span className="muted"> / {coupon.limiteUsos}</span>}
                    </td>
                    <td className="num">{formatMoney(coupon.receita)}</td>
                    <td>
                      <div className="cup-actions">
                        <button type="button" className="btn btn-muted" onClick={() => openForm(coupon)} title="Editar cupom">
                          <Icon name="edit" />
                          <span className="sr-only">Editar {coupon.codigo}</span>
                        </button>
                        <ToggleForm coupon={coupon} token={token} />
                        <DeleteForm coupon={coupon} token={token} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </NativePanel>
  );
}
