export type TransactionStatus = 'PENDING' | 'SETTLEMENT' | 'EXPIRED';

export type AuthRole = 'treasurer' | 'admin';

export interface TransactionRecord {
  id: number;
  order_id: string;
  treasurer_name: string;
  amount: number;
  status: TransactionStatus;
  qr_url: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface SuggestionRecord {
  id: number;
  member_name: string;
  division: string;
  suggestion_text: string;
  is_approved: boolean;
  created_at: string;
}

export interface FundSummary {
  collectedTotal: number;
  expectedTotal: number;
  shortfall: number;
  surplus: number;
  progressPercent: number;
  updatedAt: string;
}

export interface AdminOverviewData {
  summary: FundSummary;
  transactions: TransactionRecord[];
  suggestions: SuggestionRecord[];
  expected_total: number;
}

export interface MidtransAction {
  name: string;
  method: string;
  url: string;
}

export interface MidtransChargeResponse {
  status_code: string;
  status_message: string;
  transaction_id?: string;
  order_id: string;
  merchant_id?: string;
  gross_amount: string;
  currency?: string;
  payment_type: string;
  transaction_time?: string;
  transaction_status: string;
  fraud_status?: string;
  expiry_time?: string;
  qr_string?: string;
  actions?: MidtransAction[];
}

export interface MidtransStatusResponse {
  status_code: string;
  status_message: string;
  order_id: string;
  gross_amount: string;
  payment_type?: string;
  transaction_time?: string;
  transaction_status: string;
  fraud_status?: string;
  settlement_time?: string;
}

export interface MidtransWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  payment_type?: string;
  fraud_status?: string;
  settlement_time?: string;
}
