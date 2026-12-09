import { InvoiceInput, InvoiceType } from '../types/invoice';
import { getTodayISO, parseFlexibleDateToISO } from '../utils/dateBE';
import { normalizeBranch, round2 } from '../utils/taxCalc';

export const PRIMARY_LOCAL_DB_NAME = 'vat-tax-local-db';
export const PRIMARY_LOCAL_STORE_NAME = 'invoices';

const KNOWN_LEGACY_DB_NAMES = [
  'vat-tax-local-db',
  'vat-invoices-db',
  'thai-vat-db',
  'tax-invoice-db',
  'invoices-db',
  'vat_db',
];

function isSystemFirebaseDb(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.startsWith('firebase') ||
    lower.startsWith('firestore/') ||
    lower.includes('firebase-heartbeat') ||
    lower.includes('firebase-installations')
  );
}

function normalizeInvoiceType(raw: unknown): InvoiceType | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  if (v === 'purchase' || v === 'buy' || v === 'input' || v === 'ภาษีซื้อ' || v === 'ซื้อ') {
    return 'purchase';
  }
  if (v === 'sales' || v === 'sale' || v === 'sell' || v === 'output' || v === 'ภาษีขาย' || v === 'ขาย') {
    return 'sales';
  }
  return null;
}

/**
 * Normalizes a raw object from IndexedDB or legacy local storage into InvoiceInput.
 * Returns null if the object does not look like an invoice record.
 */
export function normalizeRawLocalRecord(raw: unknown): InvoiceInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const type =
    normalizeInvoiceType(obj.type) ??
    normalizeInvoiceType(obj.taxType) ??
    normalizeInvoiceType(obj.invoiceType) ??
    normalizeInvoiceType(obj.category);

  const invoiceNoRaw = obj.invoiceNo ?? obj.invoiceNumber ?? obj.docNo ?? obj.number;
  const partyNameRaw =
    obj.partyName ?? obj.sellerName ?? obj.buyerName ?? obj.vendorName ?? obj.customerName ?? obj.name;

  if (!type && !invoiceNoRaw && !partyNameRaw) {
    return null;
  }

  const parsedDate =
    parseFlexibleDateToISO(obj.date) ??
    parseFlexibleDateToISO(obj.invoiceDate) ??
    getTodayISO();

  const amountBeforeVat = round2(
    Number(obj.amountBeforeVat ?? obj.subtotal ?? obj.amount ?? obj.baseAmount ?? 0)
  );
  const vat = round2(Number(obj.vat ?? obj.vatAmount ?? obj.taxAmount ?? 0));
  const rawTotal = Number(obj.total ?? obj.grandTotal ?? obj.totalAmount ?? 0);
  const total = round2(rawTotal > 0 ? rawTotal : amountBeforeVat + vat);

  const taxId = String(obj.taxId ?? obj.tin ?? obj.taxNumber ?? '')
    .replace(/\D/g, '')
    .slice(0, 13);

  const branch = normalizeBranch(String(obj.branch ?? obj.branchCode ?? 'สำนักงานใหญ่'));
  const note = typeof obj.note === 'string' ? obj.note : typeof obj.remark === 'string' ? obj.remark : '';

  return {
    type: type ?? 'purchase',
    date: parsedDate,
    invoiceNo: String(invoiceNoRaw ?? '').trim(),
    partyName: String(partyNameRaw ?? '').trim(),
    taxId,
    branch,
    amountBeforeVat,
    vat,
    total,
    note: note.trim(),
  };
}

function readAllFromIndexedDbDatabase(dbName: string): Promise<InvoiceInput[]> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve([]);
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(dbName);
    } catch {
      resolve([]);
      return;
    }

    let settled = false;
    const finish = (records: InvoiceInput[]) => {
      if (!settled) {
        settled = true;
        resolve(records);
      }
    };

    // Never create an empty database if it didn't exist before
    request.onupgradeneeded = () => {
      try {
        request.transaction?.abort();
      } catch {
        // ignore abort errors
      }
      finish([]);
    };

    request.onerror = () => finish([]);

    request.onsuccess = () => {
      const db = request.result;
      const storeNames = Array.from(db.objectStoreNames);
      if (storeNames.length === 0) {
        db.close();
        finish([]);
        return;
      }

      const collected: InvoiceInput[] = [];
      let pending = storeNames.length;

      for (const storeName of storeNames) {
        try {
          const tx = db.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const getAllReq = store.getAll();

          getAllReq.onsuccess = () => {
            const items = Array.isArray(getAllReq.result) ? getAllReq.result : [];
            for (const item of items) {
              const normalized = normalizeRawLocalRecord(item);
              if (normalized && (normalized.invoiceNo || normalized.partyName || normalized.total > 0)) {
                collected.push(normalized);
              }
            }
          };

          tx.oncomplete = () => {
            pending -= 1;
            if (pending === 0) {
              db.close();
              finish(collected);
            }
          };
          tx.onerror = () => {
            pending -= 1;
            if (pending === 0) {
              db.close();
              finish(collected);
            }
          };
        } catch {
          pending -= 1;
          if (pending === 0) {
            db.close();
            finish(collected);
          }
        }
      }
    };
  });
}

export interface LocalDataScanResult {
  records: InvoiceInput[];
  sourcesFound: string[];
}

/**
 * Reads existing IndexedDB invoice records strictly in READ-ONLY mode.
 * Does NOT delete or mutate local IndexedDB data.
 */
export async function scanLocalIndexedDbInvoices(): Promise<LocalDataScanResult> {
  const dbNamesToScan = new Set<string>(KNOWN_LEGACY_DB_NAMES);
  const sourcesFound: string[] = [];

  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      for (const info of dbs) {
        if (info.name && !isSystemFirebaseDb(info.name)) {
          dbNamesToScan.add(info.name);
        }
      }
    } catch {
      // Some browsers restrict indexedDB.databases(); fallback to known names
    }
  }

  const allRecords: InvoiceInput[] = [];
  for (const dbName of dbNamesToScan) {
    if (isSystemFirebaseDb(dbName)) continue;
    const found = await readAllFromIndexedDbDatabase(dbName);
    if (found.length > 0) {
      sourcesFound.push(`IndexedDB: ${dbName} (${found.length} รายการ)`);
      allRecords.push(...found);
    }
  }

  return {
    records: allRecords,
    sourcesFound,
  };
}
