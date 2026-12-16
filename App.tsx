import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Behavior,
  Blob,
  GoogleGenAI,
  LiveServerContent,
  LiveServerMessage,
  Modality,
  Session,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { App as CapacitorApp } from '@capacitor/app';
import { DeviceStatus, Settings } from './types';
import { DEFAULT_SETTINGS, AUDIO_SAMPLE_RATE_INPUT, AUDIO_SAMPLE_RATE_OUTPUT } from './constants';
import SettingsMenu from './components/SettingsMenu';
import { SplitRobotLayout } from './components/SplitRobotLayout';
import { RobotFacePanel } from './components/RobotFacePanel';
import { WebSearchStatus } from './components/WebSearchStatus';
import { VisualContextPanel } from './components/VisualContextPanel';
import { visualContextService } from './services/visualContextService';
import {
  GEMINI_3_8_EXTENDED_THINKING,
  GEMINI_3_8_LIVE,
  GEMINI_4_LIVE,
  GEMINI_API_VERSION,
  resolveGeminiApiKey,
} from './services/geminiModels';

import { VisualContext } from './types';
import { clsx } from 'clsx';

// ─── Audio Utils ──────────────────────────────────────────────────────────────

function base64Decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function base64Encode(bytes: Uint8Array): string {
  const chars = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    chars[i] = String.fromCharCode(bytes[i]);
  }
  return btoa(chars.join(''));
}

function decodeAudioBuffer(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): AudioBuffer {
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function createPCMBlob(data: Float32Array, sampleRate: number): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return {
    data: base64Encode(new Uint8Array(int16.buffer)),
    mimeType: `audio/pcm;rate=${sampleRate}`,
  };
}

function downsampleBuffer(buffer: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return buffer;
  const ratio = fromRate / toRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = buffer[idx] ?? 0;
    const b = buffer[idx + 1] ?? a;
    result[i] = a + frac * (b - a);
  }
  return result;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const POST_SPEECH_DELAY_MS = 20;
const SESSION_SETUP_TIMEOUT_MS = 18000;
const END_OF_SPEECH_SILENCE_MS = 500;
const RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_ATTEMPTS = 5;

// ─── Persistent Storage Helpers ──────────────────────────────────────────────

const STORAGE_KEY_NAME = 'emo_robot_name_swastik';

function loadSavedName(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_NAME);
    if (saved && saved.trim().length > 0) return saved.trim();
  } catch (_) {
    /* localStorage unavailable */
  }
  return DEFAULT_SETTINGS.deviceName;
}

function persistName(name: string) {
  try {
    localStorage.setItem(STORAGE_KEY_NAME, name.trim());
  } catch (_) {
    /* localStorage unavailable */
  }
}

const STORAGE_KEY_GEMINI = 'emo_robot_gemini_api_key_swastik';
const STORAGE_KEY_GEMINI_MODEL = 'emo_robot_gemini_model';
const STORAGE_KEY_GEMINI_SEARCH = 'emo_robot_gemini_google_search';
const STORAGE_KEY_SERPER = 'emo_robot_serper_api_key_swastik';

function loadSavedGeminiKey(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_GEMINI);
    if (saved && saved.trim().length > 0) return saved.trim();
  } catch (_) {
    /* localStorage unavailable */
  }
  return '';
}

function persistGeminiKey(key: string) {
  try {
    localStorage.setItem(STORAGE_KEY_GEMINI, key.trim());
  } catch (_) {
    /* localStorage unavailable */
  }
}

function loadSavedGeminiModel(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_GEMINI_MODEL) || DEFAULT_SETTINGS.geminiModel;
  } catch {
    return DEFAULT_SETTINGS.geminiModel;
  }
}

function loadSavedGeminiSearch(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_GEMINI_SEARCH) === 'true';
  } catch {
    return DEFAULT_SETTINGS.geminiGoogleSearch;
  }
}

function loadSavedSerperKey(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SERPER);
    if (saved && saved.trim().length > 0) return saved.trim();
  } catch (_) {
    /* localStorage unavailable */
  }
  return '';
}

