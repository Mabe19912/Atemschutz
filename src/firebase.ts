import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

interface AppletFirebaseConfig extends FirebaseOptions {
  firestoreDatabaseId?: string;
}

const configModules = import.meta.glob<{ default: AppletFirebaseConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);

const fileConfig = Object.values(configModules)[0]?.default;

const envConfig: AppletFirebaseConfig | undefined =
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID
    ? {
        apiKey: String(import.meta.env.VITE_FIREBASE_API_KEY),
        authDomain: String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || ''),
        projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID),
        storageBucket: String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || ''),
        messagingSenderId: String(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || ''),
        appId: String(import.meta.env.VITE_FIREBASE_APP_ID || ''),
        firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID
          ? String(import.meta.env.VITE_FIREBASE_DATABASE_ID)
          : undefined,
      }
    : undefined;

const resolvedConfig: AppletFirebaseConfig | undefined =
  fileConfig && fileConfig.apiKey && fileConfig.projectId ? fileConfig : envConfig;

export const isFirebaseConfigured = Boolean(resolvedConfig);

const app = resolvedConfig ? initializeApp(resolvedConfig) : null;
export const db: Firestore = (
  app
    ? resolvedConfig?.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app)
    : null
) as unknown as Firestore;

export const auth: Auth | null = app ? getAuth(app) : null;
const googleProvider = app ? new GoogleAuthProvider() : null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!isFirebaseConfigured || !app) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

if (isFirebaseConfigured) {
  void testConnection();
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth || !googleProvider) {
    throw new Error(
      'Google Cloud-Sync ist auf diesem Server nicht aktiviert. Bitte nutze den RP-Login.'
    );
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}
