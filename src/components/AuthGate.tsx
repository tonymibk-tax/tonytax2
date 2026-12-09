import React, { useState } from 'react';
import { Check, Copy, FileSpreadsheet, Lock, LogIn, ShieldCheck, X } from 'lucide-react';
import { FIREBASE_CONFIG_FIELD_NAMES, isFirebaseConfigured, useFirebaseEmulator } from '../config/firebaseConfig';
import { AppErrorInfo } from '../types/invoice';
import { ErrorAlert } from './ErrorAlert';

const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}`;

interface AuthGateProps {
  loading: boolean;
  signingIn: boolean;
  error: AppErrorInfo | null;
  onGoogleSignIn: (mode?: 'redirect' | 'popup') => void;
  onDismissError: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  loading,
  signingIn,
  error,
  onGoogleSignIn,
  onDismissError,
}) => {
  const configured = isFirebaseConfigured() || useFirebaseEmulator;
  const [copiedRules, setCopiedRules] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [showDomainBox, setShowDomainBox] = useState(true);
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(FIRESTORE_RULES_SNIPPET);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyDomain = async () => {
    if (!currentHostname) return;
    try {
      await navigator.clipboard.writeText(currentHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:py-14">
      <div className="mx-auto max-w-2xl">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                ระบบบันทึกภาษีซื้อ-ภาษีขาย (VAT 7%)
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                จัดทำรายงานภาษีตามรูปแบบกรมสรรพากร · ซิงค์ข้อมูลส่วนตัวผ่าน Firebase ฟรี (Spark Plan)
              </p>
            </div>
          </div>

          <hr className="my-6 border-slate-200" />

          {error && (
            <div className="mb-6">
              <ErrorAlert error={error} onDismiss={onDismissError} />
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-600">
              กำลังตรวจสอบสถานะการเข้าสู่ระบบ...
            </div>
          ) : !configured ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="font-semibold">
                  ขั้นตอนก่อนเริ่มใช้งาน: กรุณาใส่ค่าคอนฟิก Firebase ของคุณก่อน
                </div>
                <p className="mt-1 leading-relaxed">
                  เพื่อความปลอดภัยและไม่ให้เขียนข้อมูลลงฐานข้อมูลจริงโดยไม่ตั้งใจ ระบบจะยังไม่แสดงข้อมูลจนกว่าคุณจะใส่ค่าคอนฟิกโปรเจกต์
                  Firebase (ฟรี Spark Plan) ของคุณเอง
                </p>
              </div>

              <div className="space-y-3 text-sm text-slate-700">
                <h2 className="font-semibold text-slate-900">ตำแหน่งที่ต้องนำค่าคอนฟิกมาวาง:</h2>
                <p>
                  สร้างไฟล์ <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">.env</code> ที่โฟลเดอร์หลัก
                  (อ้างอิงจาก <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">.env.example</code>) หรือใส่ค่าลงในไฟล์{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">src/config/firebaseConfig.ts</code> โดยมี 6 ค่าดังนี้:
                </p>
                <ul className="list-disc space-y-1 pl-5 font-mono text-xs text-slate-700">
                  {FIREBASE_CONFIG_FIELD_NAMES.map((field) => (
                    <li key={field}>{field}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Firestore Security Rules (คัดลอกไปวางใน Firebase Console)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyRules}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {copiedRules ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedRules ? 'คัดลอกแล้ว' : 'คัดลอก Rules'}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs text-slate-100">
                  {FIRESTORE_RULES_SNIPPET}
                </pre>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Lock className="h-4 w-4 text-slate-700" />
                    <span>ข้อมูลส่วนตัวแยกตามบัญชี</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    ต้องเข้าสู่ระบบด้วย Google ก่อนจึงจะดูและแก้ไขใบกำกับภาษีของคุณได้
                    ผู้ใช้แต่ละคนเห็นได้เฉพาะข้อมูลของตนเองเท่านั้น
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-slate-700" />
                    <span>ใช้งานได้แม้อินเทอร์เน็ตสะดุด</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">
                    เปิดใช้งาน Offline Persistence บน Firestore บันทึกรายการในเครื่องได้ทันที
                    และซิงค์ขึ้นคลาวด์อัตโนมัติเมื่อกลับมาออนไลน์
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => onGoogleSignIn('redirect')}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {signingIn ? 'กำลังเปลี่ยนหน้าไปเข้าสู่ระบบ Google...' : 'เข้าสู่ระบบด้วย Google เพื่อเริ่มใช้งาน'}
                </button>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => onGoogleSignIn('popup')}
                  className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  หรือเข้าสู่ระบบแบบหน้าต่าง Pop-up (แนะนำเมื่อเปิดใน iframe)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showDomainBox && currentHostname && (
        <aside
          aria-label="โดเมนสำหรับตั้งค่า Firebase Authorized domains"
          className="no-print fixed right-4 bottom-4 z-50 max-w-xs rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-300">
                คัดลอกค่านี้ไปใส่ Authorized domains:
              </div>
              <div className="mt-1 break-all font-mono font-semibold text-emerald-400">
                {currentHostname}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDomainBox(false)}
              aria-label="ปิดกล่องแสดงโดเมน"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyDomain}
            className="mt-2 inline-flex items-center gap-1.5 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
          >
            {copiedDomain ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedDomain ? 'คัดลอกโดเมนแล้ว' : 'คัดลอกโดเมน'}
          </button>
        </aside>
      )}
    </div>
  );
};
