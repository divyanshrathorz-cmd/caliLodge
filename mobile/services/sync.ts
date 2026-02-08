import { api } from './api';
import { getDb } from '@/lib/db';
import type { Transaction } from './transactions';
import type { Reminder } from './reminders';

type RemoteTransaction = {
  _id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  date: string;
  description?: string;
  receipt?: string | null;
};

type RemoteReminder = {
  _id: string;
  title: string;
  description?: string;
  reminderDate: string;
  reminderTime: string;
  category?: string;
  recurring: 'none' | 'daily' | 'weekly' | 'monthly';
  completed: boolean;
  priority: 'high' | 'medium' | 'low';
  eventTime?: string;
  notificationIntervals?: number[];
};

/**
 * Sync local transactions with remote backend.
 * Local is always the source of truth for UX; this is best-effort backup.
 */
export async function syncTransactionsOnce(): Promise<void> {
  const db = await getDb();

  // Push local dirty rows first.
  const dirtyRows = await db.getAllAsync<
    Transaction[]
  >(`SELECT * FROM transactions WHERE dirty = 1;`);

  for (const row of dirtyRows) {
    try {
      if (!row.remote_id && !row.deleted) {
        // New local transaction -> create remotely
        const payload: Omit<RemoteTransaction, '_id'> = {
          type: row.type,
          category: row.category,
          amount: row.amount,
          date: row.date,
          description: row.description ?? undefined,
          receipt: row.receipt_uri ?? null,
        };
        const res = await api.post<RemoteTransaction>('/transactions', payload);
        await db.runAsync(
          `UPDATE transactions SET remote_id = ?, dirty = 0 WHERE id = ?;`,
          [res.data._id, row.id],
        );
      } else if (row.remote_id && row.deleted) {
        // Deleted locally & exists remotely -> delete remote
        await api.delete(`/transactions/${row.remote_id}`);
        await db.runAsync(`DELETE FROM transactions WHERE id = ?;`, [row.id]);
      } else if (row.remote_id && !row.deleted) {
        // Updated locally & exists remotely -> update remote
        const payload: Partial<RemoteTransaction> = {
          type: row.type,
          category: row.category,
          amount: row.amount,
          date: row.date,
          description: row.description ?? undefined,
          receipt: row.receipt_uri ?? null,
        };
        await api.put(`/transactions/${row.remote_id}`, payload);
        await db.runAsync(`UPDATE transactions SET dirty = 0 WHERE id = ?;`, [row.id]);
      }
    } catch {
      // Ignore individual failures; we don't want to block the user.
    }
  }

  // Pull remote transactions and upsert locally (only for rows linked via remote_id or missing locally).
  try {
    const res = await api.get<RemoteTransaction[]>('/transactions');
    const remoteList = res.data;

    await db.withTransactionAsync(async (tx) => {
      for (const remote of remoteList) {
        const local = await tx.getFirstAsync<Transaction>(
          `SELECT * FROM transactions WHERE remote_id = ?;`,
          [remote._id],
        );

        if (!local) {
          // Insert new remote transaction locally as clean (not dirty).
          await tx.runAsync(
            `
              INSERT INTO transactions (
                remote_id, type, category, amount, date, description, receipt_uri,
                created_at, updated_at, dirty, deleted
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), 0, 0);
            `,
            [
              remote._id,
              remote.type,
              remote.category,
              remote.amount,
              remote.date,
              remote.description ?? null,
              remote.receipt ?? null,
            ],
          );
        }
      }
    });
  } catch {
    // Network errors or unauthenticated; ignore.
  }
}

export async function syncRemindersOnce(): Promise<void> {
  const db = await getDb();

  const dirtyRows = await db.getAllAsync<
    Reminder[]
  >(`SELECT * FROM reminders WHERE dirty = 1;`);

  for (const row of dirtyRows) {
    try {
      if (!row.remote_id && !row.deleted) {
        const payload: Omit<RemoteReminder, '_id'> = {
          title: row.title,
          description: row.description ?? undefined,
          reminderDate: row.reminder_date,
          reminderTime: row.reminder_time,
          category: row.category ?? undefined,
          recurring: row.recurring,
          completed: !!row.completed,
          priority: row.priority,
          eventTime: row.event_time ?? undefined,
          notificationIntervals:
            (row.notification_intervals &&
              (JSON.parse(row.notification_intervals) as number[])) ??
            undefined,
        };
        const res = await api.post<RemoteReminder>('/reminders', payload);
        await db.runAsync(
          `UPDATE reminders SET remote_id = ?, dirty = 0 WHERE id = ?;`,
          [res.data._id, row.id],
        );
      } else if (row.remote_id && row.deleted) {
        await api.delete(`/reminders/${row.remote_id}`);
        await db.runAsync(`DELETE FROM reminders WHERE id = ?;`, [row.id]);
      } else if (row.remote_id && !row.deleted) {
        const payload: Partial<RemoteReminder> = {
          title: row.title,
          description: row.description ?? undefined,
          reminderDate: row.reminder_date,
          reminderTime: row.reminder_time,
          category: row.category ?? undefined,
          recurring: row.recurring,
          completed: !!row.completed,
          priority: row.priority,
          eventTime: row.event_time ?? undefined,
          notificationIntervals:
            (row.notification_intervals &&
              (JSON.parse(row.notification_intervals) as number[])) ??
            undefined,
        };
        await api.put(`/reminders/${row.remote_id}`, payload);
        await db.runAsync(`UPDATE reminders SET dirty = 0 WHERE id = ?;`, [row.id]);
      }
    } catch {
      // Ignore; will retry next sync.
    }
  }

  try {
    const res = await api.get<RemoteReminder[]>('/reminders');
    const remoteList = res.data;

    await db.withTransactionAsync(async (tx) => {
      for (const remote of remoteList) {
        const local = await tx.getFirstAsync<Reminder>(
          `SELECT * FROM reminders WHERE remote_id = ?;`,
          [remote._id],
        );

        if (!local) {
          await tx.runAsync(
            `
              INSERT INTO reminders (
                remote_id, title, description, reminder_date, reminder_time, category, recurring,
                email_sent, completed, priority, event_time, notification_intervals,
                scheduled_notification_ids, created_at, updated_at, dirty, deleted
              )
              VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, '[]', datetime('now'), datetime('now'), 0, 0);
            `,
            [
              remote._id,
              remote.title,
              remote.description ?? null,
              remote.reminderDate,
              remote.reminderTime,
              remote.category ?? null,
              remote.recurring,
              remote.completed ? 1 : 0,
              remote.priority,
              remote.eventTime ?? null,
              JSON.stringify(remote.notificationIntervals ?? []),
            ],
          );
        }
      }
    });
  } catch {
    // Ignore network/auth issues.
  }
}

export async function syncAllOnce(): Promise<void> {
  await Promise.allSettled([syncTransactionsOnce(), syncRemindersOnce()]);
}

