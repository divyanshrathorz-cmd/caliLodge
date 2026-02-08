import { getDb, queueDbOperation } from '@/lib/db';
import {
  cancelNotifications,
  scheduleReminderNotification,
  type ReminderNotificationOptions,
} from '@/lib/notifications';

export type ReminderRecurring = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderPriority = 'high' | 'medium' | 'low';

export type Reminder = {
  id: number;
  remote_id: string | null;
  title: string;
  description: string | null;
  reminder_date: string;
  reminder_time: string;
  category: string | null;
  recurring: ReminderRecurring;
  email_sent: number;
  completed: number;
  failed: number;
  priority: ReminderPriority;
  event_time: string | null;
  notification_intervals: string | null;
  scheduled_notification_ids: string | null;
  followup_notification_ids: string | null;
  alert_type: 'notification' | 'alarm';
  notes: string | null;
  created_at: string;
  updated_at: string;
  dirty: number;
  deleted: number;
};

export type NewReminderInput = {
  title: string;
  description?: string;
  reminder_date: string; // YYYY-MM-DD
  reminder_time: string; // HH:mm
  event_time?: string; // HH:mm
  category?: string;
  recurring?: ReminderRecurring;
  priority?: ReminderPriority;
  notificationIntervals?: number[];
};

function buildEventDate(reminder_date: string, time: string | undefined): Date {
  const base = new Date(reminder_date);
  const [hourStr, minuteStr] = (time ?? '09:00').split(':');
  base.setHours(Number(hourStr), Number(minuteStr), 0, 0);
  return base;
}

export async function createReminder(input: NewReminderInput): Promise<Reminder> {
  return queueDbOperation(async (db) => {
    const nowIso = new Date().toISOString();

    const eventTime = input.event_time ?? input.reminder_time;
    // Always send notifications at 2 hours, 15 minutes, and 0 minutes before
    const intervals = [120, 15, 0];

    const mainEventDate = buildEventDate(input.reminder_date, eventTime);

    const notificationIds: string[] = [];

    // Schedule pre-event notifications
    for (const minutesBefore of intervals) {
      const notifyDate = new Date(mainEventDate.getTime() - minutesBefore * 60_000);
      if (notifyDate.getTime() <= Date.now()) {
        continue;
      }

      try {
        // Always use standard notifications (not alarm)
        const opts: ReminderNotificationOptions = {
          title: input.title,
          body: input.description,
          date: notifyDate,
          recurring: input.recurring ?? 'none',
          isAlarm: false,
        };

        const id = await scheduleReminderNotification(opts);
        notificationIds.push(id);
      } catch (e) {
        console.error('Failed to schedule notification:', e);
      }
    }

    // Schedule follow-up notifications at 2h, 4h, 8h after event time
    const followupIds: string[] = [];
    const followupIntervals = [120, 240, 480]; // 2h, 4h, 8h in minutes

    for (const minutesAfter of followupIntervals) {
      const followupDate = new Date(mainEventDate.getTime() + minutesAfter * 60_000);

      try {
        const opts: ReminderNotificationOptions = {
          title: `Reminder Check-in: ${input.title}`,
          body: 'Have you completed this reminder? Tap to mark as done.',
          date: followupDate,
          recurring: 'none',
          isAlarm: false,
        };

        const id = await scheduleReminderNotification(opts);
        followupIds.push(id);
      } catch (e) {
        console.error('Failed to schedule follow-up notification:', e);
      }
    }

    const result = await db.runAsync(
      `
        INSERT INTO reminders (
          title,
          description,
          reminder_date,
          reminder_time,
          category,
          recurring,
          email_sent,
          completed,
          priority,
          event_time,
          notification_intervals,
          scheduled_notification_ids,
          followup_notification_ids,
          alert_type,
          created_at,
          updated_at,
          dirty,
          deleted
        )
        VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0);
      `,
      [
        input.title,
        input.description ?? null,
        input.reminder_date,
        input.reminder_time,
        input.category ?? null,
        input.recurring ?? 'none',
        input.priority ?? 'medium',
        eventTime ?? null,
        JSON.stringify(intervals),
        JSON.stringify(notificationIds),
        JSON.stringify(followupIds),
        'notification',
        nowIso,
        nowIso,
      ],
    );

    const id = result.lastInsertRowId as number;
    const row = await db.getFirstAsync<Reminder>(`SELECT * FROM reminders WHERE id = ?;`, [id]);
    if (!row) {
      throw new Error('Failed to read back newly inserted reminder');
    }
    return row;
  });
}

