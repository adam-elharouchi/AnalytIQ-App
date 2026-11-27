import { secureTokenStore } from '@/auth/tokenStore';

import { createApiClient } from './client';
import { API_BASE_URL, APP_VERSION, PLATFORM } from './config';

export { ApiError, NETWORK_MESSAGE } from './client';
export type { ApiClient, UpdateRequired } from './client';

/** The app's single client. Screens call `api.request(...)`. */
export const api = createApiClient({
  baseUrl: API_BASE_URL,
  appVersion: APP_VERSION,
  platform: PLATFORM,
  store: secureTokenStore,
});
