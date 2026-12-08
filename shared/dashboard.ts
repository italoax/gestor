export interface DashboardDueClient {
  id: number;
  nome: string;
  plano: string | null;
  valor: number;
  /** Qual conta vence, quando o cliente tem duas (ex.: "UNITV · conta 2"). */
  conta?: string | null;
}

export interface DashboardAttention {
  date: string;
  renewals: { count: number; amount: number };
  deliveries: { failed: number; uncertain: number };
  dueToday: { count: number; amount: number; clients?: DashboardDueClient[] };
  dueTomorrow: { count: number; amount: number; clients?: DashboardDueClient[] };
}
