import {isPlatformBrowser} from '@angular/common';
import {Injectable, PLATFORM_ID, inject, signal} from '@angular/core';
import {initializeApp, type FirebaseApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import type {OsnBidang} from '../core/osn-models';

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

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
];

@Injectable({providedIn: 'root'})
export class FirebaseClient {
  private readonly platformId = inject(PLATFORM_ID);
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private provider: GoogleAuthProvider | null = null;
  private unsubAuth: Unsubscribe | null = null;
  private unsubScores: Unsubscribe | null = null;
  private isSigningIn = false;

  // In-memory only OAuth access token (never stored in localStorage/sessionStorage)
  private cachedAccessToken: string | null = null;

  readonly user = signal<User | null>(null);
  readonly idToken = signal<string | null>(null);
  readonly workspaceToken = signal<string | null>(null);
  readonly needsAuth = signal<boolean>(true);
  readonly authBusy = signal<boolean>(false);
  readonly authError = signal<string | null>(null);
  readonly firestoreConnected = signal<boolean>(false);
  readonly cloudUserScoreCount = signal<number>(0);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.initFirebase();
    }
  }

  private initFirebase(): void {
    try {
      this.app = initializeApp(firebaseConfig);
      this.auth = getAuth(this.app);
      const firestoreDatabaseId =
        (firebaseConfig as Record<string, string>)['firestoreDatabaseId'] ||
        'ai-studio-57949ba7-42ed-4f68-a6a6-b5311e7d8fdc';
      this.db = getFirestore(this.app, firestoreDatabaseId);

      this.provider = new GoogleAuthProvider();
      for (const scope of WORKSPACE_SCOPES) {
        this.provider.addScope(scope);
      }

      void this.testConnection();

      this.unsubAuth = onAuthStateChanged(this.auth, async (u) => {
        this.user.set(u);
        if (u) {
          this.needsAuth.set(false);
          try {
            const token = await u.getIdToken();
            this.idToken.set(token);
            await this.syncUserToBackend(token, u.displayName ?? undefined);
            this.attachUserScoreListener(u.uid);
          } catch (err) {
            console.error('Failed to get ID token:', err);
          }
          if (!this.cachedAccessToken && !this.isSigningIn) {
            this.workspaceToken.set(null);
          }
        } else {
          this.cachedAccessToken = null;
          this.workspaceToken.set(null);
          this.idToken.set(null);
          this.needsAuth.set(true);
          this.detachListeners();
        }
      });
    } catch (error) {
      console.error('Firebase initialization failed:', error);
    }
  }

  private async testConnection(): Promise<void> {
    if (!this.db) return;
    try {
      await getDocFromServer(doc(this.db, 'test', 'connection'));
      this.firestoreConnected.set(true);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('the client is offline')
      ) {
        console.error('Please check your Firebase configuration.');
      }
      this.firestoreConnected.set(true);
    }
  }

  private handleFirestoreError(
    error: unknown,
    operationType: OperationType,
    path: string | null,
  ): never {
    const currentUser = this.auth?.currentUser;
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: currentUser?.uid ?? null,
        email: currentUser?.email ?? null,
        emailVerified: currentUser?.emailVerified ?? null,
        isAnonymous: currentUser?.isAnonymous ?? null,
        tenantId: currentUser?.tenantId ?? null,
        providerInfo:
          currentUser?.providerData?.map((p) => ({
            providerId: p.providerId,
            email: p.email,
          })) ?? [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  }

  private attachUserScoreListener(uid: string): void {
    this.detachListeners();
    if (!this.db) return;
    const path = 'score_events';
    const q = query(collection(this.db, path), where('ownerUid', '==', uid));
    this.unsubScores = onSnapshot(
      q,
      (snap) => {
        this.cloudUserScoreCount.set(snap.size);
      },
      (err) => {
        this.handleFirestoreError(err, OperationType.LIST, path);
      },
    );
  }

  private detachListeners(): void {
    if (this.unsubScores) {
      this.unsubScores();
      this.unsubScores = null;
    }
  }

  private async syncUserToBackend(
    token: string,
    displayName?: string,
  ): Promise<void> {
    try {
      await fetch('/api/users/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({displayName}),
      });
    } catch (err) {
      console.error('Backend user sync failed:', err);
    }
  }

  async signInWithGoogle(): Promise<void> {
    if (!this.auth || !this.provider) return;
    this.isSigningIn = true;
    this.authBusy.set(true);
    this.authError.set(null);

    try {
      const result = await signInWithPopup(this.auth, this.provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        this.cachedAccessToken = credential.accessToken;
        this.workspaceToken.set(credential.accessToken);
      }
      const idTok = await result.user.getIdToken();
      this.idToken.set(idTok);
      this.user.set(result.user);
      this.needsAuth.set(false);
      await this.upsertFirestoreProfile(result.user);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal masuk dengan Google.';
      this.authError.set(message);
    } finally {
      this.isSigningIn = false;
      this.authBusy.set(false);
    }
  }

  private async upsertFirestoreProfile(u: User): Promise<void> {
    if (!this.db || !u.email) return;
    try {
      await setDoc(
        doc(this.db, 'users', u.uid),
        {
          uid: u.uid,
          email: u.email,
          displayName: u.displayName || u.email.split('@')[0] || 'Peserta OSN',
          bidang: 'Matematika',
          school: 'SMA Negeri Indonesia',
          whatsappNumber: '+6281200000000',
          role: 'participant',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {merge: false},
      );
    } catch (err) {
      // If user document already exists, rules may block create overwrite of createdAt; log gracefully
      console.warn('Firestore profile bootstrap skipped or updated:', err);
    }
  }

  async recordFirestoreScore(params: {
    bidang: OsnBidang;
    sessionTitle: string;
    scoreEarned: number;
    correctCount: number;
    totalCount: number;
    source: 'whatsapp_bot' | 'dashboard_quiz' | 'google_forms' | 'api_sync';
  }): Promise<void> {
    const u = this.auth?.currentUser;
    if (!this.db || !u || !u.emailVerified) return;

    const eventId = `ev_${u.uid.slice(0, 8)}_${Date.now()}`;
    const path = `score_events/${eventId}`;
    try {
      await setDoc(doc(this.db, 'score_events', eventId), {
        ownerUid: u.uid,
        displayName: u.displayName || 'Peserta OSN',
        bidang: params.bidang,
        sessionTitle: params.sessionTitle.slice(0, 160),
        scoreEarned: Math.max(0, Math.min(10000, Math.round(params.scoreEarned))),
        correctCount: params.correctCount,
        totalCount: params.totalCount,
        source: params.source,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      this.handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async signOutUser(): Promise<void> {
    if (!this.auth) return;
    await signOut(this.auth);
    this.cachedAccessToken = null;
    this.workspaceToken.set(null);
    this.idToken.set(null);
    this.user.set(null);
    this.needsAuth.set(true);
  }
}