export async function toggleReminderCompleted(id: number): Promise<Reminder> {
  return queueDbOperation(async (db) => {
    const existing = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ? AND deleted = 0;`,
      [id],
    );

    if (!existing) {
      throw new Error('Reminder not found');
    }

    const nextCompleted = existing.completed ? 0 : 1;
    const nowIso = new Date().toISOString();

    await db.runAsync(
      `
        UPDATE reminders
        SET completed = ?, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
      [nextCompleted, nowIso, id],
    );

    const updated = await db.getFirstAsync<Reminder>(`SELECT * FROM reminders WHERE id = ?;`, [id]);
    if (!updated) {
      throw new Error('Failed to read back updated reminder');
    }
    return updated;
  });
}

export async function deleteReminder(id: number): Promise<void> {
  return queueDbOperation(async (db) => {
    const existing = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ? AND deleted = 0;`,
      [id],
    );

    if (!existing) {
      return;
    }

    const ids =
      (existing.scheduled_notification_ids &&
        (JSON.parse(existing.scheduled_notification_ids) as string[])) ||
      [];

    if (ids.length > 0) {
      await cancelNotifications(ids);
    }

    const nowIso = new Date().toISOString();

    await db.runAsync(
      `
        UPDATE reminders
        SET deleted = 1, dirty = 1, updated_at = ?
        WHERE id = ?;
      `,
      [nowIso, id],
    );
  });
}

export async function getUpcomingReminders(limit = 50): Promise<Reminder[]> {
  return queueDbOperation(async (db) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const todayIso = `${year}-${month}-${day}`;
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    console.log(`🔍 Fetching upcoming reminders - Date: ${todayIso}, Time: ${currentTime}`);

    const results = await db.getAllAsync<Reminder[]>(
      `
        SELECT *
        FROM reminders
        WHERE deleted = 0
          AND completed = 0
          AND failed = 0
          AND (
            reminder_date > ?
            OR (reminder_date = ? AND reminder_time > ?)
          )
        ORDER BY reminder_date ASC, reminder_time ASC
        LIMIT ?;
      `,
      [todayIso, todayIso, currentTime, limit],
    );
    
    console.log(`✅ Found ${results.length} upcoming reminders:`);
    results.forEach(r => {
      console.log(`  - "${r.title}" at ${r.reminder_date} ${r.reminder_time} (should be > ${currentTime})`);
    });
    
    return results;
  });
}

export async function getAllReminders(limit = 100): Promise<Reminder[]> {
  return queueDbOperation(async (db) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const todayIso = `${year}-${month}-${day}`;
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    console.log(`🔍 Fetching history reminders - Date: ${todayIso}, Time: ${currentTime}`);
    
    const results = await db.getAllAsync<Reminder[]>(
      `
        SELECT *
        FROM reminders
        WHERE deleted = 0
          AND (
            completed = 1
            OR failed = 1
            OR reminder_date < ?
            OR (reminder_date = ? AND reminder_time <= ?)
          )
        ORDER BY reminder_date DESC, reminder_time DESC
        LIMIT ?;
      `,
      [todayIso, todayIso, currentTime, limit],
    );
    
    console.log(`✅ Found ${results.length} history items:`);
    results.forEach(r => {
      const status = r.completed ? 'completed' : r.failed ? 'failed' : 'past';
      console.log(`  - "${r.title}" at ${r.reminder_date} ${r.reminder_time} [${status}] (should be <= ${currentTime} or done)`);
    });
    
    return results;
  });
}

export async function toggleReminderCompletion(id: number): Promise<Reminder> {
  return queueDbOperation(async (db) => {
    const existing = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ? AND deleted = 0;`,
      [id],
    );

    if (!existing) {
      throw new Error('Reminder not found');
    }

    const newCompleted = existing.completed === 1 ? 0 : 1;
    const nowIso = new Date().toISOString();

    // If marking as completed, cancel all notifications and clear failed status
    if (newCompleted === 1) {
      // Cancel scheduled notifications
      if (existing.scheduled_notification_ids) {
        try {
          const scheduledIds = JSON.parse(existing.scheduled_notification_ids) as string[];
          await cancelNotifications(scheduledIds);
        } catch (e) {
          console.error('Failed to cancel scheduled notifications:', e);
        }
      }
      
      // Cancel follow-up notifications
      if (existing.followup_notification_ids) {
        try {
          const followupIds = JSON.parse(existing.followup_notification_ids) as string[];
          await cancelNotifications(followupIds);
        } catch (e) {
          console.error('Failed to cancel follow-up notifications:', e);
        }
      }
    }

    await db.runAsync(
      `
        UPDATE reminders
        SET completed = ?, failed = 0, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
      [newCompleted, nowIso, id],
    );

    const row = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ?;`,
      [id],
    );

    if (!row) {
      throw new Error('Failed to read back updated reminder');
    }

    return row;
  });
}

