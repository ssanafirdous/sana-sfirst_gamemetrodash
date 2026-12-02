import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  generateAiImage,
  pollAiVideoJob,
  startAiVideoJob,
} from '../lib/apiClient';
import { AiAsset, SaveData } from '../types/game';
import { SFX } from '../utils/audio';

type AiTab = 'image' | 'voice' | 'video';

interface AiHubScreenProps {
  initialTab?: AiTab;
  saveData: SaveData;
  aiAssets: AiAsset[];
  onBack: () => void;
  onSaveAsset: (asset: AiAsset) => Promise<void> | void;
  onDeleteAsset: (assetId: string) => Promise<void> | void;
  onApplyAsset: (kind: 'skin' | 'backdrop' | 'icon', asset: AiAsset | null) => void;
}

const IMAGE_PRESETS = [
  {
    label: 'Cyber Runner Suit',
    prompt:
      'Seamless neon cobalt and electric gold cyberpunk varsity runner jacket fabric texture, sharp geometric street art lines, vibrant arcade game material',
    aspectRatio: '1:1' as const,
  },
  {
    label: 'Metro Sunset Station',
    prompt:
      'Vibrant stylized 3D animated subway station skyline at golden sunset, glowing billboards, elevated tracks, crisp comic colors, no text',
    aspectRatio: '16:9' as const,
  },
  {
    label: 'Graffiti Emblem Icon',
    prompt:
      'Bold stylized arcade sneaker and lightning bolt street-art emblem badge on deep navy background, vibrant gold and cobalt gradient',
    aspectRatio: '1:1' as const,
  },
  {
    label: 'Neon Tunnel Mural',
    prompt:
      'Colorful futuristic underground subway mural with glowing speed stripes, cobalt blue and fiery orange spray paint aesthetic',
    aspectRatio: '16:9' as const,
  },
];

const VIDEO_PRESETS = [
  'Dynamic 3D animated street sprinter leaping across speeding subway trains at sunset with golden coin trails and neon sparks, vibrant arcade style',
  'Fast-paced futuristic metro tunnel chase camera flying past glowing railway platforms and hovering drones, colorful stylized animation',
  'Close-up cinematic jetpack boost takeoff above a colorful elevated city railway with sparks and motion blur',
];

const VOICE_QUICK_CHIPS = [
  'How do I survive faster train speeds?',
  'Which power-up should I upgrade first?',
  'Give me a strategy to hit 5,000 points!',
  'Explain how Headstarts work in Metro Dash.',
];

function stripDataUrl(dataUrl: string): {
  base64: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
} | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase() as 'image/png' | 'image/jpeg' | 'image/webp',
    base64: match[2],
  };
}

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000) return input;
  const ratio = sourceRate / 16000;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[start] || 0;
  }
  return result;
}

function float32ToInt16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const floats = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floats;
}

