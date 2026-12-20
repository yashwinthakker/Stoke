// Loads Apple's HealthKit bridge only where it exists: an iPhone build of Stoke.
// Expo Go and the web preview don't include it, so there the app runs without
// Apple Health instead of crashing.
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

type HealthKitModule = typeof import('@kingstinct/react-native-healthkit');

let cached: HealthKitModule | null | undefined;

export function healthKit(): HealthKitModule | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'ios' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const hk = require('@kingstinct/react-native-healthkit') as HealthKitModule;
    cached = hk.isHealthDataAvailable() ? hk : null;
  } catch {
    cached = null;
  }
  return cached;
}
