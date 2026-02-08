import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure how notifications are displayed when received in foreground.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function configureNotifications() {
  const { status } = await Notifications.getPermissionsAsync();
  let finalStatus = status;

  if (status !== 'granted') {
    const request = await Notifications.requestPermissionsAsync();
    finalStatus = request.status;
  }

  if (finalStatus !== 'granted') {
    // Permissions denied – local-first logic should still work,
    // but alarms won't show. We silently ignore here.
    return;
  }

  if (Platform.OS === 'android') {
    // Normal reminders channel - uses system default notification sound
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default', // Uses device's default notification sound
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableLights: true,
      lightColor: '#7c3aed',
    });

    // Alarm channel with maximum priority - uses system default alarm sound
    await Notifications.setNotificationChannelAsync('alarms', {
      name: 'Alarms',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default', // Uses device's default alarm sound
      vibrationPattern: [0, 500, 200, 500, 200, 500],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableLights: true,
      lightColor: '#ff0000',
      enableVibrate: true,
      bypassDnd: true, // Allows alarms to bypass Do Not Disturb mode
    });
  }
}

export type ReminderNotificationOptions = {
  id?: string;
  title: string;
  body?: string;
  date: Date;
  recurring?: 'none' | 'daily' | 'weekly' | 'monthly';
  isAlarm?: boolean;
};

/**
 * Schedule a local notification for a reminder.
 * Returns the Expo notification ID so we can cancel/reschedule later.
 */
export async function scheduleReminderNotification(
  options: ReminderNotificationOptions,
): Promise<string> {
  const { title, body, date, recurring = 'none', isAlarm = false } = options;

  const trigger: Notifications.NotificationTriggerInput =
    recurring === 'none'
      ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date }
      : {
          type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
          repeats: true,
          hour: date.getHours(),
          minute: date.getMinutes(),
        };

  const content: Notifications.NotificationContentInput = {
    title,
    body,
    sound: 'default',
    priority: isAlarm ? Notifications.AndroidNotificationPriority.MAX : Notifications.AndroidNotificationPriority.HIGH,
    sticky: isAlarm, // Keep alarm notifications visible
    autoDismiss: !isAlarm, // Alarms require manual dismissal
  };

  // Use different channel for alarms on Android
  if (Platform.OS === 'android' && isAlarm) {
    content.categoryIdentifier = 'alarms';
    content.data = { channelId: 'alarms' };
  }

  return Notifications.scheduleNotificationAsync({
    content,
    trigger,
  });
}

export async function cancelNotifications(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

/**
 * Preview/test a notification sound without scheduling it.
 * Sends an immediate notification that the user can hear.
 */
export async function previewNotificationSound(isAlarm: boolean = false): Promise<void> {
  const content: Notifications.NotificationContentInput = {
    title: isAlarm ? 'Alarm Sound Preview' : 'Notification Sound Preview',
    body: isAlarm ? 'This is how your alarm will sound' : 'This is how your notification will sound',
    sound: 'default',
    priority: isAlarm ? Notifications.AndroidNotificationPriority.MAX : Notifications.AndroidNotificationPriority.HIGH,
    sticky: false,
    autoDismiss: true,
  };

  if (Platform.OS === 'android' && isAlarm) {
    content.categoryIdentifier = 'alarms';
    content.data = { channelId: 'alarms' };
  }

  await Notifications.scheduleNotificationAsync({
    content,
    trigger: null, // Send immediately
  });
}

