import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  DatabaseBackup,
  Download,
  HardDriveUpload,
  Upload,
  X,
} from 'lucide-react';
import {
  BatchImportSummary,
  importInvoicesBatchDeduplicated,
  saveBusinessProfile,
} from '../services/firestoreInvoices';
import { LocalDataScanResult, scanLocalIndexedDbInvoices } from '../services/localIndexedDb';
import { AppErrorInfo, BusinessProfile, InvoiceRecord } from '../types/invoice';
import {
  ParsedBackupResult,
  exportBackupToJsonFile,
  parseAndValidateBackupJson,
} from '../utils/exportReports';
import { buildDuplicateKey } from '../utils/taxCalc';

const FIRESTORE_RULES_TEXT = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}`;

interface DataManagementModalProps {
  open: boolean;
  uid: string;
  invoices: InvoiceRecord[];
  businessProfile: BusinessProfile;
  onClose: () => void;
  onError: (err: AppErrorInfo) => void;
  onSuccess: (msg: string) => void;
}

export const DataManagementModal: React.FC<DataManagementModalProps> = ({
  open,
  uid,
  invoices,
  businessProfile,
  onClose,
  onError,
  onSuccess,
}) => {
  const [localScan, setLocalScan] = useState<LocalDataScanResult | null>(null);
  const [scanningLocal, setScanningLocal] = useState(false);
  const [importingLocal, setImportingLocal] = useState(false);
  const [localImportResult, setLocalImportResult] = useState<BatchImportSummary | null>(null);

  const [restorePreview, setRestorePreview] = useState<ParsedBackupResult | null>(null);
  const [restoreFileName, setRestoreFileName] = useState<string>('');
  const [restoreNewCount, setRestoreNewCount] = useState<number>(0);
  const [restoringJson, setRestoringJson] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const localDoneKey = `vat_local_imported_${uid}`;
  const [alreadyImportedBefore, setAlreadyImportedBefore] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLocalImportResult(null);
    setRestorePreview(null);
    setRestoreFileName('');
    try {
      setAlreadyImportedBefore(localStorage.getItem(localDoneKey) === '1');
    } catch {
      setAlreadyImportedBefore(false);
    }

    let cancelled = false;
    setScanningLocal(true);
    scanLocalIndexedDbInvoices()
      .then((res) => {
        if (!cancelled) setLocalScan(res);
      })
      .finally(() => {
        if (!cancelled) setScanningLocal(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, localDoneKey]);

  if (!open) return null;

  const handleImportLocal = async () => {
    setImportingLocal(true);
    try {
      const scanResult = localScan ?? (await scanLocalIndexedDbInvoices());
      if (scanResult.records.length === 0) {
        onSuccess('ไม่พบข้อมูลใบกำกับภาษีเดิมใน IndexedDB ของเบราว์เซอร์นี้');
        return;
      }

      const summary = await importInvoicesBatchDeduplicated(
        uid,
        scanResult.records,
        invoices,
        'local'
      );
      setLocalImportResult(summary);
      try {
        localStorage.setItem(localDoneKey, '1');
        setAlreadyImportedBefore(true);
      } catch {
        // ignore storage restrictions
      }
      onSuccess(
        `นำเข้าข้อมูลจากเครื่องสำเร็จ: เพิ่มใหม่ ${summary.importedCount} รายการ (ข้ามรายการซ้ำ ${summary.skippedDuplicateCount} รายการ, ข้อมูลเดิมในเครื่องยังคงอยู่)`
      );
    } catch (err) {
      onError(err as AppErrorInfo);
    } finally {
      setImportingLocal(false);
    }
  };

  const handleBackupDownload = () => {
    try {
      exportBackupToJsonFile(invoices, businessProfile);
      onSuccess(`สำรองข้อมูลจำนวน ${invoices.length} รายการเป็นไฟล์ JSON เรียบร้อยแล้ว`);
    } catch (err) {
      onError({
        category: 'unknown',
        code: 'backup/export-failed',
        title: 'สำรองข้อมูลไม่สำเร็จ',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupJson(text);
      const existingKeys = new Set(invoices.map((i) => buildDuplicateKey(i)));
      let newItems = 0;
      for (const item of parsed.invoices) {
        if (!existingKeys.has(buildDuplicateKey(item))) {
          newItems += 1;
        }
      }
      setRestorePreview(parsed);
      setRestoreFileName(file.name);
      setRestoreNewCount(newItems);
    } catch (err) {
      setRestorePreview(null);
      setRestoreFileName('');
      onError({
        category: 'validation',
        code: 'backup/invalid-json',
        title: 'ไฟล์สำรองข้อมูลไม่ถูกต้อง',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview) return;
    setRestoringJson(true);
    try {
      const summary = await importInvoicesBatchDeduplicated(
        uid,
        restorePreview.invoices,
        invoices,
        'restore'
      );
      if (restorePreview.businessProfile && restorePreview.businessProfile.companyName) {
        await saveBusinessProfile(uid, restorePreview.businessProfile);
      }
      setRestorePreview(null);
      setRestoreFileName('');
      onSuccess(
        `กู้คืนข้อมูลจากไฟล์ JSON สำเร็จ: เพิ่มใหม่ ${summary.importedCount} รายการ (ข้ามรายการซ้ำ ${summary.skippedDuplicateCount} รายการ)`
      );
    } catch (err) {
      onError(err as AppErrorInfo);
    } finally {
      setRestoringJson(false);
    }
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(FIRESTORE_RULES_TEXT);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-mgmt-title"
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 sm:max-w-2xl sm:rounded-xl sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h2 id="data-mgmt-title" className="text-lg font-bold text-slate-900">
            จัดการข้อมูล · นำเข้าและสำรองข้อมูล (Backup / Restore)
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

        <div className="mt-5 space-y-5">
          {/* 1. One-time Local IndexedDB Import */}
          <section className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <HardDriveUpload className="h-4 w-4 text-slate-700" />
                  นำเข้าข้อมูลเดิมจากเครื่อง (IndexedDB)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  คัดลอกรายการใบกำกับภาษีที่เคยบันทึกไว้ใน IndexedDB ของเบราว์เซอร์นี้ขึ้นสู่ Firestore
                  โดย<strong>ไม่ลบข้อมูลเดิมในเครื่อง</strong> และป้องกันการสร้างข้อมูลซ้ำให้อัตโนมัติแม้กดซ้ำ
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="text-xs text-slate-600">
                {scanningLocal
                  ? 'กำลังตรวจสอบข้อมูลใน IndexedDB...'
                  : localScan && localScan.records.length > 0
                    ? `พบข้อมูลในเครื่องทั้งหมด ${localScan.records.length} รายการ`
                    : 'ไม่พบข้อมูลเดิมใน IndexedDB ของเบราว์เซอร์นี้'}
                {alreadyImportedBefore && ' · เคยนำเข้าแล้ว'}
              </div>

              <button
                type="button"
                disabled={scanningLocal || importingLocal || !localScan || localScan.records.length === 0}
                onClick={handleImportLocal}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <HardDriveUpload className="h-4 w-4" />
                {importingLocal ? 'กำลังนำเข้า...' : 'นำเข้าข้อมูลเดิมจากเครื่อง'}
              </button>
            </div>

            {localImportResult && (
              <div className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                ผลลัพธ์: เพิ่มใหม่ {localImportResult.importedCount} รายการ · ข้ามรายการที่มีอยู่แล้ว{' '}
                {localImportResult.skippedDuplicateCount} รายการ
              </div>
            )}
          </section>

          {/* 2. Backup & Restore JSON */}
          <section className="rounded-lg border border-slate-200 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <DatabaseBackup className="h-4 w-4 text-slate-700" />
              สำรองข้อมูล (JSON) และกู้คืนข้อมูลจากไฟล์
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              ดาวน์โหลดข้อมูลทั้งหมดบน Firestore เก็บเป็นไฟล์ JSON ไว้ที่เครื่อง หรือเลือกไฟล์สำรองเดิมเพื่อกู้คืนกลับเข้าสู่บัญชีของคุณ
            </p>

            <div className="mt-3 flex flex-wrap gap-2.5 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleBackupDownload}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                สำรองข้อมูลทั้งหมดเป็น JSON ({invoices.length} รายการ)
              </button>

              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                เลือกไฟล์ JSON เพื่อกู้คืน
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {restorePreview && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="font-semibold text-slate-900">
                  ตรวจสอบไฟล์: {restoreFileName}
                </div>
                <div className="mt-1 text-slate-700">
                  พบทั้งหมด {restorePreview.invoices.length} รายการ · เป็นรายการใหม่{' '}
                  <span className="font-bold text-emerald-700">{restoreNewCount}</span> รายการ · ซ้ำกับที่มีอยู่{' '}
                  {restorePreview.invoices.length - restoreNewCount} รายการ
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={restoringJson}
                    onClick={handleConfirmRestore}
                    className="min-h-[38px] rounded-md bg-slate-900 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {restoringJson ? 'กำลังกู้คืน...' : 'ยืนยันนำเข้าข้อมูลจากไฟล์'}
                  </button>
                  <button
                    type="button"
                    disabled={restoringJson}
                    onClick={() => {
                      setRestorePreview(null);
                      setRestoreFileName('');
                    }}
                    className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 3. Firestore Security Rules Reference */}
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Firestore Security Rules (สำหรับวางใน Firebase Console)
              </span>
              <button
                type="button"
                onClick={handleCopyRules}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {copiedRules ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedRules ? 'คัดลอกแล้ว' : 'คัดลอก Rules'}
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs text-slate-100">
              {FIRESTORE_RULES_TEXT}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
