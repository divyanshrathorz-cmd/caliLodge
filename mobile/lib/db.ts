import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

type SQLiteDatabase = SQLite.SQLiteDatabase;

const globalDb = globalThis as unknown as {
  _dbPromise: Promise<SQLiteDatabase> | null;
  _operationQueue: Promise<void>;
  _initialized: boolean;
};

if (!globalDb._dbPromise) {
  globalDb._dbPromise = null;
}

if (!globalDb._operationQueue) {
  globalDb._operationQueue = Promise.resolve();
}

if (typeof globalDb._initialized === 'undefined') {
  globalDb._initialized = false;
}

let dbInstance: SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  if (!globalDb._dbPromise) {
    globalDb._dbPromise = SQLite.openDatabaseAsync('calories.db').then((db) => {
      dbInstance = db;
      return db;
    });
  }

  return globalDb._dbPromise;
}

/**
 * Queue a database operation to prevent concurrent access issues on web platform.
 * This ensures operations are executed sequentially, avoiding the
 * "Access Handles cannot be created if there is another open Access Handle" error.
 */
export async function queueDbOperation<T>(
  operation: (db: SQLiteDatabase) => Promise<T>
): Promise<T> {
  // Create a new promise that will be added to the queue
  let resolver: (value: T) => void;
  let rejecter: (error: any) => void;

  const resultPromise = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rejecter = reject;
  });

  // Chain this operation to the existing queue
  const previousQueue = globalDb._operationQueue;

  globalDb._operationQueue = previousQueue
    .then(async () => {
      try {
        const db = await getDb();
        const result = await operation(db);
        resolver(result);
      } catch (error) {
        rejecter(error);
        throw error; // Re-throw to maintain queue error state
      }
    })
    .catch(() => { }); // Catch to prevent unhandled rejection, actual error is handled above

  return resultPromise;
}

// Ensure we close the database on reload to release the OPFS lock (web only)
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (dbInstance) {
      dbInstance.closeAsync().catch(() => { });
    }
  });
}

/**
 * Initialize the local SQLite schema.
 *
 * This supports calorie tracking with FoodEntry, Reminder, and Receipt models
 * while adding local-first fields like dirty/deleted flags and optional remote_id
 * for future sync.
 */
export async function initDb(): Promise<void> {
  if (globalDb._initialized) {
    return;
  }

  return queueDbOperation(async (db) => {
    if (globalDb._initialized) {
      return;
    }

    await db.execAsync(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS food_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        remote_id TEXT,
        type TEXT NOT NULL CHECK (type IN ('consumed','burned')),
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        date TEXT NOT NULL, -- ISO string
        description TEXT,
        photo_uri TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        dirty INTEGER NOT NULL DEFAULT 1,
        deleted INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_food_entries_date ON food_entries(date DESC);

      CREATE TABLE IF NOT EXISTS reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        remote_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        reminder_date TEXT NOT NULL,
        reminder_time TEXT NOT NULL,
        category TEXT,
        recurring TEXT NOT NULL DEFAULT 'none', -- 'none' | 'daily' | 'weekly' | 'monthly'
        email_sent INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        failed INTEGER NOT NULL DEFAULT 0, -- 1 if marked as failed
        priority TEXT NOT NULL DEFAULT 'medium', -- 'high' | 'medium' | 'low'
        event_time TEXT,
        notification_intervals TEXT, -- JSON-encoded number[]
        scheduled_notification_ids TEXT, -- JSON-encoded string[]
        alert_type TEXT NOT NULL DEFAULT 'notification', -- 'notification' | 'alarm'
        followup_notification_ids TEXT, -- JSON-encoded string[]
        notes TEXT, -- User notes about completion/failure
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        dirty INTEGER NOT NULL DEFAULT 1,
        deleted INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_reminders_date ON reminders(reminder_date);

      CREATE TABLE IF NOT EXISTS receipts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        remote_id TEXT,
        food_entry_id INTEGER,
        image_uri TEXT NOT NULL,
        file_name TEXT NOT NULL,
        date TEXT NOT NULL,
        description TEXT,
        amount REAL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        dirty INTEGER NOT NULL DEFAULT 1,
        deleted INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (food_entry_id) REFERENCES food_entries(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_receipts_date ON receipts(date);
    `);

    // Add missing columns to existing tables if they don't exist
    try {
      await db.execAsync(`
        ALTER TABLE reminders ADD COLUMN alert_type TEXT NOT NULL DEFAULT 'notification';
      `);
    } catch (e: any) {
      // Column already exists, ignore only duplicate column error
      if (!e.message?.includes('duplicate column')) {
        console.error('Failed to add alert_type column:', e);
      }
    }

    try {
      await db.execAsync(`
        ALTER TABLE reminders ADD COLUMN followup_notification_ids TEXT;
      `);
    } catch (e: any) {
      // Column already exists, ignore only duplicate column error
      if (!e.message?.includes('duplicate column')) {
        console.error('Failed to add followup_notification_ids column:', e);
      }
    }

    try {
      await db.execAsync(`
        ALTER TABLE reminders ADD COLUMN notes TEXT;
      `);
      console.log('✓ Successfully added notes column to reminders table');
    } catch (e: any) {
      // Column already exists, ignore only duplicate column error
      if (!e.message?.includes('duplicate column')) {
        console.error('❌ Failed to add notes column to reminders:', e);
      } else {
        console.log('✓ Notes column already exists in reminders');
      }
    }

    // Add failed column to reminders table
    try {
      await db.execAsync(`
        ALTER TABLE reminders ADD COLUMN failed INTEGER NOT NULL DEFAULT 0;
      `);
      console.log('✓ Successfully added failed column to reminders table');
    } catch (e: any) {
      if (!e.message?.includes('duplicate column')) {
        console.error('❌ Failed to add failed column to reminders:', e);
      } else {
        console.log('✓ Failed column already exists in reminders');
      }
    }

    // Verify notes and failed columns in reminders
    try {
      const reminderInfo = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(reminders)`);
      const hasReminderNotes = reminderInfo.some(col => col.name === 'notes');
      const hasFailedColumn = reminderInfo.some(col => col.name === 'failed');
      console.log(`📋 Reminders table columns: ${reminderInfo.map(c => c.name).join(', ')}`);
      console.log(`📝 Notes column exists: ${hasReminderNotes}, Failed column exists: ${hasFailedColumn}`);
    } catch (e) {
      console.error('Failed to verify reminders table structure:', e);
    }

    // Drop tasks table if it exists (migration from old schema)
    try {
      await db.execAsync('DROP TABLE IF EXISTS tasks;');
      console.log('✓ Successfully dropped tasks table (simplification migration)');
    } catch (e) {
      console.error('❌ Failed to drop tasks table:', e);
    }

    globalDb._initialized = true;
  });
}

