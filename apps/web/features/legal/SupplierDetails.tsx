import { supplierIdentity } from '../../../../src/shared/consumerSupport.ts';

export function SupplierDetails() {
  const supplier = supplierIdentity();
  return (
    <address
      className="supplier-details"
      aria-label="Identificação e contato do fornecedor"
    >
      <strong>{supplier.name || 'IX Streaming'}</strong>
      {supplier.cnpj && <span>CNPJ: {supplier.cnpj}</span>}
      {supplier.address && <span>{supplier.address}</span>}
      <a href={`mailto:${supplier.email}`}>{supplier.email}</a>
    </address>
  );
}
