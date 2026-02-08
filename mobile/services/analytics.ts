import { getDb, queueDbOperation } from '@/lib/db';
import type { EntryType } from './food-entries';

export type MonthlySummary = {
  month: string; // YYYY-MM
  consumed: number;
  burned: number;
};

export type CategoryBreakdown = {
  category: string;
  total: number;
};

export type AnalyticsSummary = {
  totalConsumed: number;
  totalBurned: number;
  netCalories: number;
  categoryBreakdown: CategoryBreakdown[];
  monthlyTrend: MonthlySummary[];
};

export type AnalyticsRangePreset = '1month' | '3months' | '6months' | '1year';

function getMonthsForPreset(preset: AnalyticsRangePreset): number {
  switch (preset) {
    case '1month':
      return 1;
    case '3months':
      return 3;
    case '6months':
      return 6;
    case '1year':
    default:
      return 12;
  }
}

export async function getAnalyticsSummary(
  preset: AnalyticsRangePreset = '6months',
): Promise<AnalyticsSummary> {
  return queueDbOperation(async (db) => {
    const now = new Date();
    const months = getMonthsForPreset(preset);
    const cutoff = new Date(now);
    cutoff.setMonth(now.getMonth() - months);

    const cutoffIso = cutoff.toISOString();

    const rows = await db.getAllAsync<
      {
        type: EntryType;
        category: string | null;
        amount: number;
        date: string;
      }[]
    >(
      `
        SELECT type, category, amount, date
        FROM food_entries
        WHERE deleted = 0
          AND date >= ?
        ORDER BY date DESC;
      `,
      [cutoffIso],
    );

    let totalConsumed = 0;
    let totalBurned = 0;

    const categoryTotals = new Map<string, number>();
    const monthly = new Map<string, { consumed: number; burned: number }>();

    for (const row of rows) {
      const dateObj = new Date(row.date);
      const monthKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
      const category = row.category || 'Uncategorized';
      const amount = Math.abs(row.amount);

      if (!monthly.has(monthKey)) {
        monthly.set(monthKey, { consumed: 0, burned: 0 });
      }

      const bucket = monthly.get(monthKey)!;

      if (row.type === 'consumed') {
        totalConsumed += amount;
        bucket.consumed += amount;

        categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + amount);
      } else {
        totalBurned += amount;
        bucket.burned += amount;
      }
    }

    const netCalories = totalConsumed - totalBurned;

    const categoryBreakdown: CategoryBreakdown[] = Array.from(categoryTotals.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);

    const monthlyTrend: MonthlySummary[] = Array.from(monthly.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, values]) => ({
        month,
        consumed: values.consumed,
        burned: values.burned,
      }));

    return {
      totalConsumed,
      totalBurned,
      netCalories,
      categoryBreakdown,
      monthlyTrend,
    };
  });
}

