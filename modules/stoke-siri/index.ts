// Siri's key on this phone. The native part exists only in iPhone builds (not Expo Go or web).
import { requireOptionalNativeModule } from 'expo-modules-core';

type Native = { setKey(key: string | null): void; hasKey(): boolean };
const native = requireOptionalNativeModule<Native>('StokeSiri');

export const siriAvailable = () => native != null;
export const hasSiriKey = () => native?.hasKey() ?? false;
export const setSiriKey = (key: string | null) => native?.setKey(key);
