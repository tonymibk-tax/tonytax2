import React, { useEffect, useState } from 'react';
import { Building2, Download, FileSpreadsheet, Printer, Save } from 'lucide-react';
import { BusinessProfile, InvoiceRecord, InvoiceType } from '../types/invoice';
import { formatDateBE, formatTaxPeriodThai } from '../utils/dateBE';
import { exportInvoicesToExcel, exportInvoicesToPdf } from '../utils/exportReports';
import { formatBaht, formatTaxIdDisplay, normalizeBranch, round2 } from '../utils/taxCalc';

interface TaxReportViewProps {
  invoices: InvoiceRecord[];
  month: number | 'all';
  yearCE: number;
  businessProfile: BusinessProfile;
  onSaveProfile: (profile: BusinessProfile) => Promise<void>;
  onNotifyError: (title: string, message: string) => void;
  onNotifySuccess: (message: string) => void;
}

export const TaxReportView: React.FC<TaxReportViewProps> = ({
  invoices,
  month,
  yearCE,
  businessProfile,
  onSaveProfile,
  onNotifyError,
  onNotifySuccess,
}) => {
  const [reportType, setReportType] = useState<InvoiceType>('purchase');
  const [editingProfile, setEditingProfile] = useState<boolean>(false);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [companyName, setCompanyName] = useState(businessProfile.companyName);
  const [taxId, setTaxId] = useState(businessProfile.taxId);
  const [branch, setBranch] = useState(businessProfile.branch || 'สำนักงานใหญ่');
  const [address, setAddress] = useState(businessProfile.address);

  useEffect(() => {
    setCompanyName(businessProfile.companyName);
    setTaxId(businessProfile.taxId);
    setBranch(businessProfile.branch || 'สำนักงานใหญ่');
    setAddress(businessProfile.address);
  }, [businessProfile]);

  const reportRows = invoices
    .filter((i) => i.type === reportType)
    .sort((a, b) => a.date.localeCompare(b.date));

  const totalBeforeVat = round2(reportRows.reduce((s, r) => s + r.amountBeforeVat, 0));
  const totalVat = round2(reportRows.reduce((s, r) => s + r.vat, 0));
  const totalGrand = round2(reportRows.reduce((s, r) => s + r.total, 0));

  const reportTitle = reportType === 'purchase' ? 'รายงานภาษีซื้อ' : 'รายงานภาษีขาย';
  const partyColTitle =
    reportType === 'purchase'
      ? 'ชื่อผู้ขายสินค้า/ผู้ให้บริการ'
      : 'ชื่อผู้ซื้อสินค้า/ผู้รับบริการ';

  const handleSaveProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile({
        companyName: companyName.trim(),
        taxId: taxId.replace(/\D/g, '').slice(0, 13),
        branch: normalizeBranch(branch),
        address: address.trim(),
      });
      setEditingProfile(false);
      onNotifySuccess('บันทึกข้อมูลหัวรายงานผู้ประกอบการแล้ว');
    } catch {
      // Error already surfaced via parent handler
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExportExcel = () => {
    try {
      exportInvoicesToExcel(invoices, reportType, month, yearCE, businessProfile);
      onNotifySuccess(`ส่งออกไฟล์ Excel (${reportTitle}) เรียบร้อยแล้ว`);
    } catch (err) {
      onNotifyError(
        'ส่งออก Excel ไม่สำเร็จ',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleExportPdf = () => {
    try {
      exportInvoicesToPdf(invoices, reportType, month, yearCE, businessProfile);
      onNotifySuccess(`ส่งออกไฟล์ PDF (${reportTitle}) เรียบร้อยแล้ว`);
    } catch (err) {
      onNotifyError(
        'ส่งออก PDF ไม่สำเร็จ',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Report Controls (Hidden when printing) */}
      <div className="no-print flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setReportType('purchase')}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                reportType === 'purchase'
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รายงานภาษีซื้อ
            </button>
            <button
              type="button"
              onClick={() => setReportType('sales')}
              className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                reportType === 'sales'
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รายงานภาษีขาย
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditingProfile((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Building2 className="h-4 w-4" />
            ตั้งค่าหัวรายงานผู้ประกอบการ
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            พิมพ์รายงาน
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            ส่งออก Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            ส่งออก PDF
          </button>
        </div>
      </div>

      {/* Business Profile Editor */}
      {editingProfile && (
        <form
          onSubmit={handleSaveProfileSubmit}
          className="no-print rounded-xl border border-slate-200 bg-white p-5"
        >
          <h3 className="text-sm font-bold text-slate-900">
            ข้อมูลผู้ประกอบการสำหรับแสดงบนหัวรายงานภาษี (กรมสรรพากร)
          </h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ชื่อผู้ประกอบการ / ชื่อสถานประกอบการ
              </label>
              <input
                type="text"
                maxLength={200}
                placeholder="เช่น บริษัท กขค จำกัด"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                เลขประจำตัวผู้เสียภาษี (13 หลัก)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={17}
                placeholder="01055XXXXXXXX"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value.replace(/[^\d-]/g, ''))}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                สำนักงานใหญ่ / สาขา
              </label>
              <input
                type="text"
                maxLength={30}
                placeholder="สำนักงานใหญ่"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ที่อยู่สถานประกอบการ (ถ้าต้องการแสดงบนรายงาน)
              </label>
              <input
                type="text"
                maxLength={300}
                placeholder="เลขที่ อาคาร ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'กำลังบันทึก...' : 'บันทึกข้อมูลผู้ประกอบการ'}
            </button>
          </div>
        </form>
      )}

      {/* Printable Official Thai Revenue Department Report Sheet */}
      <div className="print-container rounded-xl border border-slate-200 bg-white p-6">
        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-900">{reportTitle}</h2>
          <p className="mt-1 text-sm font-semibold text-slate-700">
            {formatTaxPeriodThai(month, yearCE)}
          </p>
        </div>

        <div className="mt-5 grid gap-2 border-y border-slate-200 py-3 text-xs text-slate-700 sm:grid-cols-3">
          <div>
            <span className="font-semibold text-slate-900">ชื่อผู้ประกอบการ: </span>
            {businessProfile.companyName || '-'}
          </div>
          <div>
            <span className="font-semibold text-slate-900">เลขประจำตัวผู้เสียภาษี: </span>
            <span className="font-mono tabular-nums">
              {businessProfile.taxId ? formatTaxIdDisplay(businessProfile.taxId) : '-'}
            </span>
          </div>
          <div className="sm:text-right">
            <span className="font-semibold text-slate-900">สถานประกอบการ: </span>
            {businessProfile.branch || 'สำนักงานใหญ่'}
          </div>
          {businessProfile.address && (
            <div className="sm:col-span-3">
              <span className="font-semibold text-slate-900">ที่อยู่: </span>
              {businessProfile.address}
            </div>
          )}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="rd-print-table w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-300 px-2 py-2.5 text-center whitespace-nowrap">
                  ลำดับ
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center whitespace-nowrap">
                  วัน/เดือน/ปี (พ.ศ.)
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-left whitespace-nowrap">
                  เลขที่ใบกำกับภาษี
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-left">
                  {partyColTitle}
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center whitespace-nowrap">
                  เลขประจำตัวผู้เสียภาษี
                </th>
                <th className="border border-slate-300 px-2 py-2.5 text-center whitespace-nowrap">
                  สาขา
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-right whitespace-nowrap">
                  มูลค่าสินค้า/บริการ
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-right whitespace-nowrap">
                  ภาษีมูลค่าเพิ่ม 7%
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-right whitespace-nowrap">
                  รวมทั้งสิ้น
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-left">
                  หมายเหตุ
                </th>
              </tr>
            </thead>
            <tbody>
              {reportRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="border border-slate-300 px-4 py-8 text-center text-slate-500"
                  >
                    ไม่มีรายการ{reportTitle}ในช่วงเวลาที่เลือก
                  </td>
                </tr>
              ) : (
                reportRows.map((inv, idx) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="border border-slate-300 px-2 py-2 text-center font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                      {formatDateBE(inv.date)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 font-mono whitespace-nowrap">
                      {inv.invoiceNo || '-'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2">
                      {inv.partyName || '-'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-center font-mono tabular-nums whitespace-nowrap">
                      {inv.taxId ? formatTaxIdDisplay(inv.taxId) : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-center whitespace-nowrap">
                      {inv.branch || 'สำนักงานใหญ่'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatBaht(inv.amountBeforeVat)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatBaht(inv.vat)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatBaht(inv.total)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-2 text-slate-600">
                      {inv.note || ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900">
                <td colSpan={6} className="border border-slate-300 px-3 py-2.5 text-right">
                  รวมทั้งสิ้น ({reportRows.length} รายการ)
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatBaht(totalBeforeVat)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatBaht(totalVat)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatBaht(totalGrand)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