export function AiHubScreen({
  initialTab = 'image',
  saveData,
  aiAssets,
  onBack,
  onSaveAsset,
  onDeleteAsset,
  onApplyAsset,
}: AiHubScreenProps) {
  const [tab, setTab] = useState<AiTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // ---------------- IMAGE STUDIO STATE ----------------
  const [imgPrompt, setImgPrompt] = useState(IMAGE_PRESETS[0].prompt);
  const [imgAspect, setImgAspect] = useState<'1:1' | '3:4' | '4:3' | '9:16' | '16:9'>('1:1');
  const [imgSize, setImgSize] = useState<'1K' | '2K'>('1K');
  const [imgRefPreview, setImgRefPreview] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [generatedImg, setGeneratedImg] = useState<{
    id: string;
    url: string;
    prompt: string;
    caption: string;
    saved: boolean;
  } | null>(null);
  const [imgToast, setImgToast] = useState<string | null>(null);

  // ---------------- VOICE COACH STATE ----------------
  const [voiceStatus, setVoiceStatus] = useState<
    'disconnected' | 'connecting' | 'connected' | 'error'
  >('disconnected');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTextInput, setVoiceTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<
    { id: string; speaker: 'You' | 'Dash Coach'; text: string }[]
  >([]);

  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mutedRef = useRef(false);
  mutedRef.current = voiceMuted;

  // ---------------- VIDEO STUDIO STATE ----------------
  const [vidPrompt, setVidPrompt] = useState(VIDEO_PRESETS[0]);
  const [vidAspect, setVidAspect] = useState<'9:16' | '16:9'>('9:16');
  const [vidDuration, setVidDuration] = useState<'5s' | '8s' | '10s'>('5s');
  const [vidResolution, setVidResolution] = useState<'360p' | '720p'>('720p');
  const [vidRefPreview, setVidRefPreview] = useState<string | null>(null);
  const [vidJobId, setVidJobId] = useState<string | null>(null);
  const [vidStatus, setVidStatus] = useState<'idle' | 'processing' | 'completed' | 'failed'>('idle');
  const [vidProgressLabel, setVidProgressLabel] = useState<string>('');
  const [vidMediaUrl, setVidMediaUrl] = useState<string | null>(null);
  const [vidError, setVidError] = useState<string | null>(null);

  // ---------------- IMAGE HANDLERS ----------------
  const handleRefFileChange = (
    e: ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string | null) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerateImage = async (e: FormEvent) => {
    e.preventDefault();
    SFX.click();
    setImgError(null);
    setImgToast(null);
    setImgLoading(true);
    try {
      const refParsed = imgRefPreview ? stripDataUrl(imgRefPreview) : null;
      const result = await generateAiImage({
        prompt: imgPrompt.trim(),
        aspectRatio: imgAspect,
        imageSize: imgSize,
        referenceImageBase64: refParsed?.base64,
        referenceMimeType: refParsed?.mimeType,
      });
      SFX.powerup();
      setGeneratedImg({
        id: `ai_${Date.now()}`,
        url: result.imageUrl,
        prompt: imgPrompt.trim(),
        caption: result.caption,
        saved: false,
      });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : 'Image generation failed.');
    } finally {
      setImgLoading(false);
    }
  };

  const ensureAssetSavedAndApply = async (
    kind: 'skin' | 'backdrop' | 'icon',
    source: { id: string; prompt: string; dataUrl: string }
  ) => {
    SFX.powerup();
    const asset: AiAsset = {
      id: source.id,
      kind,
      prompt: source.prompt,
      dataUrl: source.dataUrl,
      createdAt: new Date().toISOString(),
    };
    const alreadyExists = aiAssets.some((a) => a.id === asset.id);
    if (!alreadyExists) {
      await onSaveAsset(asset);
      if (generatedImg && generatedImg.id === asset.id) {
        setGeneratedImg({ ...generatedImg, saved: true });
      }
    }
    onApplyAsset(kind, asset);
    const label =
      kind === 'skin'
        ? 'Applied as 3D Runner Jacket Skin!'
        : kind === 'backdrop'
        ? 'Applied as Metro Station Billboard Backdrop!'
        : 'Applied as Runner Profile Icon!';
    setImgToast(label);
  };

  const handleSaveCurrentImage = async () => {
    if (!generatedImg || generatedImg.saved) return;
    SFX.click();
    const asset: AiAsset = {
      id: generatedImg.id,
      kind: 'art',
      prompt: generatedImg.prompt,
      dataUrl: generatedImg.url,
      createdAt: new Date().toISOString(),
    };
    await onSaveAsset(asset);
    setGeneratedImg({ ...generatedImg, saved: true });
    setImgToast('Saved artwork to your AI Gallery.');
  };

  // ---------------- VOICE COACH CLEANUP & HANDLERS ----------------
  const stopVoicePlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextPlayTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
  };

  const stopVoiceSession = () => {
    stopVoicePlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    setVoiceStatus('disconnected');
  };

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, []);

  const schedulePcm24kAudio = (base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const floats = base64Pcm24kToFloat32(base64Pcm);
    if (floats.length === 0) return;

    const buffer = outCtx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
    };
  };

  const appendTranscript = (speaker: 'You' | 'Dash Coach', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
        };
        return updated.slice(-24);
      }
      return [...prev, { id: `${Date.now()}_${Math.random()}`, speaker, text: clean }].slice(-24);
    });
  };

  const startVoiceSession = async () => {
    SFX.click();
    stopVoiceSession();
    setVoiceError(null);
    setVoiceStatus('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone capture is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inCtx = new AudioCtx({ sampleRate: 16000 });
      const outCtx = new AudioCtx({ sampleRate: 24000 });
      inputCtxRef.current = inCtx;
      outputCtxRef.current = outCtx;
      nextPlayTimeRef.current = outCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inCtx.createMediaStreamSource(stream);
        const processor = inCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
          const raw = event.inputBuffer.getChannelData(0);
          const pcm16k = downsampleTo16k(raw, inCtx.sampleRate);
          const b64 = float32ToInt16Base64(pcm16k);
          ws.send(JSON.stringify({ audio: b64 }));
        };

        source.connect(processor);
        processor.connect(inCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            status?: string;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };
          if (msg.status === 'connected') {
            setVoiceStatus('connected');
          } else if (msg.status === 'closed') {
            setVoiceStatus('disconnected');
          }
          if (msg.error) {
            setVoiceError(msg.error);
            setVoiceStatus('error');
          }
          if (msg.interrupted) {
            stopVoicePlaybackQueue();
          }
          if (msg.audio) {
            schedulePcm24kAudio(msg.audio);
          }
          if (msg.inputTranscript) {
            appendTranscript('You', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTranscript('Dash Coach', msg.outputTranscript);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onerror = () => {
        setVoiceError('Live WebSocket connection encountered an error.');
        setVoiceStatus('error');
      };

      ws.onclose = () => {
        setVoiceStatus((curr) => (curr === 'error' ? 'error' : 'disconnected'));
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access microphone or connect to Live Voice Coach.';
      setVoiceError(msg);
      stopVoiceSession();
      setVoiceStatus('error');
    }
  };

  const sendVoiceTextPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setVoiceError('Start a live voice session first before sending a question.');
      return;
    }
    SFX.click();
    appendTranscript('You', trimmed);
    wsRef.current.send(JSON.stringify({ text: trimmed }));
    setVoiceTextInput('');
  };

  // ---------------- VIDEO STUDIO HANDLERS & POLLING ----------------
  useEffect(() => {
    if (!vidJobId || vidStatus !== 'processing') return;
    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const res = await pollAiVideoJob(vidJobId);
        if (cancelled) return;
        setVidProgressLabel(res.progressLabel);
        if (res.status === 'completed' && res.mediaUrl) {
          setVidStatus('completed');
          setVidMediaUrl(res.mediaUrl);
          SFX.powerup();
        } else if (res.status === 'failed') {
          setVidStatus('failed');
          setVidError(res.error || 'Video generation failed.');
        }
      } catch (err) {
        if (!cancelled) {
          setVidStatus('failed');
          setVidError(err instanceof Error ? err.message : 'Unable to poll video status.');
        }
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [vidJobId, vidStatus]);

  const handleGenerateVideo = async (e: FormEvent) => {
    e.preventDefault();
    SFX.click();
    setVidError(null);
    setVidMediaUrl(null);
    setVidStatus('processing');
    setVidProgressLabel('Submitting job to Gemini Omni 1.2 Flash...');
    try {
      const refParsed = vidRefPreview ? stripDataUrl(vidRefPreview) : null;
      const started = await startAiVideoJob({
        prompt: vidPrompt.trim(),
        aspectRatio: vidAspect,
        duration: vidDuration,
        resolution: vidResolution,
        referenceImageBase64: refParsed?.base64,
        referenceMimeType: refParsed?.mimeType,
      });
      setVidJobId(started.jobId);
      setVidProgressLabel(started.progressLabel);
    } catch (err) {
      setVidStatus('failed');
      setVidError(err instanceof Error ? err.message : 'Failed to start video generation.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-light-surface text-light-on-surface font-body">
      <div className="animate-screen-enter min-h-screen max-w-md md:max-w-3xl mx-auto flex flex-col gap-gutter-md p-gutter-md pb-gutter-xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                SFX.click();
                stopVoiceSession();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline-variant hover:bg-light-surface-container cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div>
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface leading-none">
                METRO AI HUB
              </h1>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Create custom runner skins, talk with Dash Coach &amp; render trailers
              </p>
            </div>
          </div>
        </header>

        {/* Studio Navigation Tabs */}
        <div className="grid grid-cols-3 gap-gutter-xs rounded-full bg-light-surface-container p-1.5 border border-light-outline-variant">
          <button
            type="button"
            onClick={() => {
              SFX.click();
              setTab('image');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-gutter-sm rounded-full font-body text-label-lg cursor-pointer transition-colors ${
              tab === 'image'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              palette
            </span>
            <span className="whitespace-nowrap">Image</span>
          </button>

          <button
            type="button"
            onClick={() => {
              SFX.click();
              setTab('voice');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-gutter-sm rounded-full font-body text-label-lg cursor-pointer transition-colors ${
              tab === 'voice'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              mic
            </span>
            <span className="whitespace-nowrap">Voice</span>
          </button>

          <button
            type="button"
            onClick={() => {
              SFX.click();
              setTab('video');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-gutter-sm rounded-full font-body text-label-lg cursor-pointer transition-colors ${
              tab === 'video'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              movie
            </span>
            <span className="whitespace-nowrap">Video</span>
          </button>
        </div>

        {/* ==================== TAB 1: IMAGE STUDIO ==================== */}
        {tab === 'image' && (
          <section className="flex flex-col gap-gutter-md">
            {/* Active Customizations Bar */}
            {(saveData.appliedSkinUrl ||
              saveData.appliedBackdropUrl ||
              saveData.appliedIconUrl) && (
              <div className="rounded-lg bg-light-surface-container-lowest border-2 border-gold p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-body text-title-md text-light-on-surface">
                  Active In-Game Customizations
                </span>
                <div className="flex flex-wrap gap-gutter-xs">
                  {saveData.appliedSkinUrl && (
                    <button
                      type="button"
                      onClick={() => onApplyAsset('skin', null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary font-body text-label-sm cursor-pointer"
                    >
                      <span>3D Runner Skin Active</span>
                      <span className="material-symbols-outlined text-label-lg">close</span>
                    </button>
                  )}
                  {saveData.appliedBackdropUrl && (
                    <button
                      type="button"
                      onClick={() => onApplyAsset('backdrop', null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-tertiary text-light-on-tertiary font-body text-label-sm cursor-pointer"
                    >
                      <span>Station Backdrop Active</span>
                      <span className="material-symbols-outlined text-label-lg">close</span>
                    </button>
                  )}
                  {saveData.appliedIconUrl && (
                    <button
                      type="button"
                      onClick={() => onApplyAsset('icon', null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gold text-on-gold font-body text-label-sm cursor-pointer"
                    >
                      <span>Profile Icon Active</span>
                      <span className="material-symbols-outlined text-label-lg">close</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <form
              onSubmit={handleGenerateImage}
              className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-body text-title-lg text-light-on-surface">
                    AI Skin &amp; Backdrop Studio
                  </h2>
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    Powered by Nano Banana 2.1 (`gemini-nano-banana-2.1`)
                  </p>
                </div>
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-gutter-xs">
                {IMAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      SFX.click();
                      setImgPrompt(preset.prompt);
                      setImgAspect(preset.aspectRatio);
                    }}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container hover:bg-light-surface-container-high text-light-on-surface font-body text-label-sm border border-light-outline-variant cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <textarea
                required
                rows={3}
                maxLength={500}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                placeholder="Describe a custom runner jacket skin, metro station mural, or badge icon..."
                className="w-full rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface"
              />

              {/* Controls Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Aspect Ratio
                  </span>
                  <select
                    value={imgAspect}
                    onChange={(e) =>
                      setImgAspect(
                        e.target.value as '1:1' | '3:4' | '4:3' | '9:16' | '16:9'
                      )
                    }
                    className="px-3 py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  >
                    <option value="1:1">1:1 (Skin / Icon)</option>
                    <option value="16:9">16:9 (Station Backdrop)</option>
                    <option value="9:16">9:16 (Poster)</option>
                    <option value="4:3">4:3 (Banner)</option>
                    <option value="3:4">3:4 (Card)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Resolution
                  </span>
                  <select
                    value={imgSize}
                    onChange={(e) => setImgSize(e.target.value as '1K' | '2K')}
                    className="px-3 py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  >
                    <option value="1K">1K (Fast)</option>
                    <option value="2K">2K (High Detail)</option>
                  </select>
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Reference Image (Optional Edit)
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <label className="flex-1 text-center py-2.5 px-3 rounded-lg border-2 border-dashed border-light-outline-variant bg-light-surface-container-low font-body text-label-sm cursor-pointer hover:bg-light-surface-container">
                      <span>{imgRefPreview ? 'Change Ref' : 'Upload Ref'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleRefFileChange(e, setImgRefPreview)}
                        className="hidden"
                      />
                    </label>
                    {imgRefPreview && (
                      <button
                        type="button"
                        onClick={() => setImgRefPreview(null)}
                        className="px-3 py-2.5 rounded-lg bg-light-error-container text-light-on-error-container font-body text-label-sm cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {imgRefPreview && (
                <div className="flex items-center gap-gutter-sm p-gutter-sm rounded-lg bg-light-surface-container-low">
                  <img
                    src={imgRefPreview}
                    alt="Reference preview"
                    className="w-14 h-14 rounded-md object-cover border border-light-outline-variant"
                  />
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Reference image attached — Nano Banana will edit or remix from this visual.
                  </span>
                </div>
              )}

              {imgError && (
                <div
                  role="alert"
                  className="rounded-lg p-gutter-md bg-light-error-container text-light-on-error-container font-body text-body-md"
                >
                  {imgError}
                </div>
              )}

              {imgToast && (
                <div
                  role="status"
                  className="rounded-lg p-gutter-sm px-gutter-md bg-success text-on-success font-body text-label-lg"
                >
                  {imgToast}
                </div>
              )}

              <button
                type="submit"
                disabled={imgLoading}
                className="w-full py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-title-lg hover:brightness-110 cursor-pointer disabled:opacity-60"
              >
                {imgLoading ? 'Generating Artwork...' : 'Generate with Nano Banana 2.1'}
              </button>
            </form>

            {/* Generated Preview */}
            {generatedImg && (
              <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-primary p-gutter-md flex flex-col gap-gutter-md">
                <img
                  src={generatedImg.url}
                  alt="Generated Metro Dash artwork"
                  className="w-full max-h-80 object-contain rounded-lg bg-dark-surface"
                />
                {generatedImg.caption && (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {generatedImg.caption}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() =>
                      void ensureAssetSavedAndApply('skin', {
                        id: generatedImg.id,
                        prompt: generatedImg.prompt,
                        dataUrl: generatedImg.url,
                      })
                    }
                    className="py-2.5 px-gutter-md rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg cursor-pointer"
                  >
                    Apply Runner Skin
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void ensureAssetSavedAndApply('backdrop', {
                        id: generatedImg.id,
                        prompt: generatedImg.prompt,
                        dataUrl: generatedImg.url,
                      })
                    }
                    className="py-2.5 px-gutter-md rounded-full bg-light-tertiary text-light-on-tertiary border-b-4 border-warning font-body text-label-lg cursor-pointer"
                  >
                    Apply Station Backdrop
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void ensureAssetSavedAndApply('icon', {
                        id: generatedImg.id,
                        prompt: generatedImg.prompt,
                        dataUrl: generatedImg.url,
                      })
                    }
                    className="py-2.5 px-gutter-md rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg cursor-pointer"
                  >
                    Set Profile Icon
                  </button>
                </div>

                <div className="flex flex-wrap gap-gutter-sm">
                  <button
                    type="button"
                    onClick={handleSaveCurrentImage}
                    disabled={generatedImg.saved}
                    className="flex-1 py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant font-body text-label-lg cursor-pointer disabled:opacity-50"
                  >
                    {generatedImg.saved ? 'Saved in Gallery' : 'Save to Gallery'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgRefPreview(generatedImg.url)}
                    className="flex-1 py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant font-body text-label-lg cursor-pointer"
                  >
                    Edit This Image
                  </button>
                  <a
                    href={generatedImg.url}
                    download={`metro-dash-${generatedImg.id}.png`}
                    className="flex-1 text-center py-2.5 px-gutter-md rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant font-body text-label-lg"
                  >
                    Download PNG
                  </a>
                </div>
              </div>
            )}

            {/* Saved Gallery */}
            <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h3 className="font-body text-title-lg text-light-on-surface">
                Saved Customizations &amp; Artwork ({aiAssets.length})
              </h3>
              {aiAssets.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Generate artwork above to equip custom 3D runner skins, horizon billboards, or profile icons.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {aiAssets.map((asset) => {
                    const isSkin = saveData.appliedSkinAssetId === asset.id;
                    const isBackdrop = saveData.appliedBackdropAssetId === asset.id;
                    const isIcon = saveData.appliedIconAssetId === asset.id;
                    return (
                      <article
                        key={asset.id}
                        className="rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs"
                      >
                        <img
                          src={asset.dataUrl}
                          alt={asset.prompt}
                          className="w-full h-36 object-cover rounded-md bg-dark-surface"
                        />
                        <p className="font-body text-label-sm text-light-on-surface-variant line-clamp-2">
                          {asset.prompt}
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={() => onApplyAsset('skin', isSkin ? null : asset)}
                            className={`py-1.5 rounded-full font-body text-label-sm cursor-pointer ${
                              isSkin
                                ? 'bg-light-primary text-light-on-primary'
                                : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                            }`}
                          >
                            {isSkin ? 'Skin On' : 'Use Skin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyAsset('backdrop', isBackdrop ? null : asset)}
                            className={`py-1.5 rounded-full font-body text-label-sm cursor-pointer ${
                              isBackdrop
                                ? 'bg-light-tertiary text-light-on-tertiary'
                                : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                            }`}
                          >
                            {isBackdrop ? 'Stage On' : 'Backdrop'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyAsset('icon', isIcon ? null : asset)}
                            className={`py-1.5 rounded-full font-body text-label-sm cursor-pointer ${
                              isIcon
                                ? 'bg-gold text-on-gold'
                                : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant'
                            }`}
                          >
                            {isIcon ? 'Icon On' : 'Set Icon'}
                          </button>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setVidRefPreview(asset.dataUrl);
                              setTab('video');
                            }}
                            className="font-body text-label-sm text-light-primary hover:underline cursor-pointer"
                          >
                            Animate in Video Studio
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteAsset(asset.id)}
                            className="font-body text-label-sm text-light-error hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== TAB 2: VOICE COACH ==================== */}
        {tab === 'voice' && (
          <section className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-body text-title-lg text-light-on-surface">
                  Dash Coach Live Voice
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Real-time bidirectional voice strategy via `gemini-3.8-live`
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-body text-label-sm ${
                  voiceStatus === 'connected'
                    ? 'bg-success text-on-success'
                    : voiceStatus === 'connecting'
                    ? 'bg-gold text-on-gold'
                    : voiceStatus === 'error'
                    ? 'bg-light-error-container text-light-on-error-container'
                    : 'bg-light-surface-container text-light-on-surface-variant'
                }`}
              >
                {voiceStatus === 'connected'
                  ? 'Live Connected'
                  : voiceStatus === 'connecting'
                  ? 'Connecting...'
                  : voiceStatus === 'error'
                  ? 'Connection Error'
                  : 'Standby'}
              </span>
            </div>

            {voiceError && (
              <div
                role="alert"
                className="rounded-lg p-gutter-md bg-light-error-container text-light-on-error-container font-body text-body-md"
              >
                {voiceError}
              </div>
            )}

            <div className="flex flex-wrap gap-gutter-sm">
              {voiceStatus === 'connected' || voiceStatus === 'connecting' ? (
                <button
                  type="button"
                  onClick={() => {
                    SFX.click();
                    stopVoiceSession();
                  }}
                  className="flex-1 py-3.5 px-gutter-lg rounded-full bg-light-error text-light-on-error border-b-4 border-light-on-error-container font-body text-title-lg cursor-pointer"
                >
                  Stop Voice Session
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startVoiceSession()}
                  className="flex-1 py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-title-lg cursor-pointer"
                >
                  Start Live Voice Coaching
                </button>
              )}

              {voiceStatus === 'connected' && (
                <button
                  type="button"
                  onClick={() => {
                    SFX.click();
                    setVoiceMuted((m) => !m);
                  }}
                  className={`py-3.5 px-gutter-lg rounded-full font-body text-label-lg cursor-pointer border-2 ${
                    voiceMuted
                      ? 'bg-gold text-on-gold border-warning'
                      : 'bg-light-surface-container text-light-on-surface border-light-outline-variant'
                  }`}
                >
                  {voiceMuted ? 'Unmute Mic' : 'Mute Mic'}
                </button>
              )}
            </div>

            {/* Quick-Ask Chips */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Quick Strategy Prompts (send while live):
              </span>
              <div className="flex flex-wrap gap-gutter-xs">
                {VOICE_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendVoiceTextPrompt(chip)}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container hover:bg-light-surface-container-high text-light-on-surface border border-light-outline-variant font-body text-label-sm cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Text-to-Live Prompt Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendVoiceTextPrompt(voiceTextInput);
              }}
              className="flex gap-gutter-xs"
            >
              <input
                type="text"
                value={voiceTextInput}
                onChange={(e) => setVoiceTextInput(e.target.value)}
                placeholder="Or type a message to Dash Coach..."
                maxLength={300}
                className="flex-1 px-gutter-md py-2.5 rounded-full border-2 border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
              />
              <button
                type="submit"
                className="px-gutter-lg py-2.5 rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg cursor-pointer"
              >
                Ask
              </button>
            </form>

            {/* Live Transcript Feed */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-gutter-md min-h-48 max-h-80 overflow-y-auto flex flex-col gap-gutter-sm">
              {transcripts.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant text-center my-auto">
                  Press &ldquo;Start Live Voice Coaching&rdquo; and speak into your microphone for hands-free run tips.
                </p>
              ) : (
                transcripts.map((t) => (
                  <div
                    key={t.id}
                    className={`p-gutter-sm px-gutter-md rounded-lg max-w-[88%] ${
                      t.speaker === 'You'
                        ? 'self-end bg-light-primary text-light-on-primary'
                        : 'self-start bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                    }`}
                  >
                    <span className="block font-body text-label-sm opacity-75">{t.speaker}</span>
                    <span className="font-body text-body-md">{t.text}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* ==================== TAB 3: VIDEO STUDIO ==================== */}
        {tab === 'video' && (
          <section className="flex flex-col gap-gutter-md">
            <form
              onSubmit={handleGenerateVideo}
              className="rounded-xl bg-light-surface-container-lowest border-2 border-light-outline-variant p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div>
                <h2 className="font-body text-title-lg text-light-on-surface">
                  AI Action Trailer Studio
                </h2>
                <p className="font-body text-label-sm text-light-on-surface-variant">
                  Powered by Gemini Omni 1.2 Flash (`gemini-omni-1.2-flash`)
                </p>
              </div>

              <div className="flex flex-wrap gap-gutter-xs">
                {VIDEO_PRESETS.map((preset, i) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      SFX.click();
                      setVidPrompt(preset);
                    }}
                    className="px-3 py-1.5 rounded-full bg-light-surface-container hover:bg-light-surface-container-high text-light-on-surface border border-light-outline-variant font-body text-label-sm cursor-pointer"
                  >
                    Trailer Preset {i + 1}
                  </button>
                ))}
              </div>

              <textarea
                required
                rows={3}
                maxLength={500}
                value={vidPrompt}
                onChange={(e) => setVidPrompt(e.target.value)}
                placeholder="Describe an action trailer clip or animate an image from your gallery..."
                className="w-full rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface"
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                {/* Aspect Ratio Toggle: 9:16 vs 16:9 */}
                <div className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Aspect Ratio
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setVidAspect('9:16')}
                      className={`py-2.5 rounded-lg font-body text-label-sm cursor-pointer border-2 ${
                        vidAspect === '9:16'
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      9:16 Portrait
                    </button>
                    <button
                      type="button"
                      onClick={() => setVidAspect('16:9')}
                      className={`py-2.5 rounded-lg font-body text-label-sm cursor-pointer border-2 ${
                        vidAspect === '16:9'
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant'
                      }`}
                    >
                      16:9 Wide
                    </button>
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Duration
                  </span>
                  <select
                    value={vidDuration}
                    onChange={(e) => setVidDuration(e.target.value as '5s' | '8s' | '10s')}
                    className="px-3 py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  >
                    <option value="5s">5 seconds</option>
                    <option value="8s">8 seconds</option>
                    <option value="10s">10 seconds</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Resolution
                  </span>
                  <select
                    value={vidResolution}
                    onChange={(e) => setVidResolution(e.target.value as '360p' | '720p')}
                    className="px-3 py-2.5 rounded-lg border-2 border-light-outline-variant bg-light-surface-container-low font-body text-body-md"
                  >
                    <option value="720p">720p HD</option>
                    <option value="360p">360p Fast</option>
                  </select>
                </label>
              </div>

              {/* Optional Image-to-Video Reference */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Image-to-Video Starting Frame (Optional)
                </span>
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <label className="py-2 px-3 rounded-full border-2 border-dashed border-light-outline-variant bg-light-surface-container-low font-body text-label-sm cursor-pointer">
                    <span>{vidRefPreview ? 'Replace Frame' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleRefFileChange(e, setVidRefPreview)}
                      className="hidden"
                    />
                  </label>
                  {vidRefPreview && (
                    <button
                      type="button"
                      onClick={() => setVidRefPreview(null)}
                      className="py-2 px-3 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-sm cursor-pointer"
                    >
                      Clear Frame
                    </button>
                  )}
                </div>
                {vidRefPreview && (
                  <img
                    src={vidRefPreview}
                    alt="Video starting frame"
                    className="w-28 h-20 object-cover rounded-md border border-light-outline-variant mt-1"
                  />
                )}
              </div>

              {vidError && (
                <div
                  role="alert"
                  className="rounded-lg p-gutter-md bg-light-error-container text-light-on-error-container font-body text-body-md"
                >
                  {vidError}
                </div>
              )}

              {vidStatus === 'processing' && (
                <div className="rounded-lg p-gutter-md bg-gold/20 border border-warning text-light-on-surface font-body text-body-md">
                  {vidProgressLabel || 'Rendering video clip...'}
                </div>
              )}

              <button
                type="submit"
                disabled={vidStatus === 'processing'}
                className="w-full py-3.5 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-title-lg hover:brightness-110 cursor-pointer disabled:opacity-60"
              >
                {vidStatus === 'processing'
                  ? 'Rendering Video Clip...'
                  : 'Generate Action Clip'}
              </button>
            </form>

            {vidMediaUrl && (
              <div className="rounded-xl bg-light-surface-container-lowest border-2 border-light-primary p-gutter-md flex flex-col gap-gutter-sm">
                <video
                  controls
                  playsInline
                  src={vidMediaUrl}
                  className="w-full max-h-[420px] rounded-lg bg-dark-surface"
                />
                <a
                  href={vidMediaUrl}
                  download={`metro-dash-clip-${vidJobId || 'trailer'}.mp4`}
                  className="w-full text-center py-3 px-gutter-lg rounded-full bg-gold text-on-gold border-b-4 border-warning font-body text-label-lg"
                >
                  Download MP4 Video
                </a>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
