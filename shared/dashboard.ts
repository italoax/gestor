export interface DashboardDueClient {
  id: number;
  nome: string;
  plano: string | null;
  valor: number;
}

export interface DashboardAttention {
  date: string;
  renewals: { count: number; amount: number };
  deliveries: { failed: number; uncertain: number };
  dueToday: { count: number; amount: number; clients?: DashboardDueClient[] };
  dueTomorrow: { count: number; amount: number; clients?: DashboardDueClient[] };
}
