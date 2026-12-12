import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

export const ADMIN_EMAIL = "juanaraujo00@gmail.com";
export const ADMIN_EMAILS = [
  "juanaraujo00@gmail.com",
  "juanaraujo00@googlemail.com",
];

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

export interface AcronymCloudSettings {
  presetKeyword: string;
  maskedText: string;
}

const ACRONYM_DOC_PATH = "app_settings/acronym";

export function isAuthorizedAdmin(user: User | null): boolean {
  const email = user?.email?.toLowerCase() || "";
  return Boolean(
    user &&
      ADMIN_EMAILS.includes(email) &&
      user.emailVerified
  );
}

export async function signInAdminWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: any) {
    if (
      (err?.code === "auth/popup-blocked" ||
        err?.code === "auth/operation-not-supported-in-this-environment") &&
      typeof window !== "undefined" &&
      window.self === window.top
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signInAdminWithRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function completeRedirectSignIn(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user || null;
  } catch (err) {
    console.warn("Redirect sign-in check error:", err);
    return null;
  }
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export async function readAcronymSettingsFromCloud(): Promise<AcronymCloudSettings | null> {
  try {
    const snap = await getDoc(doc(db, "app_settings", "acronym"));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      presetKeyword:
        typeof data?.presetKeyword === "string"
          ? data.presetKeyword.slice(0, 100)
          : "",
      maskedText:
        typeof data?.maskedText === "string" && data.maskedText.trim()
          ? data.maskedText.trim().slice(0, 200)
          : "História do Brasil",
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ACRONYM_DOC_PATH);
  }
}

export async function saveAcronymSettingsToCloud(
  presetKeyword: string,
  maskedText: string
): Promise<{ ok: boolean; reason?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, reason: "not_signed_in" };
  }
  if (!isAuthorizedAdmin(user)) {
    return { ok: false, reason: "unauthorized_email" };
  }

  const cleanPreset = (presetKeyword || "").trim().slice(0, 100);
  const cleanMasked = (maskedText || "").trim().slice(0, 200) || "História do Brasil";

  try {
    await setDoc(doc(db, "app_settings", "acronym"), {
      presetKeyword: cleanPreset,
      maskedText: cleanMasked,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ACRONYM_DOC_PATH);
  }
}