export async function markReminderAsFailed(id: number): Promise<Reminder> {
  return queueDbOperation(async (db) => {
    const existing = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ? AND deleted = 0;`,
      [id],
    );

    if (!existing) {
      throw new Error('Reminder not found');
    }

    const nowIso = new Date().toISOString();

    // Mark as failed (not completed)
    await db.runAsync(
      `
        UPDATE reminders
        SET failed = 1, completed = 0, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
      [nowIso, id],
    );

    const row = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ?;`,
      [id],
    );

    if (!row) {
      throw new Error('Failed to read back updated reminder');
    }

    return row;
  });
}

export async function updateReminderNotes(id: number, notes: string): Promise<Reminder> {
  // First, ensure notes column exists (outside of queue to avoid lock issues)
  const db = await import('@/lib/db').then(m => m.getDb());
  
  try {
    const tableInfo = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(reminders)`);
    const hasNotesColumn = tableInfo.some(col => col.name === 'notes');
    
    if (!hasNotesColumn) {
      console.log('⚠️ Notes column missing in reminders table, adding it now...');
      await db.execAsync(`ALTER TABLE reminders ADD COLUMN notes TEXT;`);
      console.log('✓ Notes column added successfully to reminders table');
    } else {
      console.log('✓ Notes column already exists in reminders table');
    }
  } catch (e: any) {
    if (!e.message?.includes('duplicate column') && !e.message?.includes('already exists')) {
      console.error('❌ Error checking/adding notes column:', e);
      throw new Error('Database schema error: ' + e.message);
    }
    console.log('✓ Notes column already exists (caught duplicate error)');
  }

  // Now perform the update within the queue
  return queueDbOperation(async (db) => {
    const nowIso = new Date().toISOString();

    await db.runAsync(
      `
        UPDATE reminders
        SET notes = ?, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
      [notes || null, nowIso, id],
    );

    const row = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ?;`,
      [id],
    );

    if (!row) {
      throw new Error('Failed to read back updated reminder');
    }

    return row;
  });
}

export async function hardDeleteReminder(id: number): Promise<void> {
  return queueDbOperation(async (db) => {
    // Cancel any scheduled notifications
    const reminder = await db.getFirstAsync<Reminder>(
      `SELECT * FROM reminders WHERE id = ?;`,
      [id],
    );

    if (reminder) {
      try {
        // Cancel regular notifications
        if (reminder.scheduled_notification_ids) {
          const ids = JSON.parse(reminder.scheduled_notification_ids) as string[];
          await cancelNotifications(ids);
        }
        // Cancel follow-up notifications
        if (reminder.followup_notification_ids) {
          const followupIds = JSON.parse(reminder.followup_notification_ids) as string[];
          await cancelNotifications(followupIds);
        }
      } catch (e) {
        console.error('Failed to cancel notifications:', e);
      }
    }

    // Hard delete from database
    await db.runAsync(`DELETE FROM reminders WHERE id = ?;`, [id]);
  });
}

