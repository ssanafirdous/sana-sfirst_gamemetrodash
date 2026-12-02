import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AiAsset, AiAssetKind, SaveData } from '../types/game';
import { DEFAULT_SAVE_DATA } from '../utils/storage';
import { auth, db } from './firebase';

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Metro Runner').trim().slice(0, 64);
  return cleaned.length > 0 ? cleaned : 'Metro Runner';
}

function buildValidatedPayload(uid: string, displayName: string, data: SaveData) {
  const unlocked = Array.from(
    new Set(
      (data.unlockedCharacters || ['dash']).filter((c) =>
        ['dash', 'nova', 'kicks', 'volt'].includes(c)
      )
    )
  ).slice(0, 10);
  if (unlocked.length === 0) unlocked.push('dash');

  const payload: Record<string, unknown> = {
    uid,
    displayName: sanitizeDisplayName(displayName),
    selectedCharacter: ['dash', 'nova', 'kicks', 'volt'].includes(data.selectedCharacter)
      ? data.selectedCharacter
      : 'dash',
    coins: clampInt(data.coins, 0, 100_000_000, 120),
    highScore: clampInt(data.highScore, 0, 100_000_000, 0),
    totalGames: clampInt(data.totalGames, 0, 10_000_000, 0),
    totalDistance: clampInt(data.totalDistance, 0, 1_000_000_000, 0),
    unlockedCharacters: unlocked,
    upgrades: {
      jetpack: clampInt(data.upgrades?.jetpack, 1, 5, 1),
      magnet: clampInt(data.upgrades?.magnet, 1, 5, 1),
      sneakers: clampInt(data.upgrades?.sneakers, 1, 5, 1),
      multiplier: clampInt(data.upgrades?.multiplier, 1, 5, 1),
    },
    achievements: (data.achievements || [])
      .filter((a) => typeof a === 'string' && a.length > 0)
      .slice(0, 30),
    headstarts: clampInt(data.headstarts, 0, 9999, 0),
    dailyClaimed: Boolean(data.dailyClaimed),
    milestoneClaimed: Boolean(data.milestoneClaimed),
    runsCompleted: clampInt(data.runsCompleted, 0, 10_000_000, 0),
    soundEnabled: Boolean(data.soundEnabled),
    musicEnabled: Boolean(data.musicEnabled),
    vibrationEnabled: Boolean(data.vibrationEnabled),
    hintsEnabled: Boolean(data.hintsEnabled),
    language: ['en', 'es', 'fr'].includes(data.language) ? data.language : 'en',
    graphicsQuality: ['high', 'balanced'].includes(data.graphicsQuality)
      ? data.graphicsQuality
      : 'high',
    updatedAt: serverTimestamp(),
  };

  if (data.appliedSkinAssetId) {
    payload.appliedSkinAssetId = data.appliedSkinAssetId.slice(0, 128);
  }
  if (data.appliedBackdropAssetId) {
    payload.appliedBackdropAssetId = data.appliedBackdropAssetId.slice(0, 128);
  }
  if (data.appliedIconAssetId) {
    payload.appliedIconAssetId = data.appliedIconAssetId.slice(0, 128);
  }

  return payload;
}

export function mergeSaveData(localData: SaveData, remoteData: Partial<SaveData>): SaveData {
  const mergedChars = Array.from(
    new Set([...(localData.unlockedCharacters || ['dash']), ...(remoteData.unlockedCharacters || [])])
  );
  const mergedAch = Array.from(
    new Set([...(localData.achievements || []), ...(remoteData.achievements || [])])
  );
  return {
    ...DEFAULT_SAVE_DATA,
    ...localData,
    ...remoteData,
    highScore: Math.max(localData.highScore || 0, remoteData.highScore || 0),
    coins: Math.max(localData.coins || 0, remoteData.coins || 0),
    totalGames: Math.max(localData.totalGames || 0, remoteData.totalGames || 0),
    totalDistance: Math.max(localData.totalDistance || 0, remoteData.totalDistance || 0),
    runsCompleted: Math.max(localData.runsCompleted || 0, remoteData.runsCompleted || 0),
    headstarts: Math.max(localData.headstarts || 0, remoteData.headstarts || 0),
    unlockedCharacters: mergedChars.length > 0 ? mergedChars : ['dash'],
    achievements: mergedAch,
    upgrades: {
      jetpack: Math.max(localData.upgrades?.jetpack || 1, remoteData.upgrades?.jetpack || 1),
      magnet: Math.max(localData.upgrades?.magnet || 1, remoteData.upgrades?.magnet || 1),
      sneakers: Math.max(localData.upgrades?.sneakers || 1, remoteData.upgrades?.sneakers || 1),
      multiplier: Math.max(
        localData.upgrades?.multiplier || 1,
        remoteData.upgrades?.multiplier || 1
      ),
    },
  };
}

export async function initializeOrMergePlayerDoc(
  uid: string,
  email: string,
  displayName: string,
  localSave: SaveData
): Promise<SaveData> {
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const payload = buildValidatedPayload(uid, displayName, localSave);
      await setDoc(userRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      const remote = snap.data() as Partial<SaveData>;
      const merged = mergeSaveData(localSave, remote);
      const payload = buildValidatedPayload(uid, displayName, merged);
      delete payload.uid;
      await updateDoc(userRef, payload);
      return merged;
    }

    const privRef = doc(db, 'users', uid, 'private', 'info');
    const privSnap = await getDoc(privRef);
    const safeEmail = (email || '').trim().slice(0, 254);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid,
        email: safeEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privRef, {
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    }

    return localSave;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function syncPlayerStateToFirestore(
  uid: string,
  displayName: string,
  data: SaveData
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const payload = buildValidatedPayload(uid, displayName, data);
    delete payload.uid;
    await updateDoc(userRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePlayerState(
  uid: string,
  onUpdate: (remote: Partial<SaveData>) => void,
  onError?: (err: Error) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as Partial<SaveData>);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function compressImageForCloud(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 360_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(64, Math.round(img.width * scale));
      const h = Math.max(64, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, 360_000));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const jpeg = canvas.toDataURL('image/jpeg', 0.82);
      resolve(jpeg.length <= 440_000 ? jpeg : canvas.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = () => resolve(dataUrl.slice(0, 360_000));
    img.src = dataUrl;
  });
}

export async function saveAiAssetToFirestore(
  uid: string,
  asset: Omit<AiAsset, 'createdAt'>
): Promise<void> {
  const safeId = asset.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `asset_${Date.now()}`;
  const path = `users/${uid}/aiAssets/${safeId}`;
  try {
    const compressed = await compressImageForCloud(asset.dataUrl);
    await setDoc(doc(db, 'users', uid, 'aiAssets', safeId), {
      id: safeId,
      uid,
      kind: (['skin', 'backdrop', 'icon', 'art'].includes(asset.kind)
        ? asset.kind
        : 'art') as AiAssetKind,
      prompt: (asset.prompt || 'Metro Dash artwork').trim().slice(0, 500),
      dataUrl: compressed,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAiAssetsFromFirestore(uid: string): Promise<AiAsset[]> {
  const path = `users/${uid}/aiAssets`;
  try {
    const q = query(
      collection(db, 'users', uid, 'aiAssets'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: String(raw.id || d.id),
        kind: (raw.kind || 'art') as AiAssetKind,
        prompt: String(raw.prompt || ''),
        dataUrl: String(raw.dataUrl || ''),
        createdAt: raw.createdAt?.toDate ? raw.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAiAssetFromFirestore(uid: string, assetId: string): Promise<void> {
  const path = `users/${uid}/aiAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'aiAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
