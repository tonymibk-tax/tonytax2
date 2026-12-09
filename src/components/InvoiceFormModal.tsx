import React, { useEffect, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import { InvoiceInput, InvoiceRecord, InvoiceType } from '../types/invoice';
import { formatDateBE, getTodayISO } from '../utils/dateBE';
import {
  calculateVat7,
  normalizeBranch,
  round2,
  splitInclusiveVat7,
  validateThaiTaxId,
} from '../utils/taxCalc';

interface InvoiceFormModalProps {
  open: boolean;
  editingInvoice: InvoiceRecord | null;
  defaultType: InvoiceType;
  busy: boolean;
  onClose: () => void;
  onSubmit: (data: InvoiceInput) => Promise<void>;
}

export const InvoiceFormModal: React.FC<InvoiceFormModalProps> = ({
  open,
  editingInvoice,
  defaultType,
  busy,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<InvoiceType>(defaultType);
  const [date, setDate] = useState<string>(getTodayISO());
  const [invoiceNo, setInvoiceNo] = useState<string>('');
  const [partyName, setPartyName] = useState<string>('');
  const [taxId, setTaxId] = useState<string>('');
  const [branch, setBranch] = useState<string>('สำนักงานใหญ่');
  const [amountBeforeVatStr, setAmountBeforeVatStr] = useState<string>('');
  const [vatStr, setVatStr] = useState<string>('0.00');
  const [totalStr, setTotalStr] = useState<string>('0.00');
  const [inclusiveInputStr, setInclusiveInputStr] = useState<string>('');
  const [showInclusiveHelper, setShowInclusiveHelper] = useState<boolean>(false);
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setShowInclusiveHelper(false);
    setInclusiveInputStr('');

    if (editingInvoice) {
      setType(editingInvoice.type);
      setDate(editingInvoice.date || getTodayISO());
      setInvoiceNo(editingInvoice.invoiceNo);
      setPartyName(editingInvoice.partyName);
      setTaxId(editingInvoice.taxId);
      setBranch(editingInvoice.branch || 'สำนักงานใหญ่');
      setAmountBeforeVatStr(editingInvoice.amountBeforeVat.toFixed(2));
      setVatStr(editingInvoice.vat.toFixed(2));
      setTotalStr(editingInvoice.total.toFixed(2));
      setNote(editingInvoice.note || '');
    } else {
      setType(defaultType);
      setDate(getTodayISO());
      setInvoiceNo('');
      setPartyName('');
      setTaxId('');
      setBranch('สำนักงานใหญ่');
      setAmountBeforeVatStr('');
      setVatStr('0.00');
      setTotalStr('0.00');
      setNote('');
    }
  }, [open, editingInvoice, defaultType]);

  if (!open) return null;

  const handleAmountBeforeVatChange = (raw: string) => {
    setAmountBeforeVatStr(raw);
    const num = parseFloat(raw);
    if (Number.isFinite(num) && num >= 0) {
      const vat = calculateVat7(num);
      const total = round2(num + vat);
      setVatStr(vat.toFixed(2));
      setTotalStr(total.toFixed(2));
    } else {
      setVatStr('0.00');
      setTotalStr('0.00');
    }
  };

  const handleVatChange = (raw: string) => {
    setVatStr(raw);
    const base = parseFloat(amountBeforeVatStr);
    const vat = parseFloat(raw);
    const safeBase = Number.isFinite(base) ? base : 0;
    const safeVat = Number.isFinite(vat) ? vat : 0;
    setTotalStr(round2(safeBase + safeVat).toFixed(2));
  };

  const handleApplyInclusiveTotal = () => {
    const num = parseFloat(inclusiveInputStr);
    if (!Number.isFinite(num) || num <= 0) return;
    const split = splitInclusiveVat7(num);
    setAmountBeforeVatStr(split.amountBeforeVat.toFixed(2));
    setVatStr(split.vat.toFixed(2));
    setTotalStr(split.total.toFixed(2));
    setShowInclusiveHelper(false);
  };

  const taxIdStatus = taxId.trim() ? validateThaiTaxId(taxId) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!date) {
      setFormError('กรุณาเลือกวันที่ใบกำกับภาษี');
      return;
    }
    if (!invoiceNo.trim()) {
      setFormError('กรุณากรอกเลขที่ใบกำกับภาษี');
      return;
    }
    if (!partyName.trim()) {
      setFormError(
        type === 'purchase'
          ? 'กรุณากรอกชื่อผู้ขายสินค้า/ผู้ให้บริการ'
          : 'กรุณากรอกชื่อผู้ซื้อสินค้า/ผู้รับบริการ'
      );
      return;
    }

    const cleanedTaxId = taxId.replace(/\D/g, '');
    if (cleanedTaxId.length !== 13) {
      setFormError('กรุณากรอกเลขประจำตัวผู้เสียภาษีให้ครบ 13 หลัก');
      return;
    }

    const amountBeforeVat = round2(parseFloat(amountBeforeVatStr));
    const vat = round2(parseFloat(vatStr));
    const total = round2(parseFloat(totalStr));

    if (!Number.isFinite(amountBeforeVat) || amountBeforeVat < 0) {
      setFormError('มูลค่าสินค้าหรือบริการต้องเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    if (!Number.isFinite(vat) || vat < 0) {
      setFormError('จำนวนเงินภาษีมูลค่าเพิ่มต้องเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }

    await onSubmit({
      type,
      date,
      invoiceNo: invoiceNo.trim(),
      partyName: partyName.trim(),
      taxId: cleanedTaxId,
      branch: normalizeBranch(branch),
      amountBeforeVat,
      vat,
      total: Number.isFinite(total) ? total : round2(amountBeforeVat + vat),
      note: note.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 sm:max-w-2xl sm:rounded-xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h2 id="invoice-modal-title" className="text-lg font-bold text-slate-900">
            {editingInvoice ? 'แก้ไขใบกำกับภาษี' : 'บันทึกใบกำกับภาษีใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-900">
              {formError}
            </div>
          )}

          {/* Type Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              ประเภทใบกำกับภาษี
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setType('purchase')}
                className={`min-h-[42px] rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                  type === 'purchase'
                    ? 'bg-white text-emerald-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ภาษีซื้อ (Purchase VAT)
              </button>
              <button
                type="button"
                onClick={() => setType('sales')}
                className={`min-h-[42px] rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                  type === 'sales'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ภาษีขาย (Sales VAT)
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-date" className="mb-1.5 block text-xs font-semibold text-slate-700">
                วันที่ใบกำกับภาษี *
              </label>
              <input
                id="inv-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                แสดงผล พ.ศ.: <span className="font-semibold text-slate-700">{formatDateBE(date)}</span>
              </div>
            </div>

            <div>
              <label htmlFor="inv-no" className="mb-1.5 block text-xs font-semibold text-slate-700">
                เลขที่ใบกำกับภาษี *
              </label>
              <input
                id="inv-no"
                type="text"
                required
                maxLength={80}
                placeholder="เช่น INV-2569-001"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="inv-party" className="mb-1.5 block text-xs font-semibold text-slate-700">
              {type === 'purchase'
                ? 'ชื่อผู้ขายสินค้า / ผู้ให้บริการ *'
                : 'ชื่อผู้ซื้อสินค้า / ผู้รับบริการ *'}
            </label>
            <input
              id="inv-party"
              type="text"
              required
              maxLength={200}
              placeholder={
                type === 'purchase'
                  ? 'เช่น บริษัท ตัวอย่างซัพพลาย จำกัด'
                  : 'เช่น บริษัท ลูกค้าการค้า จำกัด'
              }
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-taxid" className="mb-1.5 block text-xs font-semibold text-slate-700">
                เลขประจำตัวผู้เสียภาษี (13 หลัก) *
              </label>
              <input
                id="inv-taxid"
                type="text"
                inputMode="numeric"
                required
                maxLength={17}
                placeholder="01055XXXXXXXX"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value.replace(/[^\d-]/g, ''))}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
              {taxIdStatus && taxIdStatus.message && (
                <p
                  className={`mt-1 text-xs ${
                    taxIdStatus.validFormat ? 'text-amber-700' : 'text-red-600'
                  }`}
                >
                  {taxIdStatus.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="inv-branch" className="mb-1.5 block text-xs font-semibold text-slate-700">
                สถานประกอบการ / สาขา
              </label>
              <div className="flex gap-2">
                <input
                  id="inv-branch"
                  type="text"
                  maxLength={30}
                  placeholder="สำนักงานใหญ่ หรือ 00001"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setBranch('สำนักงานใหญ่')}
                  className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  สนญ.
                </button>
              </div>
            </div>
          </div>

          {/* VAT Section */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                รายละเอียดมูลค่าและภาษีมูลค่าเพิ่ม (VAT 7%)
              </span>
              <button
                type="button"
                onClick={() => setShowInclusiveHelper((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 underline hover:text-slate-900"
              >
                <Calculator className="h-3.5 w-3.5" />
                ถอด VAT จากยอดรวมทั้งสิ้น
              </button>
            </div>

            {showInclusiveHelper && (
              <div className="mb-3 flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="กรอกยอดรวมที่รวม VAT แล้ว เช่น 1070.00"
                  value={inclusiveInputStr}
                  onChange={(e) => setInclusiveInputStr(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyInclusiveTotal}
                  className="min-h-[40px] rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  คำนวณถอด VAT 7%
                </button>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="inv-base"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  มูลค่าก่อน VAT (บาท) *
                </label>
                <input
                  id="inv-base"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0.00"
                  value={amountBeforeVatStr}
                  onChange={(e) => handleAmountBeforeVatChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="inv-vat"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  ภาษีมูลค่าเพิ่ม 7% (บาท)
                </label>
                <input
                  id="inv-vat"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={vatStr}
                  onChange={(e) => handleVatChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="inv-total"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  จำนวนเงินรวม (บาท)
                </label>
                <input
                  id="inv-total"
                  type="number"
                  step="0.01"
                  min="0"
                  readOnly
                  value={totalStr}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="inv-note" className="mb-1.5 block text-xs font-semibold text-slate-700">
              หมายเหตุ
            </label>
            <input
              id="inv-note"
              type="text"
              maxLength={300}
              placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? 'กำลังบันทึก...' : editingInvoice ? 'บันทึกการแก้ไข' : 'บันทึกใบกำกับภาษี'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
