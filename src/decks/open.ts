import { router } from 'expo-router';

import { destination } from './view';

/** Opens a scan where it makes sense to land: its deck, its check screen or its solution. */
export function openScan(s: Parameters<typeof destination>[0]) {
  const { screen, sourceId } = destination(s);
  if (screen === 'deck') router.push({ pathname: '/deck/[sourceId]', params: { sourceId } });
  else if (screen === 'check') router.push({ pathname: '/check/[sourceId]', params: { sourceId } });
  else router.push({ pathname: '/problem/[sourceId]', params: { sourceId } });
}
