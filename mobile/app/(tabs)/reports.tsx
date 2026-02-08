import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View, StatusBar, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Rect, Text as SvgText, G, Line, Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { exportAnalyticsPdf, exportTransactionsPdf } from '@/services/pdf';
import {
  getAnalyticsSummary,
  type AnalyticsRangePreset,
  type AnalyticsSummary,
} from '@/services/analytics';
import {
  getTransactionsInRange,
  type DateRange,
  type Transaction,
} from '@/services/transactions';
import { CommonStyles, AppColors, Spacing, BorderRadius, Shadows } from '@/constants/styles';

const PRESETS: { id: AnalyticsRangePreset; label: string }[] = [
  { id: '1month', label: 'Last month' },
  { id: '3months', label: 'Last 3 months' },
  { id: '6months', label: 'Last 6 months' },
  { id: '1year', label: 'Last year' },
];

function rangeForPreset(preset: AnalyticsRangePreset): { range: DateRange; label: string } {
  const now = new Date();
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);

  const start = new Date(end);

  switch (preset) {
    case '1month':
      start.setMonth(start.getMonth() - 1);
      break;
    case '3months':
      start.setMonth(start.getMonth() - 3);
      break;
    case '6months':
      start.setMonth(start.getMonth() - 6);
      break;
    case '1year':
    default:
      start.setFullYear(start.getFullYear() - 1);
      break;
  }

  const label = PRESETS.find((p) => p.id === preset)?.label ?? 'Custom range';

  return {
    range: {
      startInclusive: start.toISOString(),
      endExclusive: end.toISOString(),
    },
    label,
  };
}

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const [preset, setPreset] = useState<AnalyticsRangePreset>('3months');
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    void load();
  }, [preset]);

  async function load() {
    try {
      setLoading(true);
      const [summary, tx] = await Promise.all([
        getAnalyticsSummary(preset),
        getTransactionsInRange(rangeForPreset(preset).range),
      ]);
      setAnalytics(summary);
      setTransactions(tx);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load reports data from local storage.');
    } finally {
      setLoading(false);
    }
  }



  async function handleExportTransactions() {
    if (!transactions.length) {
      Alert.alert('Nothing to export', 'No transactions in this range.');
      return;
    }

    try {
      setExporting(true);
      const { label } = rangeForPreset(preset);
      await exportTransactionsPdf(transactions, label, { share: true });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to export transactions PDF.');
    } finally {
      setExporting(false);
    }
  }

  async function handleExportAnalytics() {
    if (!analytics) {
      Alert.alert('Nothing to export', 'No analytics available.');
      return;
    }

    try {
      setExporting(true);
      const { label } = rangeForPreset(preset);
      await exportAnalyticsPdf(analytics, label, { share: true });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to export analytics PDF.');
    } finally {
      setExporting(false);
    }
  }

  const income = analytics?.totalIncome ?? 0;
  const expenses = analytics?.totalExpenses ?? 0;
  const net = analytics?.netBalance ?? 0;

  return (
    <View style={[CommonStyles.screenContainer, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      {/* Header */}
      <View style={[CommonStyles.pageHeader, { padding: Spacing.lg, paddingBottom: 0 }]}>
        <ThemedText style={CommonStyles.pageTitle}>Reports & Analytics</ThemedText>
      </View>

      {/* Preset Filter Pills */}
      <View style={styles.presetContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.presetRow}>
            {PRESETS.map((p) => {
              const active = preset === p.id;
              return (
                <Pressable
                  key={p.id}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => setPreset(p.id)}
                >
                  <ThemedText style={active ? styles.presetTextActive : styles.presetTextInactive}>
                    {p.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={CommonStyles.emptyState}>
            <ThemedText style={CommonStyles.emptyStateText}>Loading analytics...</ThemedText>
          </View>
        ) : !analytics ? (
          <View style={CommonStyles.emptyState}>
            <ThemedText style={CommonStyles.emptyStateText}>
              No data yet. Add some transactions to see reports.
            </ThemedText>
          </View>
        ) : (
          <>
            {/* Summary Cards */}
            <View style={styles.statsGrid}>
              <View style={[CommonStyles.statsCard, { flex: 1 }]}>
                <ThemedText style={CommonStyles.statsLabel}>INCOME</ThemedText>
                <ThemedText style={[CommonStyles.statsValue, { color: AppColors.success, fontSize: 24 }]}>
                  ₹{income.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </ThemedText>
              </View>
              <View style={[CommonStyles.statsCard, { flex: 1 }]}>
                <ThemedText style={CommonStyles.statsLabel}>EXPENSES</ThemedText>
                <ThemedText style={[CommonStyles.statsValue, { color: AppColors.danger, fontSize: 24 }]}>
                  ₹{expenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </ThemedText>
              </View>
            </View>

            <View style={[CommonStyles.statsCard, { marginBottom: Spacing.md }]}>
              <ThemedText style={CommonStyles.statsLabel}>NET BALANCE</ThemedText>
              <ThemedText
                style={[
                  CommonStyles.statsValue,
                  {
                    color: net >= 0 ? AppColors.success : AppColors.danger,
                    fontSize: 32,
                  },
                ]}
              >
                ₹{net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </ThemedText>
            </View>

            {/* Pie Chart for Expense Categories */}
            <View style={[CommonStyles.card, { marginTop: Spacing.md }]}>
              <ThemedText style={styles.sectionTitle}>Expense Distribution</ThemedText>
              {renderPieChart(analytics.categoryBreakdown.slice(0, 6))}
            </View>

            {/* Category Breakdown Chart */}
            <View style={CommonStyles.card}>
              <ThemedText style={styles.sectionTitle}>Spending by Category</ThemedText>
              {renderCategoryChart(analytics.categoryBreakdown.slice(0, 6))}
            </View>

            {/* Monthly Trend Chart */}
            <View style={CommonStyles.card}>
              <ThemedText style={styles.sectionTitle}>Income vs Expenses Trend</ThemedText>
              {renderMonthlyTrendChart(analytics.monthlyTrend)}
              {/* Legend */}
              <View style={styles.chartLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: AppColors.success }]} />
                  <ThemedText style={styles.legendText}>Income</ThemedText>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: AppColors.danger }]} />
                  <ThemedText style={styles.legendText}>Expenses</ThemedText>
                </View>
              </View>
            </View>
          </>
        )}

        {/* Export Section */}
        <View style={CommonStyles.card}>
          <ThemedText style={styles.sectionTitle}>Export Reports</ThemedText>
          <ThemedText style={styles.exportHint}>
            Generate PDF reports to share or archive your financial data.
          </ThemedText>
          <View style={styles.exportButtons}>
            <Pressable
              style={[CommonStyles.buttonPrimary, exporting && styles.disabledButton]}
              disabled={exporting}
              onPress={() => void handleExportTransactions()}
            >
              <ThemedText style={CommonStyles.buttonPrimaryText}>
                {exporting ? 'Exporting...' : '📄 Transactions PDF'}
              </ThemedText>
            </Pressable>
            <Pressable
              style={[CommonStyles.buttonOutline, exporting && styles.disabledButton]}
              disabled={exporting}
              onPress={() => void handleExportAnalytics()}
            >
              <ThemedText style={CommonStyles.buttonOutlineText}>
                {exporting ? 'Exporting...' : '📊 Analytics PDF'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function getCategoryColor(index: number): string {
  const colors = [
    AppColors.primary,
    AppColors.info,
    AppColors.success,
    AppColors.warning,
    AppColors.danger,
    AppColors.slate600,
  ];
  return colors[index % colors.length];
}

function renderPieChart(categories: { category: string; total: number }[]) {
  if (!categories.length) return null;
  
  const total = categories.reduce((sum, cat) => sum + cat.total, 0);
  if (total === 0) return null;
  
  const size = 240;
  const radius = 90;
  const centerX = size / 2;
  const centerY = size / 2;
  const innerRadius = 50; // For donut chart
  
  let currentAngle = -Math.PI / 2; // Start from top
  
  const slices = categories.map((cat, index) => {
    const percentage = cat.total / total;
    const angle = percentage * 2 * Math.PI;
    const endAngle = currentAngle + angle;
    
    const color = getCategoryColor(index);
    const slice = { ...cat, percentage, startAngle: currentAngle, endAngle, color };
    currentAngle = endAngle;
    return slice;
  });
  
  return (
    <View style={styles.pieChartContainer}>
      <Svg width={size} height={size}>
        {slices.map((slice) => {
          // Outer arc points
          const x1 = centerX + radius * Math.cos(slice.startAngle);
          const y1 = centerY + radius * Math.sin(slice.startAngle);
          const x2 = centerX + radius * Math.cos(slice.endAngle);
          const y2 = centerY + radius * Math.sin(slice.endAngle);
          
          // Inner arc points
          const x3 = centerX + innerRadius * Math.cos(slice.endAngle);
          const y3 = centerY + innerRadius * Math.sin(slice.endAngle);
          const x4 = centerX + innerRadius * Math.cos(slice.startAngle);
          const y4 = centerY + innerRadius * Math.sin(slice.startAngle);
          
          const largeArc = (slice.endAngle - slice.startAngle) > Math.PI ? 1 : 0;
          
          // Create donut slice path
          const pathData = `
            M ${x1} ${y1}
            A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}
            L ${x3} ${y3}
            A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${x4} ${y4}
            Z
          `;
          
          // Calculate label position (middle of the slice)
          const midAngle = (slice.startAngle + slice.endAngle) / 2;
          const labelRadius = (radius + innerRadius) / 2;
          const labelX = centerX + labelRadius * Math.cos(midAngle);
          const labelY = centerY + labelRadius * Math.sin(midAngle);
          
          return (
            <G key={slice.category}>
              <Path d={pathData} fill={slice.color} />
              <SvgText
                x={labelX}
                y={labelY + 5}
                fontSize={14}
                fontWeight="bold"
                fill="white"
                textAnchor="middle"
              >
                {(slice.percentage * 100).toFixed(0)}%
              </SvgText>
            </G>
          );
        })}
      </Svg>
      
      {/* Legend */}
      <View style={styles.pieLegend}>
        {categories.map((cat, index) => {
          const percentage = ((cat.total / total) * 100).toFixed(1);
          return (
            <View key={cat.category} style={styles.pieLegendItem}>
              <View style={[styles.legendDot, { backgroundColor: getCategoryColor(index) }]} />
              <View style={styles.pieLegendText}>
                <ThemedText style={styles.pieLegendCategory} numberOfLines={1}>
                  {cat.category}
                </ThemedText>
                <ThemedText style={styles.pieLegendAmount}>
                  ₹{cat.total.toLocaleString()} ({percentage}%)
                </ThemedText>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function renderCategoryChart(categories: { category: string; total: number }[]) {
  if (!categories.length) return null;
  
  const maxValue = Math.max(...categories.map(c => c.total));
  const chartWidth = Dimensions.get('window').width - Spacing.lg * 4;
  const barHeight = 32;
  const gap = 12;
  
  return (
    <View style={styles.chartContainer}>
      {categories.map((cat, index) => {
        const barWidth = maxValue > 0 ? (cat.total / maxValue) * chartWidth : 0;
        const color = getCategoryColor(index);
        
        return (
          <View key={cat.category} style={{ marginBottom: gap }}>
            <View style={styles.categoryBarLabel}>
              <ThemedText style={styles.categoryBarName} numberOfLines={1}>
                {cat.category}
              </ThemedText>
              <ThemedText style={styles.categoryBarAmount}>
                ₹{cat.total.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </ThemedText>
            </View>
            <View style={[styles.categoryBar, { height: barHeight, backgroundColor: AppColors.slate100 }]}>
              <View
                style={[
                  styles.categoryBarFill,
                  {
                    width: barWidth,
                    height: barHeight,
                    backgroundColor: color,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function renderMonthlyTrendChart(monthlyTrend: { month: string; income: number; expenses: number }[]) {
  if (!monthlyTrend.length) return null;
  
  const chartWidth = Dimensions.get('window').width - Spacing.lg * 4;
  const chartHeight = 200;
  const barWidth = Math.min(40, (chartWidth - Spacing.md * (monthlyTrend.length - 1)) / (monthlyTrend.length * 2));
  const maxValue = Math.max(...monthlyTrend.flatMap(m => [m.income, m.expenses]));
  const scale = maxValue > 0 ? (chartHeight - 40) / maxValue : 0;
  
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: Spacing.md }}>
      <View style={styles.monthlyChartContainer}>
        <Svg width={Math.max(chartWidth, monthlyTrend.length * (barWidth * 2 + Spacing.md) + 40)} height={chartHeight}>
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((fraction, i) => {
            const y = chartHeight - 20 - fraction * (chartHeight - 40);
            return (
              <G key={i}>
                <Line
                  x1={0}
                  y1={y}
                  x2={Math.max(chartWidth, monthlyTrend.length * (barWidth * 2 + Spacing.md) + 40)}
                  y2={y}
                  stroke={AppColors.slate200}
                  strokeWidth={1}
                />
                <SvgText
                  x={5}
                  y={y - 5}
                  fontSize={10}
                  fill={AppColors.slate500}
                >
                  ₹{(maxValue * fraction).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </SvgText>
              </G>
            );
          })}
          
          {/* Bars */}
          {monthlyTrend.map((month, index) => {
            const x = index * (barWidth * 2 + Spacing.md) + 40;
            const incomeHeight = month.income * scale;
            const expenseHeight = month.expenses * scale;
            
            return (
              <G key={month.month}>
                {/* Income bar */}
                <Rect
                  x={x}
                  y={chartHeight - 20 - incomeHeight}
                  width={barWidth - 2}
                  height={incomeHeight}
                  fill={AppColors.success}
                  rx={3}
                />
                
                {/* Expense bar */}
                <Rect
                  x={x + barWidth}
                  y={chartHeight - 20 - expenseHeight}
                  width={barWidth - 2}
                  height={expenseHeight}
                  fill={AppColors.danger}
                  rx={3}
                />
                
                {/* Month label */}
                <SvgText
                  x={x + barWidth}
                  y={chartHeight - 5}
                  fontSize={10}
                  fill={AppColors.slate700}
                  textAnchor="middle"
                >
                  {month.month.substring(0, 3)}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  presetContainer: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  presetRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  presetChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    backgroundColor: AppColors.surfaceElevated,
  },
  presetChipActive: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  presetTextActive: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 13,
  },
  presetTextInactive: {
    color: AppColors.slate600,
    fontSize: 13,
  },
  scroll: {
    padding: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing['3xl'],
  },
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.slate800,
    marginBottom: Spacing.md,
  },
  chartContainer: {
    marginTop: Spacing.sm,
  },
  pieChartContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  pieLegend: {
    marginTop: Spacing.lg,
    width: '100%',
  },
  pieLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  pieLegendText: {
    flex: 1,
    marginLeft: Spacing.sm,
  },
  pieLegendCategory: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.slate800,
    marginBottom: 2,
  },
  pieLegendAmount: {
    fontSize: 12,
    color: AppColors.slate600,
  },
  categoryBarLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  categoryBarName: {
    fontSize: 13,
    color: AppColors.slate700,
    fontWeight: '500',
    flex: 1,
    marginRight: Spacing.sm,
  },
  categoryBarAmount: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.slate900,
  },
  categoryBar: {
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  categoryBarFill: {
    borderRadius: BorderRadius.sm,
  },
  monthlyChartContainer: {
    paddingVertical: Spacing.sm,
  },
  chartLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.lg,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: AppColors.slate200,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 13,
    color: AppColors.slate700,
    fontWeight: '500',
  },
  exportHint: {
    fontSize: 13,
    color: AppColors.slate600,
    marginBottom: Spacing.md,
  },
  exportButtons: {
    gap: Spacing.sm,
  },
  disabledButton: {
    opacity: 0.5,
  },
});


