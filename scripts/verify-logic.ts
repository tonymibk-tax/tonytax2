import assert from 'node:assert/strict';
import {
  formatDateBE,
  formatDateThaiFull,
  formatDateThaiShort,
  formatTaxPeriodThai,
  parseFlexibleDateToISO,
  toBEYear,
  toCEYear,
} from '../src/utils/dateBE';
import {
  buildDuplicateKey,
  calculateVat7,
  deterministicImportDocId,
  filterInvoicesByPeriodAndSearch,
  normalizeBranch,
  splitInclusiveVat7,
  summarizeInvoices,
  validateThaiTaxId,
} from '../src/utils/taxCalc';
import { normalizeRawLocalRecord } from '../src/services/localIndexedDb';
import { parseAndValidateBackupJson } from '../src/utils/exportReports';
import { InvoiceRecord } from '../src/types/invoice';

// 1. BE Date conversions
assert.equal(toBEYear(2026), 2569);
assert.equal(toCEYear(2569), 2026);
assert.equal(formatDateBE('2026-12-08'), '08/12/2569');
assert.equal(formatDateThaiShort('2026-12-08'), '8 ธ.ค. 2569');
assert.equal(formatDateThaiFull('2026-12-08'), '8 ธันวาคม พ.ศ. 2569');
assert.equal(formatTaxPeriodThai(12, 2026), 'เดือน ธันวาคม พ.ศ. 2569');
assert.equal(formatTaxPeriodThai('all', 2026), 'ตลอดปีภาษี พ.ศ. 2569');
assert.equal(parseFlexibleDateToISO('08/12/2569'), '2026-12-08');
assert.equal(parseFlexibleDateToISO('2569-12-08'), '2026-12-08');
assert.equal(parseFlexibleDateToISO('2026-02-30'), null);

// 2. VAT 7% Calculations
assert.equal(calculateVat7(1000), 70);
assert.equal(calculateVat7(123.45), 8.64);
const split = splitInclusiveVat7(1070);
assert.equal(split.amountBeforeVat, 1000);
assert.equal(split.vat, 70);
assert.equal(split.total, 1070);

// 3. Thai 13-digit Tax ID validation
const validTax = validateThaiTaxId('0105556000018'); // valid check digit check
assert.equal(validTax.validFormat, true);
const invalidLen = validateThaiTaxId('12345');
assert.equal(invalidLen.validFormat, false);
assert.equal(normalizeBranch('00000'), 'สำนักงานใหญ่');
assert.equal(normalizeBranch('1'), '00001');

// 4. Monthly Summary & Filtering
const sampleRecords: InvoiceRecord[] = [
  {
    id: '1',
    type: 'purchase',
    date: '2026-12-05',
    invoiceNo: 'P-001',
    partyName: 'บริษัท ผู้ขาย จำกัด',
    taxId: '0105556000018',
    branch: 'สำนักงานใหญ่',
    amountBeforeVat: 10000,
    vat: 700,
    total: 10700,
    note: 'อุปกรณ์สำนักงาน',
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  },
  {
    id: '2',
    type: 'sales',
    date: '2026-12-08',
    invoiceNo: 'S-001',
    partyName: 'บริษัท ลูกค้า จำกัด',
    taxId: '0105556000026',
    branch: '00001',
    amountBeforeVat: 25000,
    vat: 1750,
    total: 26750,
    note: 'ค่าบริการ',
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:00Z',
  },
];

const decFiltered = filterInvoicesByPeriodAndSearch(sampleRecords, {
  month: 12,
  yearCE: 2026,
  search: 'ลูกค้า',
});
assert.equal(decFiltered.length, 1);
assert.equal(decFiltered[0].id, '2');

const summary = summarizeInvoices(sampleRecords);
assert.equal(summary.purchaseVat, 700);
assert.equal(summary.salesVat, 1750);
assert.equal(summary.netVat, 1050);

// 5. Deduplication idempotency (IndexedDB & JSON restore)
const key1 = buildDuplicateKey(sampleRecords[0]);
const key2 = buildDuplicateKey({ ...sampleRecords[0], invoiceNo: ' p-001 ' });
assert.equal(key1, key2);
assert.equal(
  deterministicImportDocId(sampleRecords[0], 'local'),
  deterministicImportDocId({ ...sampleRecords[0], invoiceNo: ' p-001 ' }, 'local')
);

// 6. Legacy local IndexedDB record normalization
const legacyNormalized = normalizeRawLocalRecord({
  taxType: 'ภาษีซื้อ',
  invoiceDate: '08/12/2569',
  invoiceNumber: 'INV-99',
  sellerName: 'ร้านค้าทดสอบ',
  tin: '0-1055-56000-01-8',
  branchCode: '0',
  subtotal: 500,
  vatAmount: 35,
});
assert.ok(legacyNormalized);
assert.equal(legacyNormalized.type, 'purchase');
assert.equal(legacyNormalized.date, '2026-12-08');
assert.equal(legacyNormalized.total, 535);
assert.equal(legacyNormalized.branch, 'สำนักงานใหญ่');

// 7. JSON Backup validation
const validJson = JSON.stringify({
  version: 1,
  app: 'thai-vat-ledger',
  exportedAt: '2026-12-08T00:00:00Z',
  invoices: [
    {
      type: 'sales',
      date: '08/12/2569',
      invoiceNo: 'S-100',
      partyName: 'ลูกค้า A',
      taxId: '0105556000018',
      branch: 'สำนักงานใหญ่',
      amountBeforeVat: 1000,
      vat: 70,
      total: 1070,
      note: '',
    },
  ],
});
const parsedBackup = parseAndValidateBackupJson(validJson);
assert.equal(parsedBackup.invoices.length, 1);
assert.equal(parsedBackup.invoices[0].date, '2026-12-08');
assert.throws(() => parseAndValidateBackupJson('{"bad": true}'));

console.log('ALL_VERIFICATION_TESTS_PASSED');
