// One-tap speech to text. On iPhone it uses Apple's speech recogniser (the same one as the
// keyboard's dictation); in the web preview, the browser's. Expo Go doesn't include the
// native part, so there `speechAvailable()` is false and the app falls back to typing.
import Constants, { ExecutionEnvironment } from 'expo-constants';

type SpeechModule = typeof import('expo-speech-recognition');

let cached: SpeechModule | null | undefined;

function speech(): SpeechModule | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as SpeechModule;
    cached = mod.ExpoSpeechRecognitionModule.isRecognitionAvailable() ? mod : null;
  } catch {
    cached = null;
  }
  return cached;
}

export const speechAvailable = () => speech() != null;

export type Listening = { stop: () => void };

/**
 * Starts listening. `onText` gets the words so far (and again when final); `onEnd` fires
 * once when listening stops for any reason. Returns null if speech isn't available or
 * permission was refused (then `onError` explains).
 */
export async function listen(handlers: {
  onText: (text: string, final: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
  /** Words to recognise better, e.g. exercise names. */
  hints?: string[];
}): Promise<Listening | null> {
  const mod = speech();
  if (!mod) {
    handlers.onError('Voice needs the Stoke app from TestFlight. Type it instead.');
    return null;
  }
  const s = mod.ExpoSpeechRecognitionModule;
  const perm = await s.requestPermissionsAsync();
  if (!perm.granted) {
    handlers.onError('Allow the microphone and speech recognition for Stoke in Settings to use voice.');
    return null;
  }
  const subs = [
    s.addListener('result', (e) => handlers.onText(e.results[0]?.transcript ?? '', e.isFinal)),
    s.addListener('error', (e) => {
      // "no-speech" and "aborted" just mean nothing was said or they stopped it.
      if (e.error !== 'no-speech' && e.error !== 'aborted')
        handlers.onError("Couldn't hear that. Try again or type it.");
    }),
    s.addListener('end', () => {
      subs.forEach((x) => x.remove());
      handlers.onEnd();
    }),
  ];
  s.start({
    lang: phoneLanguage(),
    interimResults: true,
    continuous: true,
    addsPunctuation: true,
    contextualStrings: handlers.hints?.slice(0, 100),
  });
  return { stop: () => s.stop() };
}

/** The phone's own language and region (e.g. en-IN), so Indian English and Hinglish are heard as said. */
function phoneLanguage(): string {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale;
    return /^[a-z]{2}-[A-Z]{2}$/.test(tag) ? tag : 'en-US';
  } catch {
    return 'en-US';
  }
}
