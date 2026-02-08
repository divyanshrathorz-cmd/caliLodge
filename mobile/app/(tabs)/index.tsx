import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, RefreshControl, Pressable, Modal, TextInput, KeyboardAvoidingView, Platform, Alert, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { getAnalyticsSummary, type AnalyticsSummary } from '@/services/analytics';
import { createFoodEntry, type EntryType } from '@/services/food-entries';
import { CommonStyles, AppColors, Spacing, BorderRadius, Shadows } from '@/constants/styles';

// Food categories (consumed calories)
const FOOD_CATEGORIES = [
  '🍕 Pizza',
  '🍔 Burger',
  '🥗 Salad',
  '🍗 Protein',
  '🍞 Carbs',
  '🥤 Beverages',
  '🍰 Desserts',
  '🥜 Snacks',
  '🍎 Fruits',
  '🥦 Vegetables',
  '🍜 Noodles',
  '🍚 Rice',
  '🥪 Sandwich',
  '🌮 Tacos',
  '🍝 Pasta',
  '🥛 Dairy',
  '🍳 Breakfast',
  '🍱 Lunch',
  '🍽️ Dinner',
  '📦 Other',
];

// Activity categories (burned calories)
const ACTIVITY_CATEGORIES = [
  '🏃 Running',
  '🚴 Cycling',
  '🏋️ Weightlifting',
  '🧘 Yoga',
  '🏊 Swimming',
  '🚶 Walking',
  '⚽ Soccer',
  '🏀 Basketball',
  '🎾 Tennis',
  '⛹️ Sports',
  '🤸 Gymnastics',
  '🥊 Boxing',
  '🧗 Climbing',
  '🏃 Cardio',
  '💪 Strength Training',
  '🚴 Spinning',
  '🏌️ Golf',
  '🎿 Skiing',
  '🏄 Surfing',
  '📦 Other',
];

