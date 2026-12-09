import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  BackupFilePayload,
  BusinessProfile,
  InvoiceInput,
  InvoiceRecord,
  InvoiceType,
} from '../types/invoice';
import { formatDateBE, formatTaxPeriodThai, parseFlexibleDateToISO, toBEYear } from './dateBE';
import { formatBaht, formatTaxIdDisplay, normalizeBranch, round2 } from './taxCalc';

export function exportInvoicesToExcel(
  invoices: InvoiceRecord[],
  reportType: InvoiceType,
  month: number | 'all',
  yearCE: number,
  profile: BusinessProfile
): void {
  const filtered = invoices
    .filter((i) => i.type === reportType)
    .sort((a, b) => a.date.localeCompare(b.date));

  const title = reportType === 'purchase' ? 'รายงานภาษีซื้อ' : 'รายงานภาษีขาย';
  const partyColHeader =
    reportType === 'purchase'
      ? 'ชื่อผู้ขายสินค้า/ผู้ให้บริการ'
      : 'ชื่อผู้ซื้อสินค้า/ผู้รับบริการ';
  const periodLabel = formatTaxPeriodThai(month, yearCE);

  const totalBeforeVat = round2(filtered.reduce((s, r) => s + r.amountBeforeVat, 0));
  const totalVat = round2(filtered.reduce((s, r) => s + r.vat, 0));
  const totalGrand = round2(filtered.reduce((s, r) => s + r.total, 0));

  const rows: (string | number)[][] = [
    [title],
    [periodLabel],
    [
      `ชื่อผู้ประกอบการ: ${profile.companyName || '-'}`,
      '',
      '',
      `เลขประจำตัวผู้เสียภาษี: ${profile.taxId ? formatTaxIdDisplay(profile.taxId) : '-'}`,
      '',
      `สาขา: ${profile.branch || 'สำนักงานใหญ่'}`,
    ],
    [],
    [
      'ลำดับที่',
      'วัน/เดือน/ปี (พ.ศ.)',
      'เลขที่ใบกำกับภาษี',
      partyColHeader,
      'เลขประจำตัวผู้เสียภาษี',
      'สาขา',
      'มูลค่าสินค้าหรือบริการ',
      'จำนวนเงินภาษีมูลค่าเพิ่ม (7%)',
      'จำนวนเงินรวมทั้งสิ้น',
      'หมายเหตุ',
    ],
    ...filtered.map((inv, idx) => [
      idx + 1,
      formatDateBE(inv.date),
      inv.invoiceNo,
      inv.partyName,
      inv.taxId ? formatTaxIdDisplay(inv.taxId) : '-',
      inv.branch || 'สำนักงานใหญ่',
      round2(inv.amountBeforeVat),
      round2(inv.vat),
      round2(inv.total),
      inv.note || '',
    ]),
    [
      'รวมทั้งสิ้น',
      '',
      '',
      `${filtered.length} รายการ`,
      '',
      '',
      totalBeforeVat,
      totalVat,
      totalGrand,
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 9 },
    { wch: 16 },
    { wch: 20 },
    { wch: 32 },
    { wch: 20 },
    { wch: 15 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
  ];

  // Format numeric currency cells
  const startRow = 5;
  for (let r = startRow; r < rows.length; r++) {
    for (const c of [6, 7, 8]) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (ws[cellRef] && typeof ws[cellRef].v === 'number') {
        ws[cellRef].z = '#,##0.00';
      }
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, title);
  const monthTag = month === 'all' ? 'all' : String(month).padStart(2, '0');
  const fileName = `${reportType === 'purchase' ? 'purchase-vat' : 'sales-vat'}-${toBEYear(yearCE)}-${monthTag}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Renders an official A4 Landscape Thai Revenue Department report using
 * browser native HarfBuzz text shaping on high-DPI canvas pages and packages
 * them into a downloadable PDF (guaranteeing zero broken Thai tone marks/vowels).
 */
export function exportInvoicesToPdf(
  invoices: InvoiceRecord[],
  reportType: InvoiceType,
  month: number | 'all',
  yearCE: number,
  profile: BusinessProfile
): void {
  const filtered = invoices
    .filter((i) => i.type === reportType)
    .sort((a, b) => a.date.localeCompare(b.date));

  const title = reportType === 'purchase' ? 'รายงานภาษีซื้อ' : 'รายงานภาษีขาย';
  const partyLabel =
    reportType === 'purchase'
      ? 'ชื่อผู้ขายสินค้า/ผู้ให้บริการ'
      : 'ชื่อผู้ซื้อสินค้า/ผู้รับบริการ';
  const periodLabel = formatTaxPeriodThai(month, yearCE);

  // High-DPI A4 Landscape canvas (2200 x 1555 px)
  const W = 2200;
  const H = 1555;
  const M = 76;
  const contentW = W - M * 2;
  const fontFamily = '"IBM Plex Sans Thai", "Sarabun", "Noto Sans Thai", sans-serif';

  const cols = [
    { label: 'ลำดับ', w: 80, align: 'center' as const },
    { label: 'วัน/เดือน/ปี', w: 170, align: 'center' as const },
    { label: 'เลขที่ใบกำกับภาษี', w: 230, align: 'left' as const },
    { label: partyLabel, w: 430, align: 'left' as const },
    { label: 'เลขประจำตัวผู้เสียภาษี', w: 230, align: 'center' as const },
    { label: 'สาขา', w: 140, align: 'center' as const },
    { label: 'มูลค่าสินค้า/บริการ', w: 220, align: 'right' as const },
    { label: 'ภาษีมูลค่าเพิ่ม 7%', w: 210, align: 'right' as const },
    { label: 'รวมทั้งสิ้น', w: 210, align: 'right' as const },
    { label: 'หมายเหตุ', w: contentW - 1920, align: 'left' as const },
  ];

  const rowsPerPage = 19;
  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const truncateText = (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxW: number
  ): string => {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) {
      t = t.slice(0, -1);
    }
    return t + '…';
  };

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `700 36px ${fontFamily}`;
    ctx.fillText(title, W / 2, M + 24);

    ctx.font = `600 24px ${fontFamily}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(periodLabel, W / 2, M + 68);

    // Business Info Row
    ctx.textAlign = 'left';
    ctx.font = `500 21px ${fontFamily}`;
    ctx.fillStyle = '#1e293b';
    ctx.fillText(
      `ชื่อผู้ประกอบการ: ${profile.companyName || '-'}`,
      M,
      M + 122
    );
    ctx.fillText(
      `เลขประจำตัวผู้เสียภาษี: ${profile.taxId ? formatTaxIdDisplay(profile.taxId) : '-'}`,
      M + 950,
      M + 122
    );
    ctx.textAlign = 'right';
    ctx.fillText(
      `สถานประกอบการ: ${profile.branch || 'สำนักงานใหญ่'}`,
      W - M,
      M + 122
    );

    if (profile.address) {
      ctx.textAlign = 'left';
      ctx.font = `400 18px ${fontFamily}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(`ที่อยู่: ${profile.address}`, M, M + 156);
    }

    // Page indicator
    ctx.textAlign = 'right';
    ctx.font = `400 18px ${fontFamily}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(`หน้า ${pageIdx + 1} / ${totalPages}`, W - M, M + 24);

    // Table Header
    const tableTop = M + 188;
    const headerH = 56;
    const rowH = 50;

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(M, tableTop, contentW, headerH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(M, tableTop, contentW, headerH);

    let x = M;
    ctx.font = `700 19px ${fontFamily}`;
    ctx.fillStyle = '#0f172a';
    for (const col of cols) {
      ctx.beginPath();
      ctx.moveTo(x, tableTop);
      ctx.lineTo(x, tableTop + headerH);
      ctx.stroke();

      ctx.textAlign = col.align;
      const textX =
        col.align === 'center'
          ? x + col.w / 2
          : col.align === 'right'
            ? x + col.w - 12
            : x + 12;
      ctx.fillText(truncateText(ctx, col.label, col.w - 20), textX, tableTop + headerH / 2);
      x += col.w;
    }

    // Table Rows
    const pageRows = filtered.slice(pageIdx * rowsPerPage, (pageIdx + 1) * rowsPerPage);
    let y = tableTop + headerH;

    if (filtered.length === 0) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(M, y, contentW, rowH * 2);
      ctx.textAlign = 'center';
      ctx.font = `400 20px ${fontFamily}`;
      ctx.fillStyle = '#64748b';
      ctx.fillText('ไม่มีรายการใบกำกับภาษีในช่วงเวลาที่เลือก', W / 2, y + rowH);
      y += rowH * 2;
    } else {
      for (let rIdx = 0; rIdx < pageRows.length; rIdx++) {
        const inv = pageRows[rIdx];
        const globalIdx = pageIdx * rowsPerPage + rIdx + 1;
        if (rIdx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(M, y, contentW, rowH);
        }

        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.strokeRect(M, y, contentW, rowH);

        const values = [
          String(globalIdx),
          formatDateBE(inv.date),
          inv.invoiceNo || '-',
          inv.partyName || '-',
          inv.taxId ? formatTaxIdDisplay(inv.taxId) : '-',
          inv.branch || 'สำนักงานใหญ่',
          formatBaht(inv.amountBeforeVat),
          formatBaht(inv.vat),
          formatBaht(inv.total),
          inv.note || '',
        ];

        let cx = M;
        ctx.font = `400 18px ${fontFamily}`;
        ctx.fillStyle = '#0f172a';
        cols.forEach((col, cIdx) => {
          ctx.beginPath();
          ctx.moveTo(cx, y);
          ctx.lineTo(cx, y + rowH);
          ctx.stroke();

          ctx.textAlign = col.align;
          const textX =
            col.align === 'center'
              ? cx + col.w / 2
              : col.align === 'right'
                ? cx + col.w - 12
                : cx + 12;
          ctx.fillText(truncateText(ctx, values[cIdx], col.w - 20), textX, y + rowH / 2);
          cx += col.w;
        });
        y += rowH;
      }
    }

    // Summary row on last page
    if (pageIdx === totalPages - 1) {
      const totalBefore = round2(filtered.reduce((s, r) => s + r.amountBeforeVat, 0));
      const totalVat = round2(filtered.reduce((s, r) => s + r.vat, 0));
      const totalGrand = round2(filtered.reduce((s, r) => s + r.total, 0));

      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(M, y, contentW, rowH + 6);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(M, y, contentW, rowH + 6);

      const summaryVals = [
        'รวม',
        '',
        '',
        `รวมทั้งสิ้น ${filtered.length} รายการ`,
        '',
        '',
        formatBaht(totalBefore),
        formatBaht(totalVat),
        formatBaht(totalGrand),
        '',
      ];

      let cx = M;
      ctx.font = `700 19px ${fontFamily}`;
      ctx.fillStyle = '#0f172a';
      cols.forEach((col, cIdx) => {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx, y + rowH + 6);
        ctx.stroke();

        ctx.textAlign = col.align;
        const textX =
          col.align === 'center'
            ? cx + col.w / 2
            : col.align === 'right'
              ? cx + col.w - 12
              : cx + 12;
        ctx.fillText(truncateText(ctx, summaryVals[cIdx], col.w - 20), textX, y + (rowH + 6) / 2);
        cx += col.w;
      });
    }

    if (pageIdx > 0) {
      doc.addPage('a4', 'landscape');
    }
    const imgData = canvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', 0, 0, 297, 210);
  }

  const monthTag = month === 'all' ? 'all' : String(month).padStart(2, '0');
  const fileName = `${reportType === 'purchase' ? 'purchase-vat' : 'sales-vat'}-${toBEYear(yearCE)}-${monthTag}.pdf`;
  doc.save(fileName);
}

