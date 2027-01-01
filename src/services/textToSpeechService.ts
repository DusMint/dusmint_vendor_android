import { speakWithGoogleTts, stopGoogleTts } from '../utils/GoogleSpeech';

/**
 * Safe Text-to-Speech (TTS) Confirmation Service
 * Prefers native Android GoogleSpeech TextToSpeech, with optional expo-speech fallback.
 * Falls back gracefully without crashing if TTS is unavailable on older APK binaries.
 */
let SpeechModule: any = null;
try {
  SpeechModule = require('expo-speech');
} catch {
  SpeechModule = null;
}

export async function speakConfirmationAloud(text: string, language: string = 'hi-IN'): Promise<boolean> {
  if (!text || !text.trim()) return false;

  const nativeSpoken = await speakWithGoogleTts(text, language);
  if (nativeSpoken) {
    return true;
  }

  if (!SpeechModule || typeof SpeechModule.speak !== 'function') {
    return false;
  }

  try {
    if (typeof SpeechModule.isSpeakingAsync === 'function') {
      const speaking = await SpeechModule.isSpeakingAsync();
      if (speaking && typeof SpeechModule.stop === 'function') {
        SpeechModule.stop();
      }
    }

    SpeechModule.speak(text, {
      language,
      pitch: 1.0,
      rate: 0.95,
      onError: (e: any) => {
        console.warn('TTS playback error (voice may be missing on device):', e);
      },
    });
    return true;
  } catch (err) {
    console.warn('TTS speak failed:', err);
    return false;
  }
}

export function stopSpeaking() {
  void stopGoogleTts();
  try {
    if (SpeechModule && typeof SpeechModule.stop === 'function') {
      SpeechModule.stop();
    }
  } catch {}
}
