/** Runs the foreground sync while signed in, and opens Review from a tapped reminder. */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { api } from '@/api';
import { studentApi } from '@/api/student';
import { refreshNow } from '@/reminders';
import { flushPending } from '@/review/offline';
import { offlineStore } from '@/review/sqliteStore';

import { cameForward, syncOnForeground } from './foreground';

function sync() {
  const calls = studentApi(api);
  const store = offlineStore();
  return syncOnForeground({
    flush: () => flushPending(store, (id, r) => calls.review(id, r)),
    refreshReminders: refreshNow,
  });
}

export function useForegroundSync(signedIn: boolean) {
  const last = useRef(AppState.currentState as string);

  useEffect(() => {
    if (!signedIn) return;
    sync();
    const sub = AppState.addEventListener('change', (next) => {
      if (cameForward(last.current, next)) sync();
      last.current = next;
    });
    return () => sub.remove();
  }, [signedIn]);

  // A reminder tapped while the app runs, or one that launched it.
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!signedIn || !response) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    if (response.notification.request.content.data?.open === '/review') router.push('/review');
  }, [signedIn, response]);
}
