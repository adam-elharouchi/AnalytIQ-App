import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * The API server. Production unless a development build sets
 * EXPO_PUBLIC_API_URL (e.g. http://localhost:5001 for a local Flask).
 * Everything goes through /api — the app never renders server HTML.
 */
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://myanalytiq.com').replace(/\/+$/, '');

/**
 * The version baked into the installed binary. The server's 426 gate
 * (D-051) compares against this, so it must be the native version, not
 * an over-the-air update's.
 */
export const APP_VERSION: string =
  Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '0.0.0';

export const PLATFORM: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';