type FormState = {
  type: EntryType;
  amount: string;
  category: string;
  date: string;
  description: string;
};

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets(); const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [form, setForm] = useState<FormState>({
    type: 'consumed',
    amount: '',
    category: '',
    date: getTodayIsoDate(),
    description: '',
  });

  useEffect(() => {
    void loadData();
  }, []);

  async function loadData() {
    const data = await getAnalyticsSummary('1month');
    setSummary(data);
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  async function handleAddTransaction() {
    const amountNumber = Number(form.amount);
    if (!form.date || !Number.isFinite(amountNumber) || amountNumber <= 0) {
      Alert.alert('Invalid input', 'Please provide a date and a valid amount greater than 0.');
      return;
    }

    try {
      await createFoodEntry({
        type: form.type,
        category: form.category.trim(),
        amount: amountNumber,
        date: new Date(form.date).toISOString(),
        description: form.description.trim() || undefined,
      });
      setModalVisible(false);
      setForm({
        type: 'consumed',
        amount: '',
        category: '',
        date: getTodayIsoDate(),
        description: '',
      });
      await loadData(); // Refresh dashboard data
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save food entry locally.');
    }
  }

  function selectCategory(category: string) {
    setForm(f => ({ ...f, category }));
    setShowCategoryPicker(false);
  }

  function getCategoriesForType(type: EntryType) {
    return type === 'burned' ? ACTIVITY_CATEGORIES : FOOD_CATEGORIES;
  }

  const consumed = summary?.totalConsumed ?? 0;
  const burned = summary?.totalBurned ?? 0;
  const netCalories = summary?.netCalories ?? 0;

  return (
    <View style={[CommonStyles.screenContainer, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Page Header */}
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <View>
              <ThemedText style={CommonStyles.pageTitle}>CaliLodge</ThemedText>
              <ThemedText style={styles.subtitle}>Your local-first calorie tracker</ThemedText>
            </View>
            <Pressable style={styles.addButton} onPress={() => setModalVisible(true)}>
              <ThemedText style={styles.addButtonText}>+ Add</ThemedText>
            </Pressable>
          </View>
        </View>

        {/* Stats Cards Row */}
        <View style={styles.statsRow}>
          <View style={[styles.statsCard, { flex: 1 }]}>
            <ThemedText style={CommonStyles.statsLabel}>CALORIES CONSUMED</ThemedText>
            <ThemedText style={[CommonStyles.statsValue, { color: AppColors.success }]}>
              {consumed.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} kcal
            </ThemedText>
          </View>

          <View style={[styles.statsCard, { flex: 1 }]}>
            <ThemedText style={CommonStyles.statsLabel}>CALORIES BURNED</ThemedText>
            <ThemedText style={[CommonStyles.statsValue, { color: AppColors.danger }]}>
              {burned.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} kcal
            </ThemedText>
          </View>
        </View>

        {/* Net Calories Card */}
        <View style={styles.balanceCard}>
          <ThemedText style={CommonStyles.statsLabel}>NET CALORIES</ThemedText>
          <ThemedText style={[CommonStyles.statsValue, {
            color: netCalories >= 0 ? AppColors.success : AppColors.danger,
            fontSize: 32,
          }]}>
            {netCalories.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} kcal
          </ThemedText>
        </View>

        {/* Top Categories Section */}
        <View style={CommonStyles.card}>
          <ThemedText style={styles.sectionTitle}>Top Categories (last month)</ThemedText>

          {summary && summary.categoryBreakdown.length > 0 ? (
            <View style={styles.categoriesContainer}>
              {summary.categoryBreakdown.slice(0, 5).map((c, index) => (
                <View key={c.category}>
                  <View style={styles.categoryRow}>
                    <View style={styles.categoryInfo}>
                      <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(index) }]} />
                      <ThemedText style={styles.categoryName}>{c.category}</ThemedText>
                    </View>
                    <ThemedText style={styles.categoryAmount}>
                      ₹{c.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </ThemedText>
                  </View>
                  {index < summary.categoryBreakdown.slice(0, 5).length - 1 && (
                    <View style={CommonStyles.divider} />
                  )}
                </View>
              ))}
            </View>
          ) : (
            <View style={CommonStyles.emptyState}>
              <ThemedText style={CommonStyles.emptyStateText}>
                No data yet. Log your first meal to see analytics.
              </ThemedText>
            </View>
          )}
        </View>

        {/* Add Transaction Modal */}
        <Modal visible={modalVisible} animationType="slide" transparent>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={CommonStyles.modalOverlay}
          >
            <Pressable style={{ flex: 1 }} onPress={() => setModalVisible(false)} />
            <ScrollView
              style={CommonStyles.modalContent}
              contentContainerStyle={{ paddingBottom: Spacing.xl }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={CommonStyles.modalHeader}>
                <ThemedText style={CommonStyles.modalTitle}>Log Food Entry</ThemedText>
                <Pressable onPress={() => setModalVisible(false)}>
                  <ThemedText style={styles.closeButton}>✕</ThemedText>
                </Pressable>
              </View>

              {/* Type Selector */}
              <View style={styles.segmentContainer}>
                {(['consumed', 'burned'] as EntryType[]).map((type) => {
                  const active = form.type === type;
                  return (
                    <Pressable
                      key={type}
                      style={[
                        styles.segment,
                        active && styles.segmentActive,
                        active && type === 'consumed' && styles.segmentConsumedActive,
                        active && type === 'burned' && styles.segmentBurnedActive,
                      ]}
                      onPress={() => setForm((f) => ({ ...f, type }))}
                    >
                      <ThemedText style={active ? styles.segmentTextActive : styles.segmentTextInactive}>
                        {type === 'consumed' ? 'Consumed' : 'Burned'}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Form Fields */}
              <View style={styles.formGroup}>
                <ThemedText style={CommonStyles.label}>Calories (kcal) *</ThemedText>
                <TextInput
                  placeholder="0"
                  placeholderTextColor={AppColors.slate400}
                  keyboardType="decimal-pad"
                  value={form.amount}
                  onChangeText={(amount) => setForm((f) => ({ ...f, amount }))}
                  style={[CommonStyles.input, styles.input]}
                />
              </View>

              <View style={styles.formGroup}>
                <ThemedText style={CommonStyles.label}>Category (optional)</ThemedText>
                <Pressable
                  style={[CommonStyles.input, styles.categorySelector]}
                  onPress={() => setShowCategoryPicker(true)}
                >
                  <ThemedText style={form.category ? styles.categorySelectorText : styles.categorySelectorPlaceholder}>
                    {form.category || 'Select a category'}
                  </ThemedText>
                  <ThemedText style={styles.categorySelectorIcon}>▼</ThemedText>
                </Pressable>
                {form.category && (
                  <Pressable
                    style={styles.clearCategoryButton}
                    onPress={() => setForm(f => ({ ...f, category: '' }))}
                  >
                    <ThemedText style={styles.clearCategoryText}>Clear selection</ThemedText>
                  </Pressable>
                )}
              </View>

              <View style={styles.formGroup}>
                <ThemedText style={CommonStyles.label}>Date *</ThemedText>
                <TextInput
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={AppColors.slate400}
                  value={form.date}
                  onChangeText={(date) => setForm((f) => ({ ...f, date }))}
                  style={[CommonStyles.input, styles.input]}
                />
              </View>

              <View style={styles.formGroup}>
                <ThemedText style={CommonStyles.label}>Description (optional)</ThemedText>
                <TextInput
                  placeholder="Add additional details..."
                  placeholderTextColor={AppColors.slate400}
                  value={form.description}
                  onChangeText={(description) => setForm((f) => ({ ...f, description }))}
                  style={[CommonStyles.input, styles.input, styles.textArea]}
                  multiline
                  numberOfLines={3}
                />
              </View>

              {/* Modal Actions */}
              <View style={styles.modalActions}>
                <Pressable
                  style={[CommonStyles.buttonOutline, { flex: 1 }]}
                  onPress={() => setModalVisible(false)}
                >
                  <ThemedText style={CommonStyles.buttonOutlineText}>Cancel</ThemedText>
                </Pressable>
                <Pressable
                  style={[CommonStyles.buttonPrimary, { flex: 1 }]}
                  onPress={() => void handleAddTransaction()}
                >
                  <ThemedText style={CommonStyles.buttonPrimaryText}>Log Entry</ThemedText>
                </Pressable>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>

        {/* Category Picker Modal */}
        <Modal visible={showCategoryPicker} animationType="slide" transparent>
          <View style={CommonStyles.modalOverlay}>
            <Pressable style={{ flex: 1 }} onPress={() => setShowCategoryPicker(false)} />
            <View style={[CommonStyles.modalContent, { maxHeight: '70%' }]}>
              <View style={CommonStyles.modalHeader}>
                <ThemedText style={CommonStyles.modalTitle}>Select Category</ThemedText>
                <Pressable onPress={() => setShowCategoryPicker(false)}>
                  <ThemedText style={styles.closeButton}>✕</ThemedText>
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.categoryGrid}>
                  {getCategoriesForType(form.type).map((category) => (
                    <Pressable
                      key={category}
                      style={[
                        styles.categoryOption,
                        form.category === category && styles.categoryOptionSelected,
                      ]}
                      onPress={() => selectCategory(category)}
                    >
                      <ThemedText style={[
                        styles.categoryOptionText,
                        form.category === category && styles.categoryOptionTextSelected,
                      ]}>
                        {category}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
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
  ];
  return colors[index % colors.length];
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.lg,
    paddingBottom: Spacing['3xl'],
  },
  header: {
    marginBottom: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  addButton: {
    ...CommonStyles.buttonPrimary,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  addButtonText: {
    ...CommonStyles.buttonPrimaryText,
    fontSize: 14,
  },
  subtitle: {
    fontSize: 14,
    color: AppColors.slate600,
    marginTop: Spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  statsCard: {
    backgroundColor: AppColors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: AppColors.slate200,
    ...Shadows.sm,
  },
  balanceCard: {
    backgroundColor: AppColors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: AppColors.slate200,
    ...Shadows.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.slate800,
    marginBottom: Spacing.md,
  },
  categoriesContainer: {
    gap: 0,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing.sm,
  },
  categoryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  categoryName: {
    fontSize: 14,
    color: AppColors.slate800,
    fontWeight: '500',
    flex: 1,
  },
  categoryAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: AppColors.slate900,
  },
  closeButton: {
    fontSize: 24,
    color: AppColors.slate500,
    fontWeight: '300',
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    overflow: 'hidden',
    marginBottom: Spacing.lg,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  segmentActive: {
    backgroundColor: AppColors.primary,
  },
  segmentConsumedActive: {
    backgroundColor: AppColors.success,
  },
  segmentBurnedActive: {
    backgroundColor: AppColors.danger,
  },
  segmentTextActive: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14,
  },
  segmentTextInactive: {
    color: AppColors.slate600,
    fontSize: 14,
  },
  formGroup: {
    marginBottom: Spacing.md,
  },
  input: {
    fontSize: 14,
  },
  categorySelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: Spacing.md,
  },
  categorySelectorText: {
    fontSize: 14,
    color: AppColors.slate800,
  },
  categorySelectorPlaceholder: {
    fontSize: 14,
    color: AppColors.slate400,
  },
  categorySelectorIcon: {
    fontSize: 12,
    color: AppColors.slate500,
  },
  clearCategoryButton: {
    marginTop: Spacing.xs,
  },
  clearCategoryText: {
    fontSize: 12,
    color: AppColors.primary,
    fontWeight: '500',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  categoryOption: {
    width: '48%',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    backgroundColor: AppColors.surfaceElevated,
    alignItems: 'center',
  },
  categoryOptionSelected: {
    backgroundColor: AppColors.primaryLight,
    borderColor: AppColors.primary,
    borderWidth: 2,
  },
  categoryOptionText: {
    fontSize: 13,
    color: AppColors.slate700,
    fontWeight: '500',
    textAlign: 'center',
  },
  categoryOptionTextSelected: {
    color: AppColors.primary,
    fontWeight: '700',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
    paddingTop: 10,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
});