export function exportBackupToJsonFile(
  invoices: InvoiceRecord[],
  profile: BusinessProfile
): void {
  const payload: BackupFilePayload = {
    version: 1,
    app: 'thai-vat-ledger',
    exportedAt: new Date().toISOString(),
    businessProfile: profile,
    invoices: invoices.map((inv) => ({
      type: inv.type,
      date: inv.date,
      invoiceNo: inv.invoiceNo,
      partyName: inv.partyName,
      taxId: inv.taxId,
      branch: inv.branch,
      amountBeforeVat: round2(inv.amountBeforeVat),
      vat: round2(inv.vat),
      total: round2(inv.total),
      note: inv.note || '',
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `vat-backup-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ParsedBackupResult {
  invoices: InvoiceInput[];
  businessProfile?: BusinessProfile;
  exportedAt?: string;
}

export function parseAndValidateBackupJson(jsonText: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('ไฟล์ที่เลือกไม่ใช่รูปแบบ JSON ที่ถูกต้อง');
  }

  let rawList: unknown[] = [];
  let businessProfile: BusinessProfile | undefined;
  let exportedAt: string | undefined;

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.invoices)) {
      throw new Error('ไม่พบรายการ invoices ในไฟล์สำรองข้อมูล');
    }
    rawList = obj.invoices;
    if (typeof obj.exportedAt === 'string') {
      exportedAt = obj.exportedAt;
    }
    if (obj.businessProfile && typeof obj.businessProfile === 'object') {
      const bp = obj.businessProfile as Record<string, unknown>;
      businessProfile = {
        companyName: typeof bp.companyName === 'string' ? bp.companyName.trim() : '',
        taxId: typeof bp.taxId === 'string' ? bp.taxId.replace(/\D/g, '').slice(0, 13) : '',
        branch: normalizeBranch(typeof bp.branch === 'string' ? bp.branch : 'สำนักงานใหญ่'),
        address: typeof bp.address === 'string' ? bp.address.trim() : '',
      };
    }
  } else {
    throw new Error('โครงสร้างไฟล์สำรองข้อมูลไม่ถูกต้อง');
  }

  const validInvoices: InvoiceInput[] = [];
  for (let idx = 0; idx < rawList.length; idx++) {
    const raw = rawList[idx];
    if (!raw || typeof raw !== 'object') {
      throw new Error(`ข้อมูลลำดับที่ ${idx + 1} ไม่ถูกต้อง`);
    }
    const r = raw as Record<string, unknown>;
    if (r.type !== 'purchase' && r.type !== 'sales') {
      throw new Error(`ข้อมูลลำดับที่ ${idx + 1} มีประเภท (type) ไม่ถูกต้อง ต้องเป็น purchase หรือ sales`);
    }
    const isoDate = parseFlexibleDateToISO(r.date);
    if (!isoDate) {
      throw new Error(`ข้อมูลลำดับที่ ${idx + 1} มีวันที่ไม่ถูกต้อง`);
    }
    const amountBeforeVat = round2(Number(r.amountBeforeVat ?? 0));
    const vat = round2(Number(r.vat ?? 0));
    const total = round2(Number(r.total ?? amountBeforeVat + vat));
    if (!Number.isFinite(amountBeforeVat) || !Number.isFinite(vat) || !Number.isFinite(total)) {
      throw new Error(`ข้อมูลลำดับที่ ${idx + 1} มีตัวเลขจำนวนเงินไม่ถูกต้อง`);
    }

    validInvoices.push({
      type: r.type,
      date: isoDate,
      invoiceNo: String(r.invoiceNo ?? '').trim(),
      partyName: String(r.partyName ?? '').trim(),
      taxId: String(r.taxId ?? '').replace(/\D/g, '').slice(0, 13),
      branch: normalizeBranch(String(r.branch ?? 'สำนักงานใหญ่')),
      amountBeforeVat,
      vat,
      total,
      note: typeof r.note === 'string' ? r.note.trim() : '',
    });
  }

  return {
    invoices: validInvoices,
    businessProfile,
    exportedAt,
  };
}
