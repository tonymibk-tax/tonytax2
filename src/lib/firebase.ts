import { FirebaseApp, FirebaseError, getApps, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  Firestore,
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import {
  firebaseConfig,
  isFirebaseConfigured,
  useFirebaseEmulator,
} from '../config/firebaseConfig';
import { AppErrorInfo } from '../types/invoice';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;
let initErrorInfo: AppErrorInfo | null = null;
let emulatorsConnected = false;

function initFirebaseServices(): void {
  if (!isFirebaseConfigured() && !useFirebaseEmulator) {
    initErrorInfo = {
      category: 'config',
      code: 'firebase/not-configured',
      title: 'ยังไม่ได้ตั้งค่า Firebase',
      message:
        'กรุณานำค่าคอนฟิกจาก Firebase Console มาใส่ในไฟล์ .env (VITE_FIREBASE_*) หรือไฟล์ src/config/firebaseConfig.ts ก่อนเข้าสู่ระบบ',
    };
    return;
  }

  try {
    const existingApps = getApps();
    const effectiveConfig = useFirebaseEmulator && !isFirebaseConfigured()
      ? {
          apiKey: 'demo-emulator-api-key',
          authDomain: 'demo-vat-thai.firebaseapp.com',
          projectId: 'demo-vat-thai',
          storageBucket: 'demo-vat-thai.firebasestorage.app',
          messagingSenderId: '000000000000',
          appId: '1:000000000000:web:demo',
        }
      : firebaseConfig;

    appInstance = existingApps.length > 0 ? existingApps[0] : initializeApp(effectiveConfig);
    authInstance = getAuth(appInstance);
    authInstance.languageCode = 'th';

    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });

    // Enable Firestore offline persistence (multi-tab IndexedDB cache)
    try {
      dbInstance = initializeFirestore(appInstance, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      // Fallback if Firestore was already initialized (e.g. hot reload) or multi-tab is blocked
      try {
        dbInstance = initializeFirestore(appInstance, {
          localCache: persistentLocalCache({}),
        });
      } catch {
        dbInstance = getFirestore(appInstance);
      }
    }

    if (useFirebaseEmulator && !emulatorsConnected) {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
      emulatorsConnected = true;
    }

    initErrorInfo = null;
  } catch (err) {
    initErrorInfo = translateFirebaseError(err, 'เริ่มต้นการเชื่อมต่อ Firebase');
  }
}

initFirebaseServices();

export function getFirebaseServices(): {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  googleProvider: GoogleAuthProvider | null;
  initError: AppErrorInfo | null;
} {
  return {
    app: appInstance,
    auth: authInstance,
    db: dbInstance,
    googleProvider: googleProviderInstance,
    initError: initErrorInfo,
  };
}

