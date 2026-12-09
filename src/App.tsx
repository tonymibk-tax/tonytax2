import React, { useEffect, useMemo, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  CloudOff,
  DatabaseBackup,
  LogOut,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DataManagementModal } from './components/DataManagementModal';
import { ErrorAlert } from './components/ErrorAlert';
import { InvoiceFormModal } from './components/InvoiceFormModal';
import { InvoiceTable } from './components/InvoiceTable';
import { TaxReportView } from './components/TaxReportView';
import { getFirebaseServices, translateFirebaseError } from './lib/firebase';
import {
  SnapshotSyncMeta,
  createUserInvoice,
  deleteUserInvoice,
  saveBusinessProfile,
  subscribeBusinessProfile,
  subscribeUserInvoices,
  updateUserInvoice,
} from './services/firestoreInvoices';
import {
  AppErrorInfo,
  BusinessProfile,
  InvoiceInput,
  InvoiceRecord,
  InvoiceType,
} from './types/invoice';
import { THAI_MONTHS, formatTaxPeriodThai, parseIsoDateParts, toBEYear } from './utils/dateBE';
import {
  filterInvoicesByPeriodAndSearch,
  formatBaht,
  summarizeInvoices,
} from './utils/taxCalc';

type AppTab = 'all' | 'purchase' | 'sales' | 'report';

