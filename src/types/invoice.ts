export type InvoiceType = 'purchase' | 'sales';

export interface InvoiceRecord {
  id: string;
  type: InvoiceType;
  date: string; // ISO YYYY-MM-DD
  invoiceNo: string;
  partyName: string;
  taxId: string; // 13 digits
  branch: string; // e.g., 'สำนักงานใหญ่' or '00001'
  amountBeforeVat: number;
  vat: number;
  total: number;
  note: string;
  createdAt: string; // ISO string normalized from Firestore Timestamp
  updatedAt: string; // ISO string normalized from Firestore Timestamp
  hasPendingWrites?: boolean;
  localImportKey?: string;
}

export interface InvoiceInput {
  type: InvoiceType;
  date: string;
  invoiceNo: string;
  partyName: string;
  taxId: string;
  branch: string;
  amountBeforeVat: number;
  vat: number;
  total: number;
  note: string;
  localImportKey?: string;
}

export interface BusinessProfile {
  companyName: string;
  taxId: string;
  branch: string;
  address: string;
}

export interface BackupFilePayload {
  version: number;
  app: string;
  exportedAt: string;
  businessProfile?: BusinessProfile;
  invoices: InvoiceInput[];
}

export type ErrorCategory =
  | 'auth'
  | 'network'
  | 'permission'
  | 'validation'
  | 'config'
  | 'unknown';

export interface AppErrorInfo {
  category: ErrorCategory;
  code: string;
  title: string;
  message: string;
  detail?: string;
}
