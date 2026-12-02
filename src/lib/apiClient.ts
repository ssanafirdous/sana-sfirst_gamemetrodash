import { LeaderboardEntry, PlayerAnalyticsData } from '../types/game';
import { auth } from './firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `Request failed (${res.status})` };
  }
  if (!res.ok) {
    const errMsg =
      (data as { error?: string })?.error || `Server returned status ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function syncPlayerWithPostgres(displayName?: string, avatarUrl?: string | null) {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return null;
  const res = await fetch('/api/player/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify({ displayName, avatarUrl }),
  });
  return handleJsonResponse<{ player: unknown }>(res);
}

export async function recordSessionToPostgres(payload: {
  characterId: string;
  score: number;
  coinsCollected: number;
  distanceMeters: number;
  durationSeconds: number;
  achievements?: { code: string; title: string }[];
}) {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return null;
  const res = await fetch('/api/sessions', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<{ session: unknown }>(res);
}

export async function recordPurchaseToPostgres(payload: {
  itemType: 'character' | 'upgrade' | 'bundle' | 'bonus';
  itemId: string;
  coinCost: number;
  unlockedCharacterId?: string;
}) {
  const headers = await getAuthHeaders();
  if (!headers.Authorization) return null;
  const res = await fetch('/api/purchases', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<{ purchase: unknown }>(res);
}

export async function fetchLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
  const res = await fetch(`/api/leaderboard?limit=${limit}`);
  const data = await handleJsonResponse<{ entries: LeaderboardEntry[] }>(res);
  return data.entries || [];
}

export async function fetchPlayerAnalytics(): Promise<PlayerAnalyticsData> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/player/analytics', { headers });
  return handleJsonResponse<PlayerAnalyticsData>(res);
}

export async function generateAiImage(payload: {
  prompt: string;
  aspectRatio: '1:1' | '3:4' | '4:3' | '9:16' | '16:9';
  imageSize: '1K' | '2K';
  referenceImageBase64?: string;
  referenceMimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/image', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<{ imageUrl: string; mimeType: string; caption: string }>(res);
}

export async function startAiVideoJob(payload: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration: '5s' | '8s' | '10s';
  resolution: '360p' | '720p';
  referenceImageBase64?: string;
  referenceMimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
}) {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/video', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<{ jobId: string; status: string; progressLabel: string }>(res);
}

export async function pollAiVideoJob(jobId: string) {
  const res = await fetch(`/api/ai/video/${encodeURIComponent(jobId)}`);
  return handleJsonResponse<{
    jobId: string;
    status: 'processing' | 'completed' | 'failed';
    progressLabel: string;
    aspectRatio: '16:9' | '9:16';
    duration: string;
    mediaUrl: string | null;
    error: string | null;
  }>(res);
}
