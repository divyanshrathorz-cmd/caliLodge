import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  createTransaction,
  getTransactionsInRange,
  softDeleteTransaction,
  type Transaction,
  type TransactionType,
} from '@/services/transactions';
import { CommonStyles, AppColors, Spacing, BorderRadius, Shadows } from '@/constants/styles';

// Predefined categories
const EXPENSE_CATEGORIES = [
  '🍔 Food & Dining',
  '🏠 Housing & Rent',
  '🚗 Transportation',
  '🛒 Groceries',
  '💡 Utilities',
  '🏥 Healthcare',
  '🎬 Entertainment',
  '👕 Shopping',
  '✈️ Travel',
  '📚 Education',
  '💪 Fitness',
  '🎁 Gifts',
  '🔧 Maintenance',
  '📱 Subscriptions',
  '🐾 Pet Care',
  '💼 Business',
  '🏦 Insurance',
  '💳 Debt Payment',
  '📦 Other',
];

const INCOME_CATEGORIES = [
  '💰 Salary',
  '💼 Freelance',
  '🏢 Business',
  '📈 Investments',
  '🎁 Bonus',
  '🏆 Award',
  '💵 Refund',
  '🤝 Gift Received',
  '🏠 Rental Income',
  '💸 Other Income',
];

type FormState = {
  type: TransactionType;
  amount: string;
  category: string;
  date: string;
  description: string;
};

