export interface SupportCsvTicket {
  id: number;
  status: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  category?: string | null;
  affected_module?: string | null;
  created_at: string;
  first_response_at?: string | null;
  resolved_at?: string | null;
}
export function supportReportCsv(rows: SupportCsvTicket[]): string;
