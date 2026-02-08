import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

import type { Transaction } from './transactions';
import type { AnalyticsSummary } from './analytics';

type ExportOptions = {
  fileName?: string;
  share?: boolean;
};

function formatCurrency(value: number): string {
  return '₹' + value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export async function exportTransactionsPdf(
  transactions: Transaction[],
  dateRangeLabel: string,
  options: ExportOptions = {},
): Promise<string> {
  try {
    const rowsHtml = transactions
      .map(
        (t) => `
      <tr>
        <td>${new Date(t.date).toLocaleDateString()}</td>
        <td>${t.type}</td>
        <td>${t.category}</td>
        <td style="text-align:right;">${formatCurrency(t.amount)}</td>
        <td>${t.description ?? ''}</td>
      </tr>
    `,
      )
      .join('\n');

    const html = `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; }
          h1 { font-size: 20px; margin-bottom: 4px; }
          h2 { font-size: 16px; margin-top: 24px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border: 1px solid #e5e7eb; padding: 6px 8px; font-size: 12px; }
          th { background: #f9fafb; text-align: left; }
        </style>
      </head>
      <body>
        <h1>Expense Report</h1>
        <div>${dateRangeLabel}</div>

        <h2>Transactions</h2>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </body>
    </html>
  `;

    const { uri } = await Print.printToFileAsync({ html });

    const fileName = options.fileName ?? `expenses-${Date.now()}.pdf`;
    const cacheDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
    const targetPath = `${cacheDir}${fileName}`;

    await FileSystem.copyAsync({ from: uri, to: targetPath });

    if (options.share) {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(targetPath, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share expense report',
        });
      }
    }

    return targetPath;
  } catch (error) {
    console.error('PDF export error:', error);
    throw new Error('Failed to generate PDF. Please try again.');
  }
}

export async function exportAnalyticsPdf(
  analytics: AnalyticsSummary,
  dateRangeLabel: string,
  options: ExportOptions = {},
): Promise<string> {
  try {
    const categoryRows = analytics.categoryBreakdown
      .map(
        (c) => `
      <tr>
        <td>${c.category}</td>
        <td style="text-align:right;">${formatCurrency(c.total)}</td>
      </tr>
    `,
      )
      .join('\n');

    const monthlyRows = analytics.monthlyTrend
      .map(
        (m) => `
      <tr>
        <td>${m.month}</td>
        <td style="text-align:right;">${formatCurrency(m.income)}</td>
        <td style="text-align:right;">${formatCurrency(m.expenses)}</td>
      </tr>
    `,
      )
      .join('\n');

    const html = `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; }
          h1 { font-size: 20px; margin-bottom: 4px; }
          h2 { font-size: 16px; margin-top: 24px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border: 1px solid #e5e7eb; padding: 6px 8px; font-size: 12px; }
          th { background: #f9fafb; text-align: left; }
        </style>
      </head>
      <body>
        <h1>Analytics Summary</h1>
        <div>${dateRangeLabel}</div>

        <h2>Overview</h2>
        <p>Total income: ${formatCurrency(analytics.totalIncome)}</p>
        <p>Total expenses: ${formatCurrency(analytics.totalExpenses)}</p>
        <p>Net balance: ${formatCurrency(analytics.netBalance)}</p>

        <h2>Top Categories</h2>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${categoryRows}
          </tbody>
        </table>

        <h2>Monthly Trend</h2>
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Income</th>
              <th>Expenses</th>
            </tr>
          </thead>
          <tbody>
            ${monthlyRows}
          </tbody>
        </table>
      </body>
    </html>
  `;

    const { uri } = await Print.printToFileAsync({ html });

    const fileName = options.fileName ?? `analytics-${Date.now()}.pdf`;
    const cacheDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
    const targetPath = `${cacheDir}${fileName}`;

    await FileSystem.copyAsync({ from: uri, to: targetPath });

    if (options.share) {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(targetPath, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share analytics report',
        });
      }
    }

    return targetPath;
  } catch (error) {
    console.error('PDF export error:', error);
    throw new Error('Failed to generate PDF. Please try again.');
  }
}

