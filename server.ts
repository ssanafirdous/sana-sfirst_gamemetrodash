import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI, type LiveServerMessage, Modality } from '@google/genai';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import {
  getLeaderboard,
  getOrCreatePlayer,
  getPlayerAnalytics,
  recordGameSession,
  recordPurchase,
} from './src/db/queries.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { type AuthRequest, requireAuth } from './src/middleware/auth.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error || 'Unknown AI service error');
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'API key permission denied or invalid. Please select a valid billing-enabled Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota reached for this model. Select a billing-enabled API key in Settings > Secrets or try again shortly.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model endpoint was not found or is unavailable for this key.',
    };
  }
  return { status: 500, message: raw };
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authReq = req as AuthRequest;
    const key = `${req.path}:${authReq.user?.uid || req.ip || 'anon'}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few seconds before trying again.',
      });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    if (rateBuckets.size > 1000) {
      for (const [k, list] of rateBuckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) {
          rateBuckets.delete(k);
        }
      }
    }
    next();
  };
}

interface VideoJob {
  id: string;
  ownerKey: string;
  status: 'processing' | 'completed' | 'failed';
  progressLabel: string;
  aspectRatio: '16:9' | '9:16';
  duration: string;
  videoBuffer?: Buffer;
  mimeType?: string;
  error?: string;
  createdAt: number;
}

const videoJobs = new Map<string, VideoJob>();

function pruneOldVideoJobs() {
  const now = Date.now();
  for (const [id, job] of videoJobs.entries()) {
    if (now - job.createdAt > 15 * 60 * 1000) {
      videoJobs.delete(id);
    }
  }
  if (videoJobs.size > 10) {
    const oldest = [...videoJobs.values()].sort((a, b) => a.createdAt - b.createdAt);
    while (videoJobs.size > 10 && oldest.length > 0) {
      const rem = oldest.shift();
      if (rem) videoJobs.delete(rem.id);
    }
  }
}

async function resolveOptionalUid(req: express.Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
}

const syncPlayerSchema = z.object({
  displayName: z.string().trim().min(1).max(64).optional(),
  avatarUrl: z.string().max(512).nullable().optional(),
});

const sessionSchema = z.object({
  characterId: z.enum(['dash', 'nova', 'kicks', 'volt']),
  score: z.number().int().min(0).max(100_000_000),
  coinsCollected: z.number().int().min(0).max(1_000_000),
  distanceMeters: z.number().int().min(0).max(10_000_000),
  durationSeconds: z.number().int().min(0).max(86_400).default(0),
  achievements: z
    .array(
      z.object({
        code: z.string().min(1).max(64),
        title: z.string().min(1).max(100),
      })
    )
    .max(15)
    .optional(),
});

const purchaseSchema = z.object({
  itemType: z.enum(['character', 'upgrade', 'bundle', 'bonus']),
  itemId: z.string().min(1).max(64),
  coinCost: z.number().int().min(0).max(1_000_000),
  unlockedCharacterId: z.enum(['dash', 'nova', 'kicks', 'volt']).optional(),
});

const imageRequestSchema = z.object({
  prompt: z.string().trim().min(2).max(500),
  aspectRatio: z.enum(['1:1', '3:4', '4:3', '9:16', '16:9']).default('1:1'),
  imageSize: z.enum(['1K', '2K']).default('1K'),
  referenceImageBase64: z.string().max(8_000_000).optional(),
  referenceMimeType: z
    .enum(['image/png', 'image/jpeg', 'image/webp'])
    .default('image/png')
    .optional(),
});

const videoRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(500),
  aspectRatio: z.enum(['16:9', '9:16']).default('9:16'),
  duration: z.enum(['5s', '8s', '10s']).default('5s'),
  resolution: z.enum(['360p', '720p']).default('720p'),
  referenceImageBase64: z.string().max(8_000_000).optional(),
  referenceMimeType: z
    .enum(['image/png', 'image/jpeg', 'image/webp'])
    .default('image/png')
    .optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  const dbLimiter = createRateLimiter(60, 60_000);
  const aiLimiter = createRateLimiter(12, 60_000);

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public leaderboard (no PII exposed)
  app.get('/api/leaderboard', dbLimiter, async (req, res) => {
    try {
      const limit = Number(req.query.limit || 20);
      const entries = await getLeaderboard(Number.isFinite(limit) ? limit : 20);
      res.json({ entries });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load leaderboard.';
      res.status(500).json({ error: msg });
    }
  });

  // Sync authenticated Firebase user into PostgreSQL
  app.post('/api/player/sync', requireAuth, dbLimiter, async (req: AuthRequest, res) => {
    const parsed = syncPlayerSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid player sync payload.' });
      return;
    }
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'runner@metrodash.app';
      const displayName =
        parsed.data.displayName || req.user!.name || email.split('@')[0] || 'Metro Runner';
      const player = await getOrCreatePlayer(
        uid,
        email,
        displayName,
        parsed.data.avatarUrl ?? req.user!.picture ?? null
      );
      res.json({ player });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to sync player profile.';
      res.status(500).json({ error: msg });
    }
  });

  // Authenticated player analytics, sessions, purchases, inventory, achievements
  app.get('/api/player/analytics', requireAuth, dbLimiter, async (req: AuthRequest, res) => {
    try {
      const analytics = await getPlayerAnalytics(req.user!.uid);
      res.json(analytics);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load player analytics.';
      res.status(500).json({ error: msg });
    }
  });

  // Record finished run session in PostgreSQL
  app.post('/api/sessions', requireAuth, dbLimiter, async (req: AuthRequest, res) => {
    const parsed = sessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid game session payload.' });
      return;
    }
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'runner@metrodash.app';
      const displayName = req.user!.name || email.split('@')[0] || 'Metro Runner';
      const session = await recordGameSession({
        uid,
        email,
        displayName,
        ...parsed.data,
      });
      res.status(201).json({ session });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to record session.';
      res.status(500).json({ error: msg });
    }
  });

  // Record shop/character purchase in PostgreSQL
  app.post('/api/purchases', requireAuth, dbLimiter, async (req: AuthRequest, res) => {
    const parsed = purchaseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid purchase payload.' });
      return;
    }
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || 'runner@metrodash.app';
      const displayName = req.user!.name || email.split('@')[0] || 'Metro Runner';
      const purchase = await recordPurchase({
        uid,
        email,
        displayName,
        ...parsed.data,
      });
      res.status(201).json({ purchase });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to record purchase.';
      res.status(500).json({ error: msg });
    }
  });

  // Nano Banana 2.1 Image Generation & Editing
  app.post('/api/ai/image', aiLimiter, async (req, res) => {
    const parsed = imageRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid prompt (2-500 characters).' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const parts: Array<
        { text: string } | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (parsed.data.referenceImageBase64) {
        parts.push({
          inlineData: {
            data: parsed.data.referenceImageBase64,
            mimeType: parsed.data.referenceMimeType || 'image/png',
          },
        });
      }

      parts.push({ text: parsed.data.prompt });

      const response = await ai.models.generateContent({
        model: 'gemini-nano-banana-2.1',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: parsed.data.aspectRatio,
            imageSize: parsed.data.imageSize,
          },
        },
      });

      let imageUrl: string | null = null;
      let mimeType = 'image/png';
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data && !imageUrl) {
          mimeType = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageUrl) {
        res.status(502).json({
          error: caption || 'Model completed without returning an image. Try refining your prompt.',
        });
        return;
      }

      res.json({ imageUrl, mimeType, caption: caption.trim() });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Gemini Omni 1.2 Flash Text-to-Video & Image-to-Video (Async Job Wrapper over Interactions API)
  app.post('/api/ai/video', aiLimiter, async (req, res) => {
    const parsed = videoRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid video prompt (3-500 characters).' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const uid = await resolveOptionalUid(req);
      const ownerKey = uid || req.ip || 'guest';

      pruneOldVideoJobs();
      const jobId = crypto.randomUUID();
      const job: VideoJob = {
        id: jobId,
        ownerKey,
        status: 'processing',
        progressLabel: 'Submitting video render to Gemini Omni Flash...',
        aspectRatio: parsed.data.aspectRatio,
        duration: parsed.data.duration,
        createdAt: Date.now(),
      };
      videoJobs.set(jobId, job);

      const inputPayload = parsed.data.referenceImageBase64
        ? [
            {
              type: 'image' as const,
              mime_type: parsed.data.referenceMimeType || 'image/png',
              data: parsed.data.referenceImageBase64,
            },
            {
              type: 'text' as const,
              text: parsed.data.prompt,
            },
          ]
        : parsed.data.prompt;

      void (async () => {
        try {
          job.progressLabel = 'Rendering frames with gemini-omni-1.2-flash...';
          const interaction = await ai.interactions.create(
            {
              model: 'gemini-omni-1.2-flash',
              input: inputPayload,
              background: false,
              store: false,
              stream: false,
              response_format: {
                type: 'video',
                aspect_ratio: parsed.data.aspectRatio,
                duration: parsed.data.duration,
                resolution: parsed.data.resolution,
              },
            },
            { timeout: 300000 }
          );

          const videoPart = interaction.output_video;
          if (videoPart?.data) {
            job.videoBuffer = Buffer.from(videoPart.data, 'base64');
            job.mimeType = videoPart.mime_type || 'video/mp4';
            job.status = 'completed';
            job.progressLabel = 'Video ready';
          } else {
            job.status = 'failed';
            job.error = 'Video generation completed without output media.';
          }
        } catch (err) {
          const formatted = formatGeminiError(err);
          job.status = 'failed';
          job.error = formatted.message;
        }
      })();

      res.status(202).json({
        jobId,
        status: job.status,
        progressLabel: job.progressLabel,
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.get('/api/ai/video/:jobId', (req, res) => {
    const job = videoJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Video job not found or expired.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      progressLabel: job.progressLabel,
      aspectRatio: job.aspectRatio,
      duration: job.duration,
      mediaUrl: job.status === 'completed' ? `/api/ai/video/${job.id}/media` : null,
      error: job.error || null,
    });
  });

  app.get('/api/ai/video/:jobId/media', (req, res) => {
    const job = videoJobs.get(req.params.jobId);
    if (!job || job.status !== 'completed' || !job.videoBuffer) {
      res.status(404).json({ error: 'Video media not available.' });
      return;
    }
    res.setHeader('Content-Type', job.mimeType || 'video/mp4');
    res.setHeader('Content-Length', String(job.videoBuffer.length));
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.send(job.videoBuffer);
  });

  // Frontend serving (Vite dev middleware or built dist/)
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // WebSocket bridge for Gemini 3.8 Live API (/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (isProduction) {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const ai = getGeminiClient();
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction:
            'You are Dash Coach, the energetic voice assistant for the 3D endless runner game Metro Dash. ' +
            'Keep answers concise (2-3 spoken sentences), friendly, and helpful. ' +
            'Know the game mechanics: 3 railway lanes (swipe or Left/Right/A/D), Jump (Up/W/Space), Slide (Down/S) under high signboards, ' +
            'avoid moving trains, barriers, and stacked wooden crates across open city stations and lit metro tunnels. ' +
            'Power-ups: Jetpack (fly above trains with aerial coin trails), Coin Magnet (pulls coins across all 3 lanes), ' +
            'Super Sneakers (higher jumps), 2x Score Multiplier, plus Headstarts bought in the Metro Shop. ' +
            'Playable runners: Dash, Nova, Kicks, and Volt.',
        },
        callbacks: {
          onopen: () => {
            sendJson({ status: 'connected' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendJson({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendJson({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendJson({ audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              sendJson({ interrupted: true });
            }
            if (content?.turnComplete) {
              sendJson({ turnComplete: true });
            }
          },
          onerror: (err: unknown) => {
            const formatted = formatGeminiError(err);
            sendJson({ error: formatted.message });
          },
          onclose: () => {
            sendJson({ status: 'closed' });
          },
        },
      });
      sendJson({ status: 'connected' });
    } catch (error) {
      const formatted = formatGeminiError(error);
      sendJson({ error: formatted.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession || isClosed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
          liveSession.sendRealtimeInput({ text: msg.text.trim().slice(0, 400) });
        }
      } catch {
        // Ignore malformed client audio frame
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close cleanup errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Metro Dash server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
