import { getDb, queueDbOperation } from '@/lib/db';

export type EntryType = 'consumed' | 'burned';

export type FoodEntry = {
    id: number;
    remote_id: string | null;
    type: EntryType;
    category: string;
    amount: number;
    date: string; // ISO string
    description: string | null;
    photo_uri: string | null;
    created_at: string;
    updated_at: string;
    dirty: number;
    deleted: number;
};

export type NewFoodEntryInput = {
    type: EntryType;
    category: string;
    amount: number;
    date: string;
    description?: string;
    photo_uri?: string | null;
};

export async function createFoodEntry(input: NewFoodEntryInput): Promise<FoodEntry> {
    return queueDbOperation(async (db) => {
        const now = new Date().toISOString();

        const result = await db.runAsync(
            `
        INSERT INTO food_entries (type, category, amount, date, description, photo_uri, created_at, updated_at, dirty, deleted)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0);
      `,
            [
                input.type,
                input.category,
                input.amount,
                input.date,
                input.description ?? null,
                input.photo_uri ?? null,
                now,
                now,
            ],
        );

        const id = result.lastInsertRowId as number;
        const row = await db.getFirstAsync<FoodEntry>(
            `SELECT * FROM food_entries WHERE id = ?;`,
            [id],
        );

        if (!row) {
            throw new Error('Failed to read back newly inserted food entry');
        }

        return row;
    });
}

export async function updateFoodEntry(
    id: number,
    updates: Partial<NewFoodEntryInput>,
): Promise<FoodEntry> {
    return queueDbOperation(async (db) => {
        const now = new Date().toISOString();

        const existing = await db.getFirstAsync<FoodEntry>(
            `SELECT * FROM food_entries WHERE id = ? AND deleted = 0;`,
            [id],
        );

        if (!existing) {
            throw new Error('Food entry not found');
        }

        const merged: NewFoodEntryInput = {
            type: updates.type ?? existing.type,
            category: updates.category ?? existing.category,
            amount: updates.amount ?? existing.amount,
            date: updates.date ?? existing.date,
            description: updates.description ?? existing.description ?? undefined,
            photo_uri: updates.photo_uri ?? existing.photo_uri ?? undefined,
        };

        await db.runAsync(
            `
        UPDATE food_entries
        SET type = ?, category = ?, amount = ?, date = ?, description = ?, photo_uri = ?, updated_at = ?, dirty = 1
        WHERE id = ?;
      `,
            [
                merged.type,
                merged.category,
                merged.amount,
                merged.date,
                merged.description ?? null,
                merged.photo_uri ?? null,
                now,
                id,
            ],
        );

        const row = await db.getFirstAsync<FoodEntry>(
            `SELECT * FROM food_entries WHERE id = ?;`,
            [id],
        );

        if (!row) {
            throw new Error('Failed to read back updated food entry');
        }

        return row;
    });
}

export async function softDeleteFoodEntry(id: number): Promise<void> {
    return queueDbOperation(async (db) => {
        const now = new Date().toISOString();

        await db.runAsync(
            `
        UPDATE food_entries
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

export async function getFoodEntriesInRange(range?: DateRange): Promise<FoodEntry[]> {
    return queueDbOperation(async (db) => {
        if (!range) {
            return db.getAllAsync<FoodEntry[]>(
                `SELECT * FROM food_entries WHERE deleted = 0 ORDER BY date DESC;`,
            );
        }

        const { startInclusive, endExclusive } = range;

        return db.getAllAsync<FoodEntry[]>(
            `
        SELECT * FROM food_entries
        WHERE deleted = 0
          AND date >= ?
          AND date < ?
        ORDER BY date DESC;
      `,
            [startInclusive, endExclusive],
        );
    });
}

