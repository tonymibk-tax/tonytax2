import React from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { InvoiceRecord } from '../types/invoice';
import { formatDateBE } from '../utils/dateBE';
import { formatBaht, formatTaxIdDisplay } from '../utils/taxCalc';

interface InvoiceTableProps {
  invoices: InvoiceRecord[];
  loading: boolean;
  onEdit: (invoice: InvoiceRecord) => void;
  onDelete: (invoice: InvoiceRecord) => void;
  onAddNew: () => void;
}

export const InvoiceTable: React.FC<InvoiceTableProps> = ({
  invoices,
  loading,
  onEdit,
  onDelete,
  onAddNew,
}) => {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="divide-y divide-slate-200">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
              <div className="hidden h-4 w-48 animate-pulse rounded bg-slate-200 sm:block" />
              <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <h3 className="text-base font-semibold text-slate-900">
          ไม่พบรายการใบกำกับภาษีในช่วงเวลาหรือคำค้นหาที่เลือก
        </h3>
        <p className="mt-1.5 text-sm text-slate-600">
          เริ่มต้นบันทึกรายการภาษีซื้อหรือภาษีขายใหม่ หรือปรับตัวกรองเดือน/ปี พ.ศ. ด้านบน
        </p>
        <button
          type="button"
          onClick={onAddNew}
          className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          บันทึกใบกำกับภาษี
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-4 py-3 whitespace-nowrap">วันที่ (พ.ศ.)</th>
              <th className="px-4 py-3 whitespace-nowrap">ประเภท</th>
              <th className="px-4 py-3 whitespace-nowrap">เลขที่ใบกำกับภาษี</th>
              <th className="px-4 py-3">ชื่อผู้ซื้อ / ผู้ขาย</th>
              <th className="px-4 py-3 whitespace-nowrap">เลขผู้เสียภาษี / สาขา</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">ก่อน VAT</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">VAT 7%</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">รวมทั้งสิ้น</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {invoices.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                  {formatDateBE(inv.date)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={`text-xs font-semibold ${
                      inv.type === 'purchase' ? 'text-emerald-700' : 'text-blue-700'
                    }`}
                  >
                    {inv.type === 'purchase' ? 'ภาษีซื้อ' : 'ภาษีขาย'}
                  </span>
                  {inv.hasPendingWrites && (
                    <span className="ml-2 text-xs text-amber-700">· รอซิงค์</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                  {inv.invoiceNo || '-'}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{inv.partyName || '-'}</div>
                  {inv.note && (
                    <div className="mt-0.5 text-xs text-slate-500 truncate max-w-xs">
                      {inv.note}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {inv.taxId ? formatTaxIdDisplay(inv.taxId) : '-'}
                  </div>
                  <div className="text-xs text-slate-500">{inv.branch || 'สำนักงานใหญ่'}</div>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                  {formatBaht(inv.amountBeforeVat)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  {formatBaht(inv.vat)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatBaht(inv.total)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(inv)}
                      aria-label={`แก้ไขใบกำกับภาษี ${inv.invoiceNo}`}
                      className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(inv)}
                      aria-label={`ลบใบกำกับภาษี ${inv.invoiceNo}`}
                      className="rounded-md p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="divide-y divide-slate-200 md:hidden">
        {invoices.map((inv) => (
          <div key={inv.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span
                    className={`font-semibold ${
                      inv.type === 'purchase' ? 'text-emerald-700' : 'text-blue-700'
                    }`}
                  >
                    {inv.type === 'purchase' ? 'ภาษีซื้อ' : 'ภาษีขาย'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatDateBE(inv.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{inv.invoiceNo || '-'}</span>
                  {inv.hasPendingWrites && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">รอซิงค์</span>
                    </>
                  )}
                </div>
                <div className="mt-1 font-semibold text-slate-900">{inv.partyName || '-'}</div>
                <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {inv.taxId ? formatTaxIdDisplay(inv.taxId) : '-'} · {inv.branch || 'สำนักงานใหญ่'}
                </div>
                {inv.note && <div className="mt-1 text-xs text-slate-500">{inv.note}</div>}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onEdit(inv)}
                  aria-label={`แก้ไข ${inv.invoiceNo}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(inv)}
                  aria-label={`ลบ ${inv.invoiceNo}`}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div>
                <div className="text-slate-500">ก่อน VAT</div>
                <div className="mt-0.5 font-mono font-medium text-slate-800 tabular-nums">
                  {formatBaht(inv.amountBeforeVat)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">VAT 7%</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatBaht(inv.vat)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">รวมทั้งสิ้น</div>
                <div className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums">
                  {formatBaht(inv.total)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
