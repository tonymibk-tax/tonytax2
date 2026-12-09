export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

/**
 * ค่าคอนฟิก Firebase (ฟรี Spark Plan)
 *
 * วิธีตั้งค่า (เลือกอย่างใดอย่างหนึ่ง):
 * 1) แนะนำ: สร้างไฟล์ .env ที่ root ของโปรเจกต์ แล้วใส่ค่า VITE_FIREBASE_* ตามตัวอย่างใน .env.example
 * 2) หรือ: นำค่าจาก Firebase Console -> Project Settings -> Your apps (Web app) มาวางแทนค่าที่ขึ้นต้นด้วย "YOUR_" ด้านล่างนี้โดยตรง
 *
 * หมายเหตุ: ห้ามเปิดใช้บริการที่ต้องผูกบัตรเครดิต (ใช้เฉพาะ Authentication + Cloud Firestore เท่านั้น)
 */
const MANUAL_FIREBASE_CONFIG: FirebaseClientConfig = {
  apiKey: 'AIzaSyCHKmeI4nsEbqodR22MGo112-_cL71MlEs',
  authDomain: 'tonytax.firebaseapp.com',
  projectId: 'tonytax',
  storageBucket: 'tonytax.firebasestorage.app',
  messagingSenderId: '690493200347',
  appId: '1:690493200347:web:a5f965d6dd900b09a7b9fe',
};

function resolveEnvValue(envVal: unknown, fallbackVal: string): string {
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim();
  }
  return fallbackVal;
}

export const firebaseConfig: FirebaseClientConfig = {
  apiKey: resolveEnvValue(import.meta.env.VITE_FIREBASE_API_KEY, MANUAL_FIREBASE_CONFIG.apiKey),
  authDomain: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    MANUAL_FIREBASE_CONFIG.authDomain
  ),
  projectId: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    MANUAL_FIREBASE_CONFIG.projectId
  ),
  storageBucket: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    MANUAL_FIREBASE_CONFIG.storageBucket
  ),
  messagingSenderId: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    MANUAL_FIREBASE_CONFIG.messagingSenderId
  ),
  appId: resolveEnvValue(import.meta.env.VITE_FIREBASE_APP_ID, MANUAL_FIREBASE_CONFIG.appId),
};

export const useFirebaseEmulator =
  String(import.meta.env.VITE_USE_FIREBASE_EMULATOR || '').toLowerCase() === 'true';

function isPlaceholder(val: string): boolean {
  const trimmed = val.trim();
  return !trimmed || trimmed.startsWith('YOUR_') || trimmed.includes('MY_FIREBASE');
}

export function isFirebaseConfigured(): boolean {
  return (
    !isPlaceholder(firebaseConfig.apiKey) &&
    !isPlaceholder(firebaseConfig.authDomain) &&
    !isPlaceholder(firebaseConfig.projectId) &&
    !isPlaceholder(firebaseConfig.appId)
  );
}

export const FIREBASE_CONFIG_FIELD_NAMES = [
  'VITE_FIREBASE_API_KEY (apiKey)',
  'VITE_FIREBASE_AUTH_DOMAIN (authDomain)',
  'VITE_FIREBASE_PROJECT_ID (projectId)',
  'VITE_FIREBASE_STORAGE_BUCKET (storageBucket)',
  'VITE_FIREBASE_MESSAGING_SENDER_ID (messagingSenderId)',
  'VITE_FIREBASE_APP_ID (appId)',
] as const;
