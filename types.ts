export type DeviceStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface Settings {
  deviceName: string;
  volume: number;
  sensitivity: number;
  eyeColor: string;
  voiceName: 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir';
  geminiApiKey?: string;
  geminiModel: string;
  geminiGoogleSearch: boolean;
  systemPrompt: string | null;
  serperApiKey?: string;
}

export interface TranscriptionItem {
  text: string;
  sender: 'user' | 'bot';
}

export interface VisualContext {
  title: string;
  explanation: string;
  imageUrl: string;
  thumbnailUrl?: string;
  sourceUrl?: string;
  searchQuery: string;
  imageSource: 'serpapi' | 'fallback' | 'none';
  active: boolean;
}