export function translateFirebaseError(error: unknown, contextLabel = 'ดำเนินการ'): AppErrorInfo {
  const code =
    error instanceof FirebaseError
      ? error.code
      : typeof (error as { code?: unknown })?.code === 'string'
        ? String((error as { code: string }).code)
        : 'unknown';

  const rawMessage = error instanceof Error ? error.message : String(error);

  // Auth errors
  if (code === 'auth/popup-closed-by-user') {
    return {
      category: 'auth',
      code,
      title: 'ยกเลิกการเข้าสู่ระบบ',
      message: 'คุณปิดหน้าต่างเข้าสู่ระบบด้วย Google ก่อนดำเนินการเสร็จสิ้น กรุณากดปุ่มเข้าสู่ระบบใหม่อีกครั้ง',
      detail: rawMessage,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      category: 'auth',
      code,
      title: 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป',
      message: 'กรุณาอนุญาตให้แสดงป๊อปอัป (Pop-up) สำหรับเว็บไซต์นี้ แล้วกดเข้าสู่ระบบด้วย Google อีกครั้ง',
      detail: rawMessage,
    };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      category: 'auth',
      code,
      title: 'โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase',
      message:
        'กรุณาเพิ่มโดเมนของเว็บนี้ลงใน Firebase Console -> Authentication -> Settings -> Authorized domains',
      detail: rawMessage,
    };
  }
  if (code === 'auth/cancelled-popup-request') {
    return {
      category: 'auth',
      code,
      title: 'มีคำขอเข้าสู่ระบบซ้อนกัน',
      message: 'กรุณารอสักครู่แล้วกดเข้าสู่ระบบด้วย Google เพียงครั้งเดียว',
      detail: rawMessage,
    };
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return {
      category: 'config',
      code,
      title: 'ค่าคอนฟิก Firebase ไม่ถูกต้องหรือยังไม่ได้เปิด Google Sign-In',
      message:
        'กรุณาตรวจสอบค่า API Key / Auth Domain และตรวจสอบว่าได้เปิดใช้งาน Google Sign-In ใน Firebase Console แล้ว',
      detail: rawMessage,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      category: 'network',
      code,
      title: 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้',
      message: 'การเข้าสู่ระบบล้มเหลวเนื่องจากปัญหาเครือข่าย กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่',
      detail: rawMessage,
    };
  }

  // Firestore permission & network errors
  if (code === 'permission-denied' || rawMessage.toLowerCase().includes('missing or insufficient permissions')) {
    return {
      category: 'permission',
      code: code === 'unknown' ? 'permission-denied' : code,
      title: 'ไม่มีสิทธิ์เข้าถึงข้อมูล (Permission Denied)',
      message:
        'Firestore ปฏิเสธการเข้าถึงข้อมูล กรุณาตรวจสอบว่าคุณได้เข้าสู่ระบบด้วยบัญชีที่ถูกต้อง และตั้งค่า Firestore Security Rules ใน Firebase Console เรียบร้อยแล้ว',
      detail: rawMessage,
    };
  }
  if (code === 'unauthenticated') {
    return {
      category: 'auth',
      code,
      title: 'เซสชันการเข้าสู่ระบบหมดอายุ',
      message: 'กรุณาเข้าสู่ระบบด้วย Google ใหม่อีกครั้งเพื่อเข้าถึงข้อมูลของคุณ',
      detail: rawMessage,
    };
  }
  if (
    code === 'unavailable' ||
    rawMessage.toLowerCase().includes('network') ||
    rawMessage.toLowerCase().includes('offline')
  ) {
    return {
      category: 'network',
      code: code === 'unknown' ? 'unavailable' : code,
      title: 'ปัญหาการเชื่อมต่อเครือข่ายหรือเซิร์ฟเวอร์',
      message:
        'ขณะนี้ไม่สามารถติดต่อเซิร์ฟเวอร์ Firestore ได้ หากคุณแก้ไขข้อมูล ระบบจะเก็บไว้ในเครื่องและซิงค์ให้อัตโนมัติเมื่อกลับมาออนไลน์',
      detail: rawMessage,
    };
  }
  if (code === 'failed-precondition') {
    return {
      category: 'network',
      code,
      title: 'ไม่สามารถใช้งานแคชออฟไลน์พร้อมกันหลายแท็บได้เต็มรูปแบบ',
      message: 'กรุณาลองรีเฟรชหน้าเว็บหรือปิดแท็บอื่นที่เปิดแอปนี้ค้างไว้',
      detail: rawMessage,
    };
  }
  if (code === 'resource-exhausted') {
    return {
      category: 'network',
      code,
      title: 'ใช้งานเกินโควต้าฟรีประจำวัน (Spark Plan)',
      message: 'โควต้าการอ่าน/เขียนข้อมูลฟรีของ Firestore ประจำวันเต็มแล้ว โควต้าจะรีเซ็ตในวันถัดไป',
      detail: rawMessage,
    };
  }

  return {
    category: code.startsWith('auth/') ? 'auth' : 'unknown',
    code,
    title: `เกิดข้อผิดพลาดระหว่าง${contextLabel}`,
    message: rawMessage || 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่อีกครั้ง',
    detail: rawMessage,
  };
}
