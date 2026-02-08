import { getDb, queueDbOperation } from '@/lib/db';

export type TransactionType = 'income' | 'expense';

export type Transaction = {
  id: number;
  remote_id: string | null;
  type: TransactionType;
  category: string;
  amount: number;
  date: string; // ISO string
  description: string | null;
  receipt_uri: string | null;
  created_at: string;
  updated_at: string;
  dirty: number;
  deleted: number;
};

export type NewTransactionInput = {
  type: TransactionType;
  category: string;
  amount: number;
  date: string;
  description?: string;
  receipt_uri?: string | null;
};

export async function createTransaction(input: NewTransactionInput): Promise<Transaction> {
  return queueDbOperation(async (db) => {
    const now = new Date().toISOString();

    const result = await db.runAsync(
      `
        INSERT INTO transactions (type, category, amount, date, description, receipt_uri, created_at, updated_at, dirty, deleted)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0);
      `,
      [
        input.type,
        input.category,
        input.amount,
        input.date,
        input.description ?? null,
        input.receipt_uri ?? null,
        now,
        now,
      ],
    );

    const id = result.lastInsertRowId as number;
    const row = await db.getFirstAsync<Transaction>(
      `SELECT * FROM transactions WHERE id = ?;`,
      [id],
    );

    if (!row) {
      throw new Error('Failed to read back newly inserted transaction');
    }

    return row;
  });
}

export async function updateTransaction(
  id: number,
  updates: Partial<NewTransactionInput>,
): Promise<Transaction> {
  return queueDbOperation(async (db) => {
    const now = new Date().toISOString();

    const existing = await db.getFirstAsync<Transaction>(
      `SELECT * FROM transactions WHERE id = ? AND deleted = 0;`,
      [id],
    );

    if (!existing) {
      throw new Error('Transaction not found');
    }

    const merged: NewTransactionInput = {
      type: updates.type ?? existing.type,
      category: updates.category ?? existing.category,
      amount: updates.amount ?? existing.amount,
      date: updates.date ?? existing.date,
      description: updates.description ?? existing.description ?? undefined,
      receipt_uri: updates.receipt_uri ?? existing.receipt_uri ?? undefined,
    };

    await db.runAsync(
      `
        UPDATE transactions
        SET type = ?, category = ?, amount = ?, date = ?, description = ?, receipt_uri = ?, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
      [
        merged.type,
        merged.category,
        merged.amount,
        merged.date,
        merged.description ?? null,
        merged.receipt_uri ?? null,
        now,
        id,
      ],
    );

    const row = await db.getFirstAsync<Transaction>(
      `SELECT * FROM transactions WHERE id = ?;`,
      [id],
    );

    if (!row) {
      throw new Error('Failed to read back updated transaction');
    }

    return row;
  });
}

export async function softDeleteTransaction(id: number): Promise<void> {
  return queueDbOperation(async (db) => {
    const now = new Date().toISOString();

    await db.runAsync(
      `
        UPDATE transactions
        SET deleted = 1, dirty = 1, updated_at = ?
        WHERE id = ?;
      `,
      [now, id],
    );
  });
}

export type DateRange = {
  startInclusive: string; // ISO date string
  endExclusive: string; // ISO date string
};

export async function getTransactionsInRange(range?: DateRange): Promise<Transaction[]> {
  return queueDbOperation(async (db) => {
    if (!range) {
      return db.getAllAsync<Transaction[]>(
        `SELECT * FROM transactions WHERE deleted = 0 ORDER BY date DESC;`,
      );
    }

    const { startInclusive, endExclusive } = range;

    return db.getAllAsync<Transaction[]>(
      `
        SELECT * FROM transactions
        WHERE deleted = 0
          AND date >= ?
          AND date < ?
        ORDER BY date DESC;
      `,
      [startInclusive, endExclusive],
    );
  });
}