function persistSerperKey(key: string) {
  try {
    localStorage.setItem(STORAGE_KEY_SERPER, key.trim());
  } catch (_) {
    /* localStorage unavailable */
  }
}

const App: React.FC = () => {
  const [status, setStatus] = useState<DeviceStatus>('idle');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    deviceName: loadSavedName() || 'Swastik',
    voiceName: 'Puck',
    geminiApiKey: loadSavedGeminiKey(),
    geminiModel: loadSavedGeminiModel(),
    geminiGoogleSearch: loadSavedGeminiSearch(),
    serperApiKey: loadSavedSerperKey(),
  }));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [webSearchPaused, setWebSearchPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Visual Context State
  const [visualContext, setVisualContext] = useState<Partial<VisualContext> | null>(null);
  const [visualStatus, setVisualStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    'idle',
  );

  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<Session | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const workletModulesRef = useRef(new WeakMap<AudioContext, Promise<void>>());
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const statusRef = useRef<DeviceStatus>('idle');
  const settingsRef = useRef(settings);
  const isConnectedRef = useRef(false);
  const sessionStartingRef = useRef(false);
  const sessionAttemptRef = useRef(0);
  const isMutedRef = useRef(false);
  const isTurnCompleteRef = useRef(true);
  const interactionInProgressRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const textBufferRef = useRef<string>('');
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionSetupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postSpeechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visualContextRef = useRef<Partial<VisualContext> | null>(null);
  const visualRequestRef = useRef(0);
  const visualAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const clearTimers = useCallback(() => {
    if (sessionSetupTimerRef.current) {
      clearTimeout(sessionSetupTimerRef.current);
      sessionSetupTimerRef.current = null;
    }
    if (postSpeechTimerRef.current) {
      clearTimeout(postSpeechTimerRef.current);
      postSpeechTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const handleUpdateSettings = (updates: Partial<Settings>) => {
    if (updates.deviceName !== undefined) {
      persistName(updates.deviceName);
    }
    if (updates.geminiApiKey !== undefined) {
      persistGeminiKey(updates.geminiApiKey);
    }
    if (updates.geminiModel !== undefined) {
      try {
        localStorage.setItem(STORAGE_KEY_GEMINI_MODEL, updates.geminiModel);
      } catch {
        /* localStorage unavailable */
      }
    }
    if (updates.geminiGoogleSearch !== undefined) {
      try {
        localStorage.setItem(STORAGE_KEY_GEMINI_SEARCH, String(updates.geminiGoogleSearch));
      } catch {
        /* localStorage unavailable */
      }
    }
    if (updates.serperApiKey !== undefined) {
      persistSerperKey(updates.serperApiKey);
    }
    setSettings((prev) => ({ ...prev, ...updates }));
  };

  const lastTapRef = useRef(0);

  const stopActiveAudio = useCallback(() => {
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
      } catch (_) {
        /* already stopped */
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const transitionToListening = useCallback(() => {
    if (postSpeechTimerRef.current) clearTimeout(postSpeechTimerRef.current);
    postSpeechTimerRef.current = setTimeout(() => {
      const cur = statusRef.current;
      if (
        isConnectedRef.current &&
        cur !== 'error' &&
        !interactionInProgressRef.current &&
        activeSourcesRef.current.size === 0
      ) {
        setStatus('listening');
      }
      postSpeechTimerRef.current = null;
    }, POST_SPEECH_DELAY_MS);
  }, []);

  // Robust Fallback: If we are stuck in 'speaking' but no audio is playing, force back to listening.
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (status === 'speaking') {
      interval = setInterval(() => {
        if (activeSourcesRef.current.size === 0 && !interactionInProgressRef.current) {
          console.warn(
            'Fallback: Audio finished but stuck in speaking state. Forcing listening transition.',
          );
          isTurnCompleteRef.current = true;
          transitionToListening();
        }
      }, 1500); // 1.5 seconds of silence while "speaking" triggers a force-reset
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [status, transitionToListening]);

  // ─── Visual Context Logic ────────────────────────────────────────────────
  const closeVisual = useCallback(() => {
    visualAbortRef.current?.abort();
    visualAbortRef.current = null;
    visualRequestRef.current++;
    visualContextRef.current = null;
    setVisualContext(null);
    setVisualStatus('idle');
  }, []);

  const triggerImageSearch = useCallback(
    async (text: string, isCurrentSession: () => boolean) => {
      visualAbortRef.current?.abort();
      const controller = new AbortController();
      visualAbortRef.current = controller;
      const request = ++visualRequestRef.current;
      const isCurrentSearch = () => isCurrentSession() && visualRequestRef.current === request;
      const loadingContext: Partial<VisualContext> = {
        active: true,
        searchQuery: text,
        imageSource: 'none',
        title: '',
        explanation: '',
        imageUrl: '',
      };
      visualContextRef.current = loadingContext;
      setVisualContext(loadingContext);
      setVisualStatus('loading');

      const result = await visualContextService
        .searchImage(text, {
          apiKey: settingsRef.current.serperApiKey,
          endpoint: import.meta.env.VITE_VERCEL_API_URL,
          signal: controller.signal,
        })
        .catch(() => null);
      if (!isCurrentSearch()) return;
      visualAbortRef.current = null;
      if (result) {
        visualContextRef.current = { ...result, active: true };
        setVisualContext(visualContextRef.current);
        setVisualStatus('success');
      } else {
        visualContextRef.current = null;
        setVisualStatus('error');
        setTimeout(() => {
          if (isCurrentSearch()) closeVisual();
        }, 3000);
      }
    },
    [closeVisual],
  );

  // ─── Session Lifecycle ────────────────────────────────────────────────────

  const endSession = useCallback(() => {
    sessionAttemptRef.current++;
    visualAbortRef.current?.abort();
    sessionStartingRef.current = false;
    isConnectedRef.current = false;
    clearTimers();
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch (_) {
        /* already closed */
      }
      sessionRef.current = null;
    }
    if (workletNodeRef.current) {
      workletNodeRef.current.port.close();
      try {
        workletNodeRef.current.disconnect();
      } catch (_) {
        /* already disconnected */
      }
      workletNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch (_) {
        /* already disconnected */
      }
      sourceNodeRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    stopActiveAudio();
    isTurnCompleteRef.current = true;
    interactionInProgressRef.current = false;
    textBufferRef.current = '';
  }, [stopActiveAudio, clearTimers]);

  // Holds the latest startSession so scheduleReconnect can call it without a
  // circular useCallback dependency (startSession itself depends on scheduleReconnect).
  const startSessionRef = useRef<
    (replaceExistingSession?: boolean, skipWebSearch?: boolean) => void
  >(() => {});

  const scheduleReconnect = useCallback((skipWebSearch: boolean) => {
    if (reconnectTimerRef.current) return;
    if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
      return;
    }
    reconnectAttemptsRef.current++;
    const delay = RECONNECT_DELAY_MS * reconnectAttemptsRef.current;
    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      startSessionRef.current(false, skipWebSearch);
    }, delay);
  }, []);

  const startSession = useCallback(
    async (replaceExistingSession = false, skipWebSearch = false) => {
      if (!replaceExistingSession && (isConnectedRef.current || sessionStartingRef.current)) return;
      endSession();
      closeVisual();
      const attempt = sessionAttemptRef.current;
      const isCurrentSession = () => sessionAttemptRef.current === attempt;
      sessionStartingRef.current = true;
      setErrorMessage(null);
      setWebSearchPaused(false);
      setStatus('connecting');

      const currentSettings = settingsRef.current;
      const { geminiModel } = currentSettings;
      const geminiGoogleSearch = currentSettings.geminiGoogleSearch && !skipWebSearch;
      const extendedThinking = geminiModel === GEMINI_3_8_EXTENDED_THINKING;
      const supportsAsyncTools =
        geminiModel === GEMINI_4_LIVE || geminiModel === GEMINI_3_8_LIVE || extendedThinking;
      const toolBehavior = supportsAsyncTools ? Behavior.NON_BLOCKING : undefined;
      const apiKey = resolveGeminiApiKey(currentSettings.geminiApiKey);
      let readyAt: number | undefined;
      let setupComplete = false;
      const fail = (message: string) => {
        if (!isCurrentSession()) return;
        endSession();
        closeVisual();
        setStatus('error');
        setErrorMessage(message);
      };
      const markReady = () => {
        if (!setupComplete || !sessionRef.current || readyAt !== undefined) return;
        if (sessionSetupTimerRef.current) clearTimeout(sessionSetupTimerRef.current);
        sessionSetupTimerRef.current = null;
        readyAt = Date.now();
        sessionStartingRef.current = false;
        isConnectedRef.current = true;
        setWebSearchPaused(skipWebSearch);
        setStatus('listening');
      };

      try {
        if (!apiKey) throw new Error('Enter a Gemini API key in Settings.');
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone access requires HTTPS or localhost.');
        }

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error('This browser does not support Web Audio.');
        if (!inputContextRef.current || inputContextRef.current.state === 'closed') {
          inputContextRef.current = new AudioContextClass({
            latencyHint: 'interactive',
          });
        }
        if (!outputContextRef.current || outputContextRef.current.state === 'closed') {
          outputContextRef.current = new AudioContextClass({
            sampleRate: AUDIO_SAMPLE_RATE_OUTPUT,
            latencyHint: 'interactive',
          });
        }

        const inputCtx = inputContextRef.current;
        const outputCtx = outputContextRef.current;
        if (!inputCtx.audioWorklet)
          throw new Error('This browser does not support microphone audio processing.');
        await Promise.all([inputCtx.resume(), outputCtx.resume()]);
        if (!isCurrentSession()) return;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        if (!isCurrentSession()) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        stream.getAudioTracks().forEach((track) => {
          track.addEventListener('ended', () =>
            fail('The microphone was disconnected. Tap to reconnect.'),
          );
        });

        let workletModule = workletModulesRef.current.get(inputCtx);
        if (!workletModule) {
          workletModule = inputCtx.audioWorklet
            .addModule(`${import.meta.env.BASE_URL}mic-processor.js`)
            .catch((error) => {
              workletModulesRef.current.delete(inputCtx);
              throw error;
            });
          workletModulesRef.current.set(inputCtx, workletModule);
        }
        try {
          await workletModule;
        } catch {
          throw new Error('Could not load the microphone processor. Reload the app and try again.');
        }
        if (!isCurrentSession()) return;

        const workletNode = new AudioWorkletNode(inputCtx, 'mic-processor');
        workletNodeRef.current = workletNode;
        workletNode.onprocessorerror = () =>
          fail('Microphone processing stopped. Tap to reconnect.');
        const source = inputCtx.createMediaStreamSource(stream);
        sourceNodeRef.current = source;
        source.connect(workletNode);
        // Pull the worklet from the audio graph. The worklet leaves its output silent.
        workletNode.connect(inputCtx.destination);

        workletNode.port.onmessage = ({
          data,
        }: MessageEvent<{ type: 'audio'; data: Float32Array }>) => {
          if (!isCurrentSession() || !isConnectedRef.current || isMutedRef.current) return;
          const samples = downsampleBuffer(data.data, inputCtx.sampleRate, AUDIO_SAMPLE_RATE_INPUT);
          try {
            sessionRef.current?.sendRealtimeInput({
              audio: createPCMBlob(samples, AUDIO_SAMPLE_RATE_INPUT),
            });
          } catch {
            fail('Could not send microphone audio to Gemini. Tap to reconnect.');
          }
        };

        const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: GEMINI_API_VERSION } });
        sessionSetupTimerRef.current = setTimeout(() => {
          fail(
            `Gemini did not start ${geminiModel}. Check your network or choose another Live model in Settings.`,
          );
        }, SESSION_SETUP_TIMEOUT_MS);

        const session = await ai.live.connect({
          model: geminiModel,
          config: {
            responseModalities: [Modality.AUDIO],
            realtimeInputConfig: {
              automaticActivityDetection: { silenceDurationMs: END_OF_SPEECH_SILENCE_MS },
            },
            thinkingConfig:
              geminiModel === GEMINI_4_LIVE
                ? { thinkingLevel: ThinkingLevel.MINIMAL }
                : extendedThinking
                  ? { thinkingLevel: ThinkingLevel.LOW }
                  : undefined,
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: currentSettings.voiceName } },
            },
            systemInstruction: {
              parts: [
                {
                  text: `You are ${currentSettings.deviceName}, a friendly voice tutor built by Atharv, Pruthviraj, and Abhilesh (Professor Vikramsinh Saste). Speak naturally in simple Marathi, English, or a mix, following the user. Answer the last question directed at you in one or two sentences. Ignore background chatter. Speak the answer directly without narrating reasoning, instructions, or tools.

Begin explaining right away. Always call show_visual when the user asks to see an image, picture, or diagram. Also use it when a visual helps teach a new topic. Pass a short, specific image search phrase and continue speaking while the image loads. Use check_visual for questions about the image on screen. Use close_visual when the topic changes and the image is no longer relevant.

${
  geminiGoogleSearch
    ? 'Use Google Search for requests needing current information or web sources. Answer ordinary conversation and general knowledge directly.'
    : 'If the user asks for current information that you cannot verify, say so briefly.'
}`,
                },
              ],
            },
            tools: [
              ...(geminiGoogleSearch ? [{ googleSearch: {} }] : []),
              {
                functionDeclarations: [
                  {
                    name: 'show_visual',
                    behavior: toolBehavior,
                    description:
                      "Queues a relevant image for the user's screen while the voice explanation continues.",
                    parameters: {
                      type: Type.OBJECT,
                      properties: {
                        topic: {
                          type: Type.STRING,
                          description:
                            'A short, specific image search phrase, in English when possible, such as "photosynthesis diagram" or "human heart anatomy".',
                        },
                      },
                      required: ['topic'],
                    },
                  },
                  {
                    name: 'close_visual',
                    behavior: toolBehavior,
                    description: 'Closes the image panel on the screen.',
                    parameters: { type: Type.OBJECT, properties: {} },
                  },
                  {
                    name: 'check_visual',
                    behavior: toolBehavior,
                    description: 'Checks what image is currently displayed on the screen.',
                    parameters: { type: Type.OBJECT, properties: {} },
                  },
                ],
              },
            ],
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (!isCurrentSession()) return;
              if (message.setupComplete) {
                setupComplete = true;
                markReady();
              }
              if (!isConnectedRef.current) return;

              const calls = message.toolCall?.functionCalls;
              if (calls?.length) {
                const functionResponses = calls.map(({ id, name, args }) => {
                  let result: string;
                  if (name === 'show_visual') {
                    const topic = typeof args?.topic === 'string' ? args.topic.trim() : '';
                    if (topic) void triggerImageSearch(topic, isCurrentSession);
                    result = topic
                      ? 'Image search queued. Give the spoken explanation while the app loads the image.'
                      : 'No image search topic provided.';
                  } else if (name === 'close_visual') {
                    closeVisual();
                    result = 'Closed.';
                  } else if (name === 'check_visual') {
                    const current = visualContextRef.current;
                    result = current?.imageUrl
                      ? `Image titled "${current.title}". URL: ${current.imageUrl}. ${current.explanation ?? ''}`
                      : current?.active
                        ? 'The image is loading.'
                        : 'No image currently on screen.';
                  } else {
                    result = 'Unknown tool.';
                  }
                  return { id, name, response: { result } };
                });
                try {
                  sessionRef.current?.sendToolResponse({ functionResponses });
                } catch {
                  /* The socket is closing. */
                }
              }

              // The Gemini API sends this field on background-reasoning sessions.
              const serverContent = message.serverContent as
                | (LiveServerContent & {
                    interactionStatus?: 'IN_PROGRESS' | 'IDLE';
                  })
                | undefined;
              const interactionStatus = serverContent?.interactionStatus;
              if (interactionStatus === 'IN_PROGRESS') {
                interactionInProgressRef.current = true;
                isTurnCompleteRef.current = false;
                if (activeSourcesRef.current.size === 0) setStatus('thinking');
              } else if (interactionStatus === 'IDLE') {
                interactionInProgressRef.current = false;
              }

              if (serverContent?.modelTurn?.parts) {
                for (const part of serverContent.modelTurn.parts) {
                  const audioData = part.inlineData?.data;
                  if (audioData && part.inlineData?.mimeType?.startsWith('audio/pcm')) {
                    isTurnCompleteRef.current = false;
                    setStatus('speaking');

                    const ctx = outputCtx;
                    const now = ctx.currentTime;
                    if (nextStartTimeRef.current < now) nextStartTimeRef.current = now;

                    const audioBuffer = decodeAudioBuffer(
                      base64Decode(audioData),
                      ctx,
                      AUDIO_SAMPLE_RATE_OUTPUT,
                      1,
                    );
                    const source = ctx.createBufferSource();
                    source.buffer = audioBuffer;

                    const gainNode = ctx.createGain();
                    gainNode.gain.value = (settingsRef.current.volume / 100) * 4.0;
                    source.connect(gainNode);
                    gainNode.connect(ctx.destination);

                    activeSourcesRef.current.add(source);

                    source.onended = () => {
                      activeSourcesRef.current.delete(source);
                      if (isCurrentSession() && activeSourcesRef.current.size === 0) {
                        if (isTurnCompleteRef.current) transitionToListening();
                        else if (interactionInProgressRef.current) setStatus('thinking');
                      }
                    };

                    source.start(nextStartTimeRef.current);
                    nextStartTimeRef.current += audioBuffer.duration;
                  }

                  if (part.text) {
                    isTurnCompleteRef.current = false;
                    textBufferRef.current += part.text;
                    console.log('AI Text Output:', part.text);
                  }
                }
              }

              if (
                interactionStatus === 'IDLE' ||
                (serverContent?.turnComplete && !interactionInProgressRef.current)
              ) {
                isTurnCompleteRef.current = true;
                if (activeSourcesRef.current.size === 0) {
                  transitionToListening();
                }
                // Reset text buffer at the end of the turn
                textBufferRef.current = '';
              }

              if (serverContent?.interrupted) {
                interactionInProgressRef.current = false;
                isTurnCompleteRef.current = true;
                stopActiveAudio();
                if (postSpeechTimerRef.current) {
                  clearTimeout(postSpeechTimerRef.current);
                  postSpeechTimerRef.current = null;
                }
                setStatus('listening');
              }
            },
            onclose: (e: CloseEvent) => {
              if (!isCurrentSession()) return;
              const reason = e.reason?.trim().replaceAll(apiKey, '[redacted]');
              if (reason && /quota|billing|rate limit|resource[_ ]exhausted/i.test(reason)) {
                if (geminiGoogleSearch) {
                  startSessionRef.current(true, true);
                  return;
                }
                fail(
                  `Google returned a quota error for ${geminiModel}. Check the project’s Live API limits in AI Studio.`,
                );
                return;
              }
              const detail =
                reason ||
                (readyAt === undefined
                  ? 'Check your API key, network, and selected Live model in Settings.'
                  : 'Tap to reconnect.');
              fail(`Gemini closed ${geminiModel} (code ${e.code}). ${detail}`);

              // Retry established sessions on normal expiry or transient transport failures.
              if (readyAt !== undefined && [1000, 1001, 1006, 1011, 1012, 1013].includes(e.code)) {
                if (Date.now() - readyAt >= 15000) reconnectAttemptsRef.current = 0;
                scheduleReconnect(skipWebSearch);
              }
            },
          },
        });

        if (!isCurrentSession()) {
          session.close();
          return;
        }
        sessionRef.current = session;
        markReady();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          fail('Microphone permission was denied. Allow microphone access and tap to retry.');
        } else if (
          err instanceof DOMException &&
          ['NotFoundError', 'NotReadableError'].includes(err.name)
        ) {
          fail('The microphone is unavailable. Check that it is connected and try again.');
        } else {
          const detail = err instanceof Error && err.message ? err.message : 'Tap to try again.';
          fail(apiKey ? detail.replaceAll(apiKey, '[redacted]') : detail);
        }
      }
    },
    [
      closeVisual,
      endSession,
      stopActiveAudio,
      transitionToListening,
      scheduleReconnect,
      triggerImageSearch,
    ],
  );

  useEffect(() => {
    startSessionRef.current = startSession;
  }, [startSession]);

  useEffect(() => {
    return () => {
      endSession();
      void inputContextRef.current?.close().catch(() => {});
      void outputContextRef.current?.close().catch(() => {});
      inputContextRef.current = null;
      outputContextRef.current = null;
    };
  }, [endSession]);

  const handleInteraction = useCallback(() => {
    if (sessionStartingRef.current) return;
    if (!isConnectedRef.current) {
      reconnectAttemptsRef.current = 0;
      void startSession();
      return;
    }
    void inputContextRef.current?.resume().catch(() => {});
    void outputContextRef.current?.resume().catch(() => {});
  }, [startSession]);

  const handleScreenTap = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      // Only handle double tap to open settings if clicking empty space (not a button)
      const target = e.target as HTMLElement;
      if (target.closest('button')) return;

      const now = Date.now();
      const timeSinceLastTap = now - lastTapRef.current;
      lastTapRef.current = now;

      if (timeSinceLastTap < 400 && timeSinceLastTap > 50) {
        e.preventDefault();
        e.stopPropagation();
        setIsSettingsOpen(true);
        return;
      }

      handleInteraction();
    },
    [handleInteraction],
  );

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsSettingsOpen(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        isSettingsOpen ||
        e.repeat ||
        (e.target instanceof HTMLElement &&
          e.target.closest('button, input, select, textarea, [contenteditable]'))
      )
        return;
      if (e.key === 'Enter' || e.key === ' ') {
        handleInteraction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleInteraction, isSettingsOpen]);

  const handleReboot = useCallback(
    (newSettings: Settings) => {
      setIsSettingsOpen(false);
      settingsRef.current = newSettings;
      setSettings(newSettings);
      reconnectAttemptsRef.current = 0;
      void startSession(true);
    },
    [startSession],
  );

  const statusLabel =
    status === 'idle'
      ? 'TAP TO START'
      : status === 'listening'
        ? 'LISTENING'
        : status === 'speaking'
          ? 'SPEAKING'
          : status === 'connecting'
            ? 'CONNECTING'
            : status === 'thinking'
              ? 'PROCESSING'
              : 'ERROR';
  const statusDotColor =
    status === 'listening'
      ? 'bg-emerald-400'
      : status === 'speaking'
        ? 'bg-cyan-400'
        : status === 'thinking' || status === 'connecting'
          ? 'bg-amber-400'
          : status === 'error'
            ? 'bg-red-400'
            : 'bg-zinc-600';
  const statusGlow =
    status === 'listening'
      ? 'shadow-[0_0_6px_rgba(52,211,153,0.8)]'
      : status === 'speaking'
        ? 'shadow-[0_0_6px_rgba(34,211,238,0.8)]'
        : '';
  const showSearchStatus = webSearchPaused && !errorMessage;

  return (
    <div
      className="relative h-[100dvh] w-full flex flex-col items-center justify-center bg-black overflow-hidden select-none"
      onClick={handleScreenTap}
      onContextMenu={handleContextMenu}
    >
      {/* Top bar */}
      <div
        className={clsx(
          'absolute top-0 left-0 z-50 flex items-center justify-between px-2 py-2 pointer-events-none transition-all duration-300',
          visualContext?.active ? 'md:right-1/2 right-0' : 'right-0',
        )}
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div
          className="flex items-center gap-2 pointer-events-auto"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            aria-label="Minimize to Desktop"
            onClick={(e) => {
              e.stopPropagation();
              window.electronAPI?.minimize();
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-2xl transition-all active:scale-95 border-2 border-zinc-600 shadow-lg shadow-black/50"
          >
            <span className="text-[11px] font-bold uppercase tracking-wide">Desktop</span>
          </button>
        </div>

        <div
          className={clsx(
            'relative flex items-center pointer-events-auto',
            showSearchStatus ? 'gap-1 sm:gap-2' : 'gap-2',
          )}
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {showSearchStatus && <WebSearchStatus />}
          <button
            aria-label={isMuted ? 'Resume Microphone' : 'Pause Microphone'}
            onClick={(e) => {
              e.stopPropagation();
              const muted = !isMutedRef.current;
              isMutedRef.current = muted;
              setIsMuted(muted);
              if (muted && isConnectedRef.current) {
                try {
                  sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
                } catch {
                  /* The socket is closing. */
                }
              }
            }}
            title={isMuted ? 'Resume Microphone' : 'Pause Microphone'}
            className={clsx(
              'w-10 h-10 flex items-center justify-center rounded-xl transition-colors border-2',
              isMuted
                ? 'bg-amber-600 hover:bg-amber-500 border-amber-400 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-zinc-300 hover:text-white',
            )}
          >
            {isMuted ? (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="1" y1="1" x2="23" y2="23"></line>
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"></path>
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"></path>
                <line x1="12" y1="19" x2="12" y2="23"></line>
                <line x1="8" y1="23" x2="16" y2="23"></line>
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                <line x1="12" y1="19" x2="12" y2="22"></line>
              </svg>
            )}
          </button>
          <button
            aria-label="Open Settings"
            onClick={(e) => {
              e.stopPropagation();
              setIsSettingsOpen(true);
            }}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-zinc-700 transition-colors border-2 border-zinc-600"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              className="text-zinc-300"
              aria-hidden="true"
            >
              <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" stroke="currentColor" strokeWidth="2" />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </button>
          <button
            aria-label="Toggle Fullscreen"
            onClick={(e) => {
              e.stopPropagation();
              window.electronAPI?.maximizeToggle();
            }}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-zinc-700 transition-colors border-2 border-zinc-600"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              className="text-zinc-300"
              aria-hidden="true"
            >
              <path
                d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            aria-label="Close Application"
            onClick={(e) => {
              e.stopPropagation();
              if (window.electronAPI) {
                window.electronAPI.close();
              } else {
                try {
                  CapacitorApp.exitApp();
                } catch (_) {
                  // Fallbacks if they haven't rebuilt the APK yet
                  if (navigator.app) {
                    navigator.app.exitApp();
                  } else {
                    window.close();
                  }
                }
              }
            }}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-800 hover:bg-red-600 transition-colors border-2 border-zinc-600"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 18 18"
              className="text-zinc-300"
              aria-hidden="true"
            >
              <line
                x1="4"
                y1="4"
                x2="14"
                y2="14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <line
                x1="14"
                y1="4"
                x2="4"
                y2="14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      <SplitRobotLayout
        isSplitView={!!visualContext?.active}
        leftPanel={
          <RobotFacePanel
            status={status}
            settings={settings}
            errorMessage={errorMessage}
            statusLabel={statusLabel}
            statusDotColor={statusDotColor}
            statusGlow={statusGlow}
          />
        }
        rightPanel={
          <VisualContextPanel context={visualContext} status={visualStatus} onClose={closeVisual} />
        }
      />

      {isSettingsOpen && (
        <SettingsMenu
          settings={settings}
          onClose={() => setIsSettingsOpen(false)}
          onUpdate={handleUpdateSettings}
          onReboot={handleReboot}
        />
      )}
    </div>
  );
};

export default App;