type FilterState = {
  type: 'all' | TransactionType;
  category: string;
  dateFrom: string;
  dateTo: string;
};

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Transaction[]>([]);
  const [filteredItems, setFilteredItems] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [form, setForm] = useState<FormState>({
    type: 'expense',
    amount: '',
    category: '',
    date: getTodayIsoDate(),
    description: '',
  });
  const [filters, setFilters] = useState<FilterState>({
    type: 'all',
    category: 'all',
    dateFrom: '',
    dateTo: '',
  });

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    // Apply filters
    let filtered = [...items];

    if (filters.type !== 'all') {
      filtered = filtered.filter(t => t.type === filters.type);
    }

    if (filters.category !== 'all') {
      filtered = filtered.filter(t => t.category === filters.category);
    }

    if (filters.dateFrom) {
      filtered = filtered.filter(t => t.date >= filters.dateFrom);
    }

    if (filters.dateTo) {
      filtered = filtered.filter(t => t.date <= filters.dateTo);
    }

    setFilteredItems(filtered);
  }, [items, filters]);

  async function load() {
    try {
      setLoading(true);
      const data = await getTransactionsInRange();
      setItems(data);
      setFilteredItems(data);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load transactions from local storage.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd() {
    const amountNumber = Number(form.amount);
    if (!form.date || !Number.isFinite(amountNumber) || amountNumber <= 0) {
      Alert.alert('Invalid input', 'Please provide a date and a valid amount greater than 0.');
      return;
    }

    try {
      const tx = await createTransaction({
        type: form.type,
        category: form.category.trim(),
        amount: amountNumber,
        date: new Date(form.date).toISOString(),
        description: form.description.trim() || undefined,
      });
      setItems((prev) => [tx, ...prev]);
      setModalVisible(false);
      setForm({
        type: 'expense',
        amount: '',
        category: '',
        date: getTodayIsoDate(),
        description: '',
      });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save transaction locally.');
    }
  }

  function selectCategory(category: string) {
    setForm(f => ({ ...f, category }));
    setShowCategoryPicker(false);
  }

  function getCategoriesForType(type: TransactionType) {
    return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  }

  async function handleDelete(id: number) {
    Alert.alert(
      'Delete Transaction',
      'Are you sure you want to delete this transaction?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await softDeleteTransaction(id);
              setItems((prev) => prev.filter((t) => t.id !== id));
            } catch (e) {
              console.error(e);
              Alert.alert('Error', 'Failed to delete transaction.');
            }
          },
        },
      ]
    );
  }

  // Get unique categories for filter dropdown
  const allPredefinedCategories = [...new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])].sort();
  const categories = Array.from(new Set(items.map(t => t.category).filter(c => c))).sort();

  // Clear all filters
  function clearFilters() {
    setFilters({
      type: 'all',
      category: 'all',
      dateFrom: '',
      dateTo: '',
    });
  }

  // Check if filters are active
  const hasActiveFilters = filters.type !== 'all' || filters.category !== 'all' || filters.dateFrom || filters.dateTo;

  return (
    <View style={[CommonStyles.screenContainer, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      {/* Header */}
      <View style={[CommonStyles.pageHeader, { padding: Spacing.lg, paddingBottom: Spacing.sm }]}>
        <View style={styles.headerRow}>
          <ThemedText style={CommonStyles.pageTitle}>Transactions</ThemedText>
          <View style={styles.headerActions}>
            <Pressable 
              style={[styles.filterButton, hasActiveFilters && styles.filterButtonActive]} 
              onPress={() => setShowFilters(!showFilters)}
            >
              <ThemedText style={[styles.filterButtonText, hasActiveFilters && styles.filterButtonTextActive]}>
                {hasActiveFilters ? '● ' : ''}Filters
              </ThemedText>
            </Pressable>
            <Pressable style={styles.addButton} onPress={() => setModalVisible(true)}>
              <ThemedText style={styles.addButtonText}>+ Add</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Filters Section */}
      {showFilters && (
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.filtersContainer}
          contentContainerStyle={styles.filtersContent}
        >
          {/* Type Filter */}
          <View style={styles.filterItem}>
            <ThemedText style={styles.filterLabel}>Type</ThemedText>
            <View style={styles.filterButtons}>
              {(['all', 'income', 'expense'] as const).map((type) => (
                <Pressable
                  key={type}
                  style={[
                    styles.filterChip,
                    filters.type === type && styles.filterChipActive,
                  ]}
                  onPress={() => setFilters(f => ({ ...f, type }))}
                >
                  <ThemedText style={[
                    styles.filterChipText,
                    filters.type === type && styles.filterChipTextActive,
                  ]}>
                    {type === 'all' ? 'All' : type === 'income' ? 'Income' : 'Expense'}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Category Filter */}
          <View style={styles.filterItem}>
            <ThemedText style={styles.filterLabel}>Category</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.filterButtons}>
                <Pressable
                  style={[
                    styles.filterChip,
                    filters.category === 'all' && styles.filterChipActive,
                  ]}
                  onPress={() => setFilters(f => ({ ...f, category: 'all' }))}
                >
                  <ThemedText style={[
                    styles.filterChipText,
                    filters.category === 'all' && styles.filterChipTextActive,
                  ]}>
                    All
                  </ThemedText>
                </Pressable>
                {allPredefinedCategories.map((cat) => (
                  <Pressable
                    key={cat}
                    style={[
                      styles.filterChip,
                      filters.category === cat && styles.filterChipActive,
                    ]}
                    onPress={() => setFilters(f => ({ ...f, category: cat }))}
                  >
                    <ThemedText style={[
                      styles.filterChipText,
                      filters.category === cat && styles.filterChipTextActive,
                    ]}>
                      {cat}
                    </ThemedText>
                  </Pressable>
                ))}
                </View>
              </ScrollView>
            </View>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <Pressable style={styles.clearFiltersButton} onPress={clearFilters}>
              <ThemedText style={styles.clearFiltersText}>Clear All</ThemedText>
            </Pressable>
          )}
        </ScrollView>
      )}

      {/* Results Count */}
      <View style={styles.resultsBar}>
        <ThemedText style={styles.resultsText}>
          Showing {filteredItems.length} of {items.length} transactions
        </ThemedText>
      </View>

      {/* Transaction List */}
      {loading ? (
        <View style={CommonStyles.emptyState}>
          <ThemedText style={CommonStyles.emptyStateText}>Loading transactions...</ThemedText>
        </View>
      ) : filteredItems.length === 0 ? (
        <View style={CommonStyles.emptyState}>
          <ThemedText style={CommonStyles.emptyStateText}>
            {items.length === 0 
              ? 'No transactions yet. Add your first one to get started.'
              : 'No transactions match your filters.'}
          </ThemedText>
          {hasActiveFilters && items.length > 0 && (
            <Pressable style={styles.clearFiltersButtonEmpty} onPress={clearFilters}>
              <ThemedText style={styles.clearFiltersTextEmpty}>Clear Filters</ThemedText>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={styles.transactionCard}>
              <View style={styles.cardContent}>
                <View style={styles.leftContent}>
                  <View style={styles.categoryHeader}>
                    <View
                      style={[
                        styles.typeBadge,
                        {
                          backgroundColor:
                            item.type === 'income'
                              ? AppColors.successLight
                              : AppColors.dangerLight,
                        },
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.typeText,
                          {
                            color:
                              item.type === 'income'
                                ? AppColors.successDark
                                : AppColors.dangerDark,
                          },
                        ]}
                      >
                        {item.type === 'income' ? 'Income' : 'Expense'}
                      </ThemedText>
                    </View>
                  </View>
                  <ThemedText style={styles.categoryName}>{item.category}</ThemedText>
                  {item.description ? (
                    <ThemedText style={styles.description}>{item.description}</ThemedText>
                  ) : null}
                  <ThemedText style={styles.dateText}>
                    {new Date(item.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </ThemedText>
                </View>

                <View style={styles.rightContent}>
                  <ThemedText
                    style={[
                      styles.amount,
                      { color: item.type === 'income' ? AppColors.success : AppColors.danger },
                    ]}
                  >
                    {item.type === 'income' ? '+' : '-'}₹
                    {Math.abs(item.amount).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </ThemedText>
                  <Pressable style={styles.deleteButton} onPress={() => handleDelete(item.id)}>
                    <ThemedText style={styles.deleteText}>Delete</ThemedText>
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        />
      )}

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
              <ThemedText style={CommonStyles.modalTitle}>New Transaction</ThemedText>
              <Pressable onPress={() => setModalVisible(false)}>
                <ThemedText style={styles.closeButton}>✕</ThemedText>
              </Pressable>
            </View>

            {/* Type Selector */}
            <View style={styles.segmentContainer}>
              {(['expense', 'income'] as TransactionType[]).map((type) => {
                const active = form.type === type;
                return (
                  <Pressable
                    key={type}
                    style={[
                      styles.segment,
                      active && styles.segmentActive,
                      active && type === 'income' && styles.segmentIncomeActive,
                      active && type === 'expense' && styles.segmentExpenseActive,
                    ]}
                    onPress={() => setForm((f) => ({ ...f, type }))}
                  >
                    <ThemedText style={active ? styles.segmentTextActive : styles.segmentTextInactive}>
                      {type === 'expense' ? 'Expense' : 'Income'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            {/* Form Fields */}
            <View style={styles.formGroup}>
              <ThemedText style={CommonStyles.label}>Amount *</ThemedText>
              <TextInput
                placeholder="0.00"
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
              {Platform.OS === 'web' ? (
                <TextInput
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={AppColors.slate400}
                  value={form.date}
                  onChangeText={(date) => setForm((f) => ({ ...f, date }))}
                  style={[CommonStyles.input, styles.input]}
                />
              ) : (
                <Pressable
                  style={[CommonStyles.input, styles.categorySelector]}
                  onPress={() => setShowDatePicker(true)}
                >
                  <ThemedText style={styles.categorySelectorText}>
                    {new Date(form.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </ThemedText>
                  <ThemedText style={styles.categorySelectorIcon}>📅</ThemedText>
                </Pressable>
              )}
              {showDatePicker && Platform.OS !== 'web' && (
                <DateTimePicker
                  value={new Date(form.date)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, selectedDate) => {
                    setShowDatePicker(Platform.OS === 'ios');
                    if (selectedDate) {
                      setForm((f) => ({
                        ...f,
                        date: selectedDate.toISOString().slice(0, 10)
                      }));
                    }
                  }}
                />
              )}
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
                onPress={() => void handleAdd()}
              >
                <ThemedText style={CommonStyles.buttonPrimaryText}>Save Transaction</ThemedText>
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
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  filterButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    backgroundColor: 'transparent',
  },
  filterButtonActive: {
    backgroundColor: AppColors.primaryLight,
    borderColor: AppColors.primary,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.slate600,
  },
  filterButtonTextActive: {
    color: AppColors.primary,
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
  filtersContainer: {
    maxHeight: 220,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate200,
    backgroundColor: AppColors.slate50,
  },
  filtersContent: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  filterItem: {
    marginBottom: Spacing.md,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.slate700,
    marginBottom: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  filterButtons: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    backgroundColor: AppColors.surfaceElevated,
  },
  filterChipActive: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: AppColors.slate700,
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  clearFiltersButton: {
    marginTop: Spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: BorderRadius.md,
    backgroundColor: AppColors.dangerLight,
    alignSelf: 'flex-start',
  },
  clearFiltersText: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.dangerDark,
  },
  clearFiltersButtonEmpty: {
    marginTop: Spacing.md,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: BorderRadius.md,
    backgroundColor: AppColors.primary,
  },
  clearFiltersTextEmpty: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  resultsBar: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: AppColors.slate50,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate200,
  },
  resultsText: {
    fontSize: 12,
    color: AppColors.slate600,
    fontWeight: '500',
  },
  listContent: {
    padding: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing['3xl'],
  },
  transactionCard: {
    ...CommonStyles.card,
    marginBottom: Spacing.sm,
  },
  cardContent: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  leftContent: {
    flex: 1,
    gap: Spacing.xs,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  typeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  typeText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.slate800,
  },
  description: {
    fontSize: 13,
    color: AppColors.slate600,
    lineHeight: 18,
  },
  dateText: {
    fontSize: 12,
    color: AppColors.slate500,
    marginTop: Spacing.xs,
  },
  rightContent: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  amount: {
    fontSize: 20,
    fontWeight: '700',
  },
  deleteButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    backgroundColor: AppColors.dangerLight,
  },
  deleteText: {
    color: AppColors.dangerDark,
    fontSize: 11,
    fontWeight: '600',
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
  segmentIncomeActive: {
    backgroundColor: AppColors.success,
  },
  segmentExpenseActive: {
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


