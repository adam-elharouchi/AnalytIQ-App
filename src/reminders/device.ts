/** The phone side of reminders: permission, scheduling, cancelling. */
import * as Notifications from 'expo-notifications';
import { AndroidImportance, SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Reminder } from './plan';

const CHANNEL = 'reminders';

/** Shown even while the app is open, so a test reminder is visible. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type Permission = 'granted' | 'denied' | 'undetermined';

export type ReminderDevice = {
  permission(): Promise<Permission>;
  /** Shows the system prompt if it has not been answered; returns the answer. */
  requestPermission(): Promise<Permission>;
  cancelAll(): Promise<void>;
  schedule(r: Reminder): Promise<void>;
};

const asPermission = (s: { granted: boolean; canAskAgain: boolean }): Permission =>
  s.granted ? 'granted' : s.canAskAgain ? 'undetermined' : 'denied';

export const phoneReminders: ReminderDevice = {
  async permission() {
    return asPermission(await Notifications.getPermissionsAsync());
  },
  async requestPermission() {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Review reminders',
        importance: AndroidImportance.DEFAULT,
      });
    }
    return asPermission(await Notifications.requestPermissionsAsync());
  },
  async cancelAll() {
    // The app schedules nothing else, so all of them are reminders.
    await Notifications.cancelAllScheduledNotificationsAsync();
  },
  async schedule(r) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { open: '/review' } },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    });
  },
};
