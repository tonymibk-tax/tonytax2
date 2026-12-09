import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices, translateFirebaseError } from '../lib/firebase';
import {
  AppErrorInfo,
  BusinessProfile,
  InvoiceInput,
  InvoiceRecord,
} from '../types/invoice';
import { buildDuplicateKey, deterministicImportDocId, normalizeBranch, round2 } from '../utils/taxCalc';

function normalizeTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

function mapDocToInvoice(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): InvoiceRecord {
  return {
    id,
    type: data.type === 'sales' ? 'sales' : 'purchase',
    date: typeof data.date === 'string' ? data.date : '',
    invoiceNo: typeof data.invoiceNo === 'string' ? data.invoiceNo : '',
    partyName: typeof data.partyName === 'string' ? data.partyName : '',
    taxId: typeof data.taxId === 'string' ? data.taxId : '',
    branch: typeof data.branch === 'string' ? data.branch : 'สำนักงานใหญ่',
    amountBeforeVat: round2(Number(data.amountBeforeVat ?? 0)),
    vat: round2(Number(data.vat ?? 0)),
    total: round2(Number(data.total ?? 0)),
    note: typeof data.note === 'string' ? data.note : '',
    createdAt: normalizeTimestamp(data.createdAt),
    updatedAt: normalizeTimestamp(data.updatedAt),
    hasPendingWrites,
    localImportKey: typeof data.localImportKey === 'string' ? data.localImportKey : undefined,
  };
}

export interface SnapshotSyncMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeUserInvoices(
  uid: string,
  onData: (invoices: InvoiceRecord[], meta: SnapshotSyncMeta) => void,
  onError: (err: AppErrorInfo) => void
): () => void {
  const { db } = getFirebaseServices();
  if (!db) {
    onError({
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    });
    return () => {};
  }

  const colRef = collection(db, 'users', uid, 'invoices');
  const q = query(colRef, orderBy('date', 'desc'));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const records: InvoiceRecord[] = snapshot.docs.map((docSnap) =>
        mapDocToInvoice(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
          docSnap.metadata.hasPendingWrites
        )
      );
      onData(records, {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
    },
    (error) => {
      onError(translateFirebaseError(error, 'โหลดข้อมูลใบกำกับภาษี'));
    }
  );
}

export async function createUserInvoice(uid: string, input: InvoiceInput): Promise<string> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw {
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    } satisfies AppErrorInfo;
  }

  try {
    const colRef = collection(db, 'users', uid, 'invoices');
    const docRef = await addDoc(colRef, {
      type: input.type,
      date: input.date,
      invoiceNo: input.invoiceNo.trim(),
      partyName: input.partyName.trim(),
      taxId: input.taxId.replace(/\D/g, ''),
      branch: normalizeBranch(input.branch),
      amountBeforeVat: round2(input.amountBeforeVat),
      vat: round2(input.vat),
      total: round2(input.total),
      note: input.note.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    throw translateFirebaseError(err, 'บันทึกใบกำกับภาษี');
  }
}

export async function updateUserInvoice(
  uid: string,
  invoiceId: string,
  input: InvoiceInput
): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw {
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    } satisfies AppErrorInfo;
  }

  try {
    const docRef = doc(db, 'users', uid, 'invoices', invoiceId);
    await updateDoc(docRef, {
      type: input.type,
      date: input.date,
      invoiceNo: input.invoiceNo.trim(),
      partyName: input.partyName.trim(),
      taxId: input.taxId.replace(/\D/g, ''),
      branch: normalizeBranch(input.branch),
      amountBeforeVat: round2(input.amountBeforeVat),
      vat: round2(input.vat),
      total: round2(input.total),
      note: input.note.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw translateFirebaseError(err, 'แก้ไขใบกำกับภาษี');
  }
}

export async function deleteUserInvoice(uid: string, invoiceId: string): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw {
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    } satisfies AppErrorInfo;
  }

  try {
    const docRef = doc(db, 'users', uid, 'invoices', invoiceId);
    await deleteDoc(docRef);
  } catch (err) {
    throw translateFirebaseError(err, 'ลบใบกำกับภาษี');
  }
}

