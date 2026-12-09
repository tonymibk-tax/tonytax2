import { InvoiceInput, InvoiceRecord } from '../types/invoice';
import { parseIsoDateParts } from './dateBE';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateVat7(amountBeforeVat: number): number {
  return round2(Math.max(0, amountBeforeVat) * 0.07);
}

export function splitInclusiveVat7(totalAmount: number): {
  amountBeforeVat: number;
  vat: number;
  total: number;
} {
  const cleanTotal = round2(Math.max(0, totalAmount));
  const amountBeforeVat = round2(cleanTotal / 1.07);
  const vat = round2(cleanTotal - amountBeforeVat);
  return { amountBeforeVat, vat, total: cleanTotal };
}

export function formatBaht(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export interface TaxIdValidationResult {
  validFormat: boolean;
  validChecksum: boolean;
  cleaned: string;
  message?: string;
}

/**
 * Validates Thai 13-digit Tax ID (เลขประจำตัวผู้เสียภาษี 13 หลัก)
 * Checks exact 13 digits and verifies official Thai MOD-11 checksum.
 */
export function validateThaiTaxId(rawTaxId: string): TaxIdValidationResult {
  const cleaned = rawTaxId.replace(/[\s-]/g, '').trim();
  if (!cleaned) {
    return {
      validFormat: false,
      validChecksum: false,
      cleaned: '',
      message: 'กรุณากรอกเลขประจำตัวผู้เสียภาษี 13 หลัก',
    };
  }
  if (!/^\d{13}$/.test(cleaned)) {
    return {
      validFormat: false,
      validChecksum: false,
      cleaned,
      message: 'เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลขครบ 13 หลัก',
    };
  }

  // Official Thai 13-digit ID checksum
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(cleaned[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  const validChecksum = checkDigit === Number(cleaned[12]);

  return {
    validFormat: true,
    validChecksum,
    cleaned,
    message: validChecksum
      ? undefined
      : 'รูปแบบครบ 13 หลักแล้ว แต่เลขตรวจสอบ (Check Digit) ไม่ตรงตามมาตรฐานกรมสรรพากร กรุณาตรวจสอบอีกครั้ง',
  };
}

export function formatTaxIdDisplay(taxId: string): string {
  const cleaned = (taxId || '').replace(/\D/g, '');
  if (cleaned.length !== 13) return taxId || '-';
  return `${cleaned.slice(0, 1)}-${cleaned.slice(1, 5)}-${cleaned.slice(5, 10)}-${cleaned.slice(10, 12)}-${cleaned.slice(12)}`;
}

export function normalizeBranch(branch: string): string {
  const trimmed = (branch || '').trim();
  if (!trimmed || trimmed === '0' || trimmed === '00000') {
    return 'สำนักงานใหญ่';
  }
  if (/^\d{1,5}$/.test(trimmed)) {
    return trimmed.padStart(5, '0');
  }
  return trimmed;
}

export interface MonthlyTaxSummary {
  purchaseCount: number;
  purchaseBeforeVat: number;
  purchaseVat: number;
  purchaseTotal: number;
  salesCount: number;
  salesBeforeVat: number;
  salesVat: number;
  salesTotal: number;
  /** Output VAT - Input VAT. > 0 means tax payable (ภาษีที่ต้องชำระ), < 0 means excess credit (ภาษีชำระเกิน) */
  netVat: number;
}

export function summarizeInvoices(invoices: InvoiceRecord[]): MonthlyTaxSummary {
  let purchaseCount = 0;
  let purchaseBeforeVat = 0;
  let purchaseVat = 0;
  let purchaseTotal = 0;

  let salesCount = 0;
  let salesBeforeVat = 0;
  let salesVat = 0;
  let salesTotal = 0;

  for (const inv of invoices) {
    if (inv.type === 'purchase') {
      purchaseCount += 1;
      purchaseBeforeVat += Number(inv.amountBeforeVat) || 0;
      purchaseVat += Number(inv.vat) || 0;
      purchaseTotal += Number(inv.total) || 0;
    } else {
      salesCount += 1;
      salesBeforeVat += Number(inv.amountBeforeVat) || 0;
      salesVat += Number(inv.vat) || 0;
      salesTotal += Number(inv.total) || 0;
    }
  }

  const cleanPurchaseVat = round2(purchaseVat);
  const cleanSalesVat = round2(salesVat);

  return {
    purchaseCount,
    purchaseBeforeVat: round2(purchaseBeforeVat),
    purchaseVat: cleanPurchaseVat,
    purchaseTotal: round2(purchaseTotal),
    salesCount,
    salesBeforeVat: round2(salesBeforeVat),
    salesVat: cleanSalesVat,
    salesTotal: round2(salesTotal),
    netVat: round2(cleanSalesVat - cleanPurchaseVat),
  };
}

export function filterInvoicesByPeriodAndSearch(
  invoices: InvoiceRecord[],
  options: {
    month: number | 'all';
    yearCE: number | 'all';
    type?: 'all' | 'purchase' | 'sales';
    search?: string;
  }
): InvoiceRecord[] {
  const query = (options.search || '').trim().toLowerCase();

  return invoices.filter((inv) => {
    if (options.type && options.type !== 'all' && inv.type !== options.type) {
      return false;
    }

    const parts = parseIsoDateParts(inv.date);
    if (options.yearCE !== 'all') {
      if (!parts || parts.year !== options.yearCE) return false;
    }
    if (options.month !== 'all') {
      if (!parts || parts.month !== options.month) return false;
    }

    if (query) {
      const haystack = [
        inv.invoiceNo,
        inv.partyName,
        inv.taxId,
        inv.branch,
        inv.note,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

/**
 * Generates a normalized deduplication fingerprint for an invoice so importing
 * local IndexedDB records or restoring JSON backups multiple times never creates duplicates.
 */
export function buildDuplicateKey(inv: Pick<InvoiceInput, 'type' | 'date' | 'invoiceNo' | 'taxId' | 'total'>): string {
  const type = inv.type;
  const date = (inv.date || '').trim();
  const invoiceNo = (inv.invoiceNo || '').trim().toUpperCase().replace(/\s+/g, '');
  const taxId = (inv.taxId || '').replace(/\D/g, '');
  const total = round2(Number(inv.total) || 0).toFixed(2);
  return `${type}|${date}|${invoiceNo}|${taxId}|${total}`;
}

/**
 * Deterministic Firestore document ID (alphanumeric + underscore, safe for Firestore IDs)
 * derived from the invoice's deduplication key using dual 32-bit FNV-1a hashes.
 */
export function deterministicImportDocId(
  inv: Pick<InvoiceInput, 'type' | 'date' | 'invoiceNo' | 'taxId' | 'total'>,
  prefix = 'imp'
): string {
  const key = buildDuplicateKey(inv);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    const code = key.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + (i << 1);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${prefix}_${h1.toString(36)}_${h2.toString(36)}`;
}