export default function App() {
  const { auth, googleProvider, initError } = useMemo(() => getFirebaseServices(), []);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<AppErrorInfo | null>(initError);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [syncMeta, setSyncMeta] = useState<SnapshotSyncMeta>({
    fromCache: false,
    hasPendingWrites: false,
  });
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>({
    companyName: '',
    taxId: '',
    branch: 'สำนักงานใหญ่',
    address: '',
  });

  const [activeTab, setActiveTab] = useState<AppTab>('all');
  const now = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(now.getMonth() + 1);
  const [selectedYearCE, setSelectedYearCE] = useState<number>(now.getFullYear());
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [appError, setAppError] = useState<AppErrorInfo | null>(null);
  const [successMsg, setSuccessMsg] = useState<string>('');

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [savingInvoice, setSavingInvoice] = useState<boolean>(false);

  const [deleteTarget, setDeleteTarget] = useState<InvoiceRecord | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const [dataModalOpen, setDataModalOpen] = useState<boolean>(false);

  // Monitor browser network state
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auth listener + handle Google signInWithRedirect result on page load
  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    getRedirectResult(auth)
      .then((result) => {
        if (!cancelled && result?.user) {
          setUser(result.user);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(translateFirebaseError(err, 'รับผลลัพธ์การเข้าสู่ระบบด้วย Google'));
        }
      });

    const unsub = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        setUser(firebaseUser);
        setAuthLoading(false);
        if (!firebaseUser) {
          setInvoices([]);
          setDataLoading(false);
        }
      },
      (err) => {
        setAuthError(translateFirebaseError(err, 'ตรวจสอบการเข้าสู่ระบบ'));
        setAuthLoading(false);
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [auth]);

  // Firestore real-time subscriptions (strictly gated on signed-in user)
  useEffect(() => {
    if (!user) return;
    setDataLoading(true);
    setAppError(null);

    const unsubInvoices = subscribeUserInvoices(
      user.uid,
      (records, meta) => {
        setInvoices(records);
        setSyncMeta(meta);
        setDataLoading(false);
      },
      (err) => {
        setAppError(err);
        setDataLoading(false);
      }
    );

    const unsubProfile = subscribeBusinessProfile(
      user.uid,
      (profile) => setBusinessProfile(profile),
      (err) => setAppError(err)
    );

    return () => {
      unsubInvoices();
      unsubProfile();
    };
  }, [user]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => {
      setSuccessMsg((cur) => (cur === msg ? '' : cur));
    }, 5000);
  };

  const handleGoogleSignIn = async (mode: 'redirect' | 'popup' = 'redirect') => {
    if (!auth || !googleProvider) {
      setAuthError(
        initError ?? {
          category: 'config',
          code: 'firebase/not-configured',
          title: 'ยังไม่ได้ตั้งค่า Firebase',
          message: 'กรุณาตั้งค่าคอนฟิก Firebase ก่อนเข้าสู่ระบบ',
        }
      );
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      if (mode === 'redirect') {
        await signInWithRedirect(auth, googleProvider);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      setAuthError(translateFirebaseError(err, 'เข้าสู่ระบบด้วย Google'));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      setAppError(null);
      setSuccessMsg('');
    } catch (err) {
      setAppError(translateFirebaseError(err, 'ออกจากระบบ'));
    }
  };

  // Available CE years in user's data + current/adjacent years
  const availableYearsCE = useMemo(() => {
    const years = new Set<number>([
      now.getFullYear() - 2,
      now.getFullYear() - 1,
      now.getFullYear(),
      now.getFullYear() + 1,
    ]);
    for (const inv of invoices) {
      const p = parseIsoDateParts(inv.date);
      if (p) years.add(p.year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [invoices, now]);

  // Period-filtered invoices (before tab type filter) for monthly summary
  const periodInvoices = useMemo(
    () =>
      filterInvoicesByPeriodAndSearch(invoices, {
        month: selectedMonth,
        yearCE: selectedYearCE,
        type: 'all',
        search: searchQuery,
      }),
    [invoices, selectedMonth, selectedYearCE, searchQuery]
  );

  // Invoices shown in the active list tab
  const visibleInvoices = useMemo(() => {
    if (activeTab === 'purchase' || activeTab === 'sales') {
      return periodInvoices.filter((inv) => inv.type === activeTab);
    }
    return periodInvoices;
  }, [periodInvoices, activeTab]);

  const summary = useMemo(() => summarizeInvoices(periodInvoices), [periodInvoices]);

  const defaultModalType: InvoiceType = activeTab === 'sales' ? 'sales' : 'purchase';

  const handleOpenAddModal = () => {
    setEditingInvoice(null);
    setFormOpen(true);
  };

  const handleOpenEditModal = (inv: InvoiceRecord) => {
    setEditingInvoice(inv);
    setFormOpen(true);
  };

  const handleFormSubmit = async (input: InvoiceInput) => {
    if (!user) return;
    setSavingInvoice(true);
    setAppError(null);
    try {
      if (editingInvoice) {
        await updateUserInvoice(user.uid, editingInvoice.id, input);
        showSuccess(`แก้ไขใบกำกับภาษีเลขที่ ${input.invoiceNo} เรียบร้อยแล้ว`);
      } else {
        await createUserInvoice(user.uid, input);
        showSuccess(`บันทึกใบกำกับภาษีเลขที่ ${input.invoiceNo} เรียบร้อยแล้ว`);
      }
      setFormOpen(false);
      setEditingInvoice(null);
    } catch (err) {
      setAppError(err as AppErrorInfo);
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    setAppError(null);
    try {
      await deleteUserInvoice(user.uid, deleteTarget.id);
      showSuccess(`ลบใบกำกับภาษีเลขที่ ${deleteTarget.invoiceNo} แล้ว`);
      setDeleteTarget(null);
    } catch (err) {
      setAppError(err as AppErrorInfo);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveBusinessProfile = async (profile: BusinessProfile) => {
    if (!user) return;
    setAppError(null);
    try {
      await saveBusinessProfile(user.uid, profile);
    } catch (err) {
      const translated = err as AppErrorInfo;
      setAppError(translated);
      throw translated;
    }
  };

  // Gate everything behind Google Sign-In
  if (authLoading || !user) {
    return (
      <AuthGate
        loading={authLoading}
        signingIn={signingIn}
        error={authError}
        onGoogleSignIn={handleGoogleSignIn}
        onDismissError={() => setAuthError(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar (3-zone contract, hidden on print) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-8">
          {/* Zone 1: Brand wordmark */}
          <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-lg">
            ภาษีซื้อ-ภาษีขาย
          </div>

          {/* Zone 2: Desktop navigation links */}
          <nav
            aria-label="เมนูหลัก"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
          >
            {(
              [
                ['all', 'รายการทั้งหมด'],
                ['purchase', 'ภาษีซื้อ'],
                ['sales', 'ภาษีขาย'],
                ['report', 'รายงาน & ส่งออก'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === key
                    ? 'border-b-2 border-slate-900 font-semibold text-slate-900'
                    : 'hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary action + Data/Account controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDataModalOpen(true)}
              title="นำเข้าข้อมูลจากเครื่องและสำรองข้อมูล JSON"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <DatabaseBackup className="h-4 w-4" />
              <span className="hidden sm:inline">นำเข้า / สำรองข้อมูล</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>เพิ่มรายการ</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={`ออกจากระบบ (${user.email || user.displayName || ''})`}
              aria-label="ออกจากระบบ"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden lg:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Navigation */}
        <div className="flex border-t border-slate-200 bg-white px-2 md:hidden overflow-x-auto">
          {(
            [
              ['all', 'ทั้งหมด'],
              ['purchase', 'ภาษีซื้อ'],
              ['sales', 'ภาษีขาย'],
              ['report', 'รายงาน'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`min-h-[42px] flex-1 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === key
                  ? 'border-b-2 border-slate-900 text-slate-900'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* Real Offline / Syncing Banner (only shown when offline or pending writes exist) */}
        {(!isOnline || syncMeta.hasPendingWrites) && (
          <div className="no-print flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            {!isOnline ? (
              <>
                <CloudOff className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  <strong>โหมดออฟไลน์:</strong> คุณยังสามารถบันทึกและแก้ไขใบกำกับภาษีได้ตามปกติ
                  ระบบจะซิงค์ข้อมูลขึ้น Firebase อัตโนมัติทันทีที่เชื่อมต่ออินเทอร์เน็ตได้
                </span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-amber-700" />
                <span>กำลังซิงค์ข้อมูลที่บันทึกไว้ระหว่างออฟไลน์ขึ้น Firebase...</span>
              </>
            )}
          </div>
        )}

        {/* Error & Success Feedback */}
        {appError && (
          <div className="no-print">
            <ErrorAlert error={appError} onDismiss={() => setAppError(null)} />
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="no-print flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
          >
            <span>{successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg('')}
              className="ml-3 text-xs underline hover:no-underline"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Account Context & Period Filter Toolbar */}
        <section className="no-print rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                {user.displayName || 'ผู้ใช้งาน'}
              </span>
              {user.email && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{user.email}</span>
                </>
              )}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{formatTaxPeriodThai(selectedMonth, selectedYearCE)}</span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:flex lg:items-center">
              <div className="relative flex-1 lg:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="ค้นหาเลขที่ใบกำกับ ชื่อ เลขผู้เสียภาษี..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <select
                aria-label="เลือกเดือนภาษี"
                value={selectedMonth}
                onChange={(e) =>
                  setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="all">ทุกเดือน (ทั้งปี)</option>
                {THAI_MONTHS.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>

              <select
                aria-label="เลือกปี พ.ศ."
                value={selectedYearCE}
                onChange={(e) => setSelectedYearCE(Number(e.target.value))}
                className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              >
                {availableYearsCE.map((yCE) => (
                  <option key={yCE} value={yCE}>
                    พ.ศ. {toBEYear(yCE)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Monthly Summary KPI Strip */}
        <section className="no-print grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">
              ภาษีซื้อ (Input VAT) · {summary.purchaseCount} รายการ
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-800 tabular-nums">
              {formatBaht(summary.purchaseVat)}{' '}
              <span className="text-sm font-normal text-slate-500">บาท</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600 tabular-nums">
              <span>ฐานภาษีก่อน VAT</span>
              <span className="font-mono font-medium text-slate-900">
                {formatBaht(summary.purchaseBeforeVat)} บาท
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">
              ภาษีขาย (Output VAT) · {summary.salesCount} รายการ
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-blue-800 tabular-nums">
              {formatBaht(summary.salesVat)}{' '}
              <span className="text-sm font-normal text-slate-500">บาท</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600 tabular-nums">
              <span>ฐานภาษีก่อน VAT</span>
              <span className="font-mono font-medium text-slate-900">
                {formatBaht(summary.salesBeforeVat)} บาท
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">
              สรุปภาษีสุทธิ (ภ.พ.30) ·{' '}
              <span
                className={`font-semibold ${
                  summary.netVat > 0
                    ? 'text-red-700'
                    : summary.netVat < 0
                      ? 'text-emerald-700'
                      : 'text-slate-700'
                }`}
              >
                {summary.netVat > 0
                  ? 'ภาษีที่ต้องชำระเพิ่ม'
                  : summary.netVat < 0
                    ? 'ภาษีชำระเกินยกไป'
                    : 'เท่ากันพอดี'}
              </span>
            </div>
            <div
              className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                summary.netVat > 0
                  ? 'text-red-700'
                  : summary.netVat < 0
                    ? 'text-emerald-800'
                    : 'text-slate-900'
              }`}
            >
              {formatBaht(Math.abs(summary.netVat))}{' '}
              <span className="text-sm font-normal text-slate-500">บาท</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600 tabular-nums">
              <span>ภาษีขาย − ภาษีซื้อ</span>
              <span className="font-mono font-medium text-slate-900">
                {formatBaht(summary.salesVat)} − {formatBaht(summary.purchaseVat)}
              </span>
            </div>
          </div>
        </section>

        {/* Active View Content */}
        {activeTab === 'report' ? (
          <TaxReportView
            invoices={periodInvoices}
            month={selectedMonth}
            yearCE={selectedYearCE}
            businessProfile={businessProfile}
            onSaveProfile={handleSaveBusinessProfile}
            onNotifyError={(title, message) =>
              setAppError({ category: 'unknown', code: 'export/failed', title, message })
            }
            onNotifySuccess={showSuccess}
          />
        ) : (
          <InvoiceTable
            invoices={visibleInvoices}
            loading={dataLoading}
            onEdit={handleOpenEditModal}
            onDelete={(inv) => setDeleteTarget(inv)}
            onAddNew={handleOpenAddModal}
          />
        )}
      </main>

      {/* Modals */}
      <InvoiceFormModal
        open={formOpen}
        editingInvoice={editingInvoice}
        defaultType={defaultModalType}
        busy={savingInvoice}
        onClose={() => {
          setFormOpen(false);
          setEditingInvoice(null);
        }}
        onSubmit={handleFormSubmit}
      />

      <DataManagementModal
        open={dataModalOpen}
        uid={user.uid}
        invoices={invoices}
        businessProfile={businessProfile}
        onClose={() => setDataModalOpen(false)}
        onError={(err) => setAppError(err)}
        onSuccess={showSuccess}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบใบกำกับภาษี"
        description={
          deleteTarget
            ? `คุณต้องการลบใบกำกับภาษีเลขที่ "${deleteTarget.invoiceNo}" (${deleteTarget.partyName}) จำนวนเงิน ${formatBaht(deleteTarget.total)} บาท ใช่หรือไม่? การลบไม่สามารถกู้คืนได้`
            : ''
        }
        confirmLabel="ลบรายการ"
        cancelLabel="ยกเลิก"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