export interface BatchImportSummary {
  importedCount: number;
  skippedDuplicateCount: number;
  totalProcessed: number;
}

/**
 * Deduplicate-safe batch importer used for both one-time IndexedDB migration
 * and JSON backup restoration. Uses deterministic document IDs AND compares against
 * currently loaded Firestore records so pressing twice never creates duplicates.
 */
export async function importInvoicesBatchDeduplicated(
  uid: string,
  candidates: InvoiceInput[],
  existingInvoices: InvoiceRecord[],
  idPrefix: 'local' | 'restore'
): Promise<BatchImportSummary> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw {
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    } satisfies AppErrorInfo;
  }

  const existingKeys = new Set<string>(existingInvoices.map((inv) => buildDuplicateKey(inv)));
  const existingIds = new Set<string>(existingInvoices.map((inv) => inv.id));

  const toWrite: Array<{ docId: string; payload: InvoiceInput; dupKey: string }> = [];
  let skippedDuplicateCount = 0;

  for (const item of candidates) {
    const dupKey = buildDuplicateKey(item);
    const docId = deterministicImportDocId(item, idPrefix);

    if (existingKeys.has(dupKey) || existingIds.has(docId)) {
      skippedDuplicateCount += 1;
      continue;
    }

    existingKeys.add(dupKey);
    existingIds.add(docId);
    toWrite.push({ docId, payload: item, dupKey });
  }

  try {
    const CHUNK_SIZE = 450;
    for (let i = 0; i < toWrite.length; i += CHUNK_SIZE) {
      const chunk = toWrite.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const docRef = doc(db, 'users', uid, 'invoices', entry.docId);
        batch.set(docRef, {
          type: entry.payload.type,
          date: entry.payload.date,
          invoiceNo: entry.payload.invoiceNo.trim(),
          partyName: entry.payload.partyName.trim(),
          taxId: entry.payload.taxId.replace(/\D/g, ''),
          branch: normalizeBranch(entry.payload.branch),
          amountBeforeVat: round2(entry.payload.amountBeforeVat),
          vat: round2(entry.payload.vat),
          total: round2(entry.payload.total),
          note: entry.payload.note.trim(),
          localImportKey: entry.dupKey,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      importedCount: toWrite.length,
      skippedDuplicateCount,
      totalProcessed: candidates.length,
    };
  } catch (err) {
    throw translateFirebaseError(err, 'นำเข้าข้อมูลไปยัง Firestore');
  }
}

export function subscribeBusinessProfile(
  uid: string,
  onData: (profile: BusinessProfile) => void,
  onError: (err: AppErrorInfo) => void
): () => void {
  const { db } = getFirebaseServices();
  if (!db) return () => {};

  const docRef = doc(db, 'users', uid, 'settings', 'businessProfile');
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onData({
          companyName: '',
          taxId: '',
          branch: 'สำนักงานใหญ่',
          address: '',
        });
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        companyName: typeof d.companyName === 'string' ? d.companyName : '',
        taxId: typeof d.taxId === 'string' ? d.taxId : '',
        branch: typeof d.branch === 'string' ? d.branch : 'สำนักงานใหญ่',
        address: typeof d.address === 'string' ? d.address : '',
      });
    },
    (error) => {
      onError(translateFirebaseError(error, 'โหลดข้อมูลผู้ประกอบการ'));
    }
  );
}

export async function saveBusinessProfile(
  uid: string,
  profile: BusinessProfile
): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw {
      category: 'config',
      code: 'firestore/not-initialized',
      title: 'Firestore ยังไม่พร้อมใช้งาน',
      message: 'กรุณาตรวจสอบการตั้งค่า Firebase Config',
    } satisfies AppErrorInfo;
  }

  try {
    const docRef = doc(db, 'users', uid, 'settings', 'businessProfile');
    await setDoc(
      docRef,
      {
        companyName: profile.companyName.trim(),
        taxId: profile.taxId.replace(/\D/g, ''),
        branch: normalizeBranch(profile.branch),
        address: profile.address.trim(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    throw translateFirebaseError(err, 'บันทึกข้อมูลผู้ประกอบการ');
  }
}
