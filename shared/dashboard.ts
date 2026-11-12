export interface DashboardAttention {
  date: string;
  renewals: { count: number; amount: number };
  deliveries: { failed: number; uncertain: number };
  dueToday: { count: number; amount: number };
  dueTomorrow: { count: number; amount: number };
}
