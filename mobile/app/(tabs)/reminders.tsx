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
  Linking,
  AppState,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { previewNotificationSound } from '@/lib/notifications';
import {
  createReminder,
  deleteReminder,
  getUpcomingReminders,
  getAllReminders,
  toggleReminderCompletion,
  hardDeleteReminder,
  updateReminderNotes,
  markReminderAsFailed,
  type Reminder,
  type ReminderPriority,
  type ReminderRecurring,
} from '@/services/reminders';
import { CommonStyles, AppColors, Spacing, BorderRadius, Shadows } from '@/constants/styles';

type FormState = {
  title: string;
  description: string;
  date: string;
  time: string;
  category: string;
  priority: ReminderPriority;
  recurring: ReminderRecurring;
};

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getCurrentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export default function RemindersScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Reminder[]>([]);
  const [historyItems, setHistoryItems] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<'calendar' | 'reminders' | 'history'>('calendar');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [showDateMenu, setShowDateMenu] = useState(false);
  const [menuDate, setMenuDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [longPressedItem, setLongPressedItem] = useState<Reminder | null>(null);
  const [notesModalVisible, setNotesModalVisible] = useState(false);
  const [editingNotesItem, setEditingNotesItem] = useState<Reminder | null>(null);
  const [notesText, setNotesText] = useState('');
  const [form, setForm] = useState<FormState>({
    title: '',
    description: '',
    date: getTodayIsoDate(),
    time: getCurrentTime(),
    category: 'Other',
    priority: 'medium',
    recurring: 'none',
  });

  useEffect(() => {
    void load();
    if (activeTab === 'history') {
      void loadHistory();
    }
  }, [activeTab]);

  // Auto-refresh when app comes to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        console.log('🔄 App foregrounded - refreshing reminders');
        void load();
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Periodic refresh to move past reminders to history
  useEffect(() => {
    const interval = setInterval(() => {
      console.log('⏰ Periodic refresh triggered');
      void load();
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, []); // No dependencies - runs once on mount

  async function load() {
    try {
      setLoading(true);
      const data = await getUpcomingReminders();
      console.log(`📋 Loaded ${data.length} upcoming reminders`);
      setItems(data);
      // Also refresh history to catch items that moved
      const historyData = await getAllReminders();
      console.log(`📜 Loaded ${historyData.length} history items`);
      setHistoryItems(historyData);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load reminders from local storage.');
    } finally {
      setLoading(false);
    }
  }

  async function loadHistory() {
    try {
      setLoading(true);
      const data = await getAllReminders();
      setHistoryItems(data);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load history from local storage.');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleComplete(item: Reminder) {
    try {
      const updated = await toggleReminderCompletion(item.id);
      if (updated.completed === 1) {
        setItems((prev) => prev.filter((r) => r.id !== item.id));
        if (activeTab === 'history') {
          void loadHistory();
        }
      } else {
        setItems((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
      }
      setHistoryItems((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to update reminder.');
    }
  }

  async function handleMarkFailed(item: Reminder) {
    try {
      const updated = await markReminderAsFailed(item.id);
      setItems((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
      setHistoryItems((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to mark reminder as failed.');
    }
  }

  async function handleDelete(item: Reminder) {
    Alert.alert('Delete Reminder', 'Are you sure you want to delete this reminder?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await hardDeleteReminder(item.id);
            setItems((prev) => prev.filter((r) => r.id !== item.id));
            setHistoryItems((prev) => prev.filter((r) => r.id !== item.id));
            setLongPressedItem(null);
          } catch (e) {
            console.error(e);
            Alert.alert('Error', 'Failed to delete reminder.');
          }
        },
      },
    ]);
  }

  function handleOpenNotes(item: Reminder) {
    setEditingNotesItem(item);
    setNotesText(item.notes || '');
    setNotesModalVisible(true);
  }

  async function handleSaveNotes() {
    if (!editingNotesItem) return;

    try {
      const updated = await updateReminderNotes(editingNotesItem.id, notesText);
      setHistoryItems((prev) => prev.map((r) => (r.id === editingNotesItem.id ? updated : r)));
      setItems((prev) => prev.map((r) => (r.id === editingNotesItem.id ? updated : r)));
      setNotesModalVisible(false);
      setEditingNotesItem(null);
      setNotesText('');
    } catch (e) {
      console.error('Error saving notes:', e);
      const errorMsg = e instanceof Error ? e.message : 'Unknown error';
      Alert.alert('Error', `Failed to save notes: ${errorMsg}`);
    }
  }

  async function handleAdd() {
    if (!form.title.trim()) {
      Alert.alert('Missing title', 'Please enter a reminder title.');
      return;
    }

    try {
      const created = await createReminder({
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        reminder_date: form.date,
        reminder_time: form.time,
        event_time: form.time,
        category: form.category,
        priority: form.priority,
        recurring: form.recurring,
      });
      setItems((prev) => [created, ...prev]);
      
      setModalVisible(false);
      setForm({
        title: '',
        description: '',
        date: getTodayIsoDate(),
        time: getCurrentTime(),
        category: 'Other',
        priority: 'medium',
        recurring: 'none',
      });
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save reminder locally.');
    }
  }

  function openModalForDate(date: Date) {
    setSelectedDate(date);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    setForm({
      title: '',
      description: '',
      date: dateStr,
      time: getCurrentTime(),
      category: 'Other',
      priority: 'medium',
      recurring: 'none',
    });
    setShowDateMenu(false);
    setMenuDate(null);
    setModalVisible(true);
  }

  function handleDateClick(date: Date) {
    setMenuDate(date);
    setSelectedDate(date);
    setShowDateMenu(true);
  }

  // Calendar helper functions
  function getDaysInMonth(date: Date): Date[] {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days: Date[] = [];
    
    // Add padding days from previous month
    const firstDayOfWeek = firstDay.getDay();
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = new Date(year, month, -i);
      days.push(day);
    }
    
    // Add days of current month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    
    // Add padding days from next month
    const remainingDays = 42 - days.length; // 6 rows * 7 days
    for (let i = 1; i <= remainingDays; i++) {
      days.push(new Date(year, month + 1, i));
    }
    
    return days;
  }

  function isSameDay(date1: Date, date2: Date): boolean {
    return (
      date1.getDate() === date2.getDate() &&
      date1.getMonth() === date2.getMonth() &&
      date1.getFullYear() === date2.getFullYear()
    );
  }

  function hasRemindersOnDate(date: Date): boolean {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    return items.some(item => item.reminder_date === dateStr);
  }

  function getRemindersForDate(date: Date): Reminder[] {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    return items.filter(item => item.reminder_date === dateStr);
  }

  function previousMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  }

  function nextMonth() {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));
  }

  function getPriorityColor(priority: ReminderPriority) {
    switch (priority) {
      case 'high':
        return { bg: AppColors.dangerLight, text: AppColors.dangerDark };
      case 'medium':
        return { bg: AppColors.slate200, text: AppColors.slate700 };
      case 'low':
        return { bg: AppColors.successLight, text: AppColors.successDark };
      default:
        return { bg: AppColors.slate200, text: AppColors.slate700 };
    }
  }

  async function openNotificationSettings() {
    try {
      if (Platform.OS === 'ios') {
        await Linking.openSettings();
      } else if (Platform.OS === 'android') {
        // Try to open notification channel settings first, fall back to app settings
        await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
          { key: 'android.provider.extra.APP_PACKAGE', value: 'host.exp.exponent' }
        ]).catch(() => {
          // Fallback to general app settings
          Linking.openSettings();
        });
      }
    } catch (error) {
      Alert.alert('Cannot Open Settings', 'Please open notification settings manually from your device settings.');
    }
  }

  return (
    <View style={[CommonStyles.screenContainer, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      {/* Header with Title */}
      <View style={[CommonStyles.pageHeader, { padding: Spacing.lg, paddingBottom: 0 }]}>
        <ThemedText style={[CommonStyles.pageTitle, { marginBottom: Spacing.xl, textAlign: 'center' }]}>Reminders</ThemedText>
      </View>
      
      {/* Tabs */}
      <View style={styles.tabsWrapper}>
        <View style={styles.tabsContainer}>
          <Pressable 
            style={styles.tab}
            onPress={() => setActiveTab('calendar')}
          >
            <ThemedText style={[styles.tabText, activeTab === 'calendar' && styles.tabTextActive]}>
              Calendar
            </ThemedText>
            {activeTab === 'calendar' ? <View style={styles.tabIndicator} /> : null}
          </Pressable>
          <Pressable 
            style={styles.tab}
            onPress={() => setActiveTab('reminders')}
          >
            <ThemedText style={[styles.tabText, activeTab === 'reminders' && styles.tabTextActive]}>
              Upcoming ({items.length})
            </ThemedText>
            {activeTab === 'reminders' ? <View style={styles.tabIndicator} /> : null}
          </Pressable>
          <Pressable 
            style={styles.tab}
            onPress={() => setActiveTab('history')}
          >
            <ThemedText style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
              History
            </ThemedText>
            {activeTab === 'history' ? <View style={styles.tabIndicator} /> : null}
          </Pressable>
        </View>
      </View>

      {/* Calendar View */}
      {activeTab === 'calendar' ? (
        <ScrollView
          contentContainerStyle={styles.calendarContainer}
          showsVerticalScrollIndicator={false}
        >
          {/* Calendar Header */}
          <View style={styles.calendarCard}>
            <View style={styles.calendarHeader}>
              <Pressable style={styles.monthButton} onPress={previousMonth}>
                <ThemedText style={styles.monthButtonText}>‹</ThemedText>
              </Pressable>
              <ThemedText style={styles.monthTitle}>
                {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </ThemedText>
              <Pressable style={styles.monthButton} onPress={nextMonth}>
                <ThemedText style={styles.monthButtonText}>›</ThemedText>
              </Pressable>
            </View>

            {/* Day Labels */}
            <View style={styles.dayLabelsRow}>
              {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => (
                <View key={day} style={styles.dayLabel}>
                  <ThemedText style={styles.dayLabelText}>{day}</ThemedText>
                </View>
              ))}
            </View>

            {/* Calendar Grid */}
            <View style={styles.calendarGrid}>
              {getDaysInMonth(currentMonth).map((date, index) => {
                const isToday = isSameDay(date, new Date());
                const isSelected = menuDate && isSameDay(date, menuDate);
                const isCurrentMonth = date.getMonth() === currentMonth.getMonth();
                const hasReminders = hasRemindersOnDate(date);

                return (
                  <Pressable
                    key={index}
                    style={[
                      styles.calendarDay,
                      isToday && styles.calendarDayToday,
                      isSelected && styles.calendarDaySelected,
                      !isCurrentMonth && styles.calendarDayOtherMonth,
                    ]}
                    onPress={() => handleDateClick(date)}
                  >
                    <ThemedText
                      style={[
                        styles.calendarDayText,
                        !isCurrentMonth && styles.calendarDayTextOtherMonth,
                        isToday && styles.calendarDayTextToday,
                        isSelected && styles.calendarDayTextSelected,
                      ]}
                    >
                      {date.getDate()}
                    </ThemedText>
                    {hasReminders ? (
                      <View style={styles.reminderDot} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {/* Legend */}
            <View style={styles.legendContainer}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#f97316' }]} />
                <ThemedText style={styles.legendText}>Has Reminders</ThemedText>
              </View>
            </View>
          </View>

          {/* Date Action Menu */}
          {showDateMenu && menuDate ? (
            <Pressable
              style={styles.dateMenuOverlay}
              onPress={() => setShowDateMenu(false)}
            >
              <Pressable onPress={(e) => e.stopPropagation()}>
                <View style={styles.dateMenuCard}>
                  <View style={styles.dateMenuHeader}>
                    <ThemedText style={styles.dateMenuTitle}>
                      {menuDate.toLocaleDateString('en-US', { 
                        weekday: 'short',
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </ThemedText>
                    <Pressable onPress={() => setShowDateMenu(false)}>
                      <ThemedText style={styles.dateMenuClose}>✕</ThemedText>
                    </Pressable>
                  </View>
                  
                  {/* Show reminders for this date */}
                  {(() => {
                    const dateReminders = getRemindersForDate(menuDate);
                    return dateReminders.length > 0 ? (
                      <View style={styles.dateMenuReminders}>
                        <ThemedText style={styles.dateMenuRemindersTitle}>
                          {dateReminders.length} Reminder{dateReminders.length > 1 ? 's' : ''} on this day
                        </ThemedText>
                        {dateReminders.map((reminder) => {
                          const priorityColors = getPriorityColor(reminder.priority);
                          return (
                            <View key={reminder.id} style={styles.dateMenuReminderItem}>
                              <View style={styles.dateMenuReminderHeader}>
                                <ThemedText style={styles.dateMenuReminderTitle} numberOfLines={1}>
                                  {reminder.title}
                                </ThemedText>
                                <View style={[styles.dateMenuPriorityBadge, { backgroundColor: priorityColors.bg }]}>
                                  <ThemedText style={[styles.dateMenuPriorityText, { color: priorityColors.text }]}>
                                    {reminder.priority.toUpperCase()}
                                  </ThemedText>
                                </View>
                              </View>
                              <ThemedText style={styles.dateMenuReminderTime}>
                                🕔 {reminder.event_time || reminder.reminder_time}
                              </ThemedText>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={styles.dateMenuNoReminders}>
                        <ThemedText style={styles.dateMenuNoRemindersText}>
                          No reminders scheduled
                        </ThemedText>
                      </View>
                    );
                  })()}
                  
                  <Pressable 
                    style={styles.dateMenuOption}
                    onPress={() => openModalForDate(menuDate)}
                  >
                    <ThemedText style={styles.dateMenuOptionText}>+ Add Reminder</ThemedText>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          ) : null}

        </ScrollView>
      ) : activeTab === 'reminders' ? (
        /* Reminders List View */
        <>
          {/* List Header */}
          <View style={styles.listHeader}>
            <ThemedText style={styles.listTitle}>My Reminders</ThemedText>
            <Pressable style={styles.addButton} onPress={() => openModalForDate(new Date())}>
              <ThemedText style={styles.addButtonText}>+ Add Reminder</ThemedText>
            </Pressable>
          </View>
          
          {loading ? (
            <View style={CommonStyles.emptyState}>
              <ThemedText style={CommonStyles.emptyStateText}>Loading reminders...</ThemedText>
            </View>
          ) : items.length === 0 ? (
            <View style={CommonStyles.emptyState}>
              <ThemedText style={CommonStyles.emptyStateText}>
                No reminders yet. Add your first alarm or reminder.
              </ThemedText>
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
            const priorityColors = getPriorityColor(item.priority);
            return (
              <View style={[styles.reminderCard, item.completed && styles.completedCard]}>
                <View style={styles.cardContent}>
                  <View style={styles.leftContent}>
                    <View style={styles.titleRow}>
                      <ThemedText
                        style={[
                          styles.title,
                          item.completed && styles.completedText,
                        ]}
                      >
                        {item.title}
                      </ThemedText>
                      {item.completed ? (
                        <View style={styles.completedBadge}>
                          <ThemedText style={styles.completedBadgeText}>Completed</ThemedText>
                        </View>
                      ) : null}
                    </View>
                    
                    {item.description ? (
                      <ThemedText style={styles.description}>{item.description}</ThemedText>
                    ) : null}
                    
                    <View style={styles.metaRow}>
                      <View style={styles.metaItem}>
                        <ThemedText style={styles.metaText}>
                          {new Date(item.reminder_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </ThemedText>
                      </View>
                      <View style={styles.metaItem}>
                        <ThemedText style={styles.metaText}>
                          {item.event_time || item.reminder_time}
                        </ThemedText>
                      </View>
                      {item.category && item.category !== 'Other' ? (
                        <View style={styles.metaItem}>
                          <ThemedText style={styles.metaText}>{item.category}</ThemedText>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.badgesRow}>
                      <View style={[styles.priorityBadge, { backgroundColor: priorityColors.bg }]}>
                        <ThemedText style={[styles.priorityText, { color: priorityColors.text }]}>
                          {item.priority.toUpperCase()}
                        </ThemedText>
                      </View>
                      {item.recurring && item.recurring !== 'none' ? (
                        <View style={styles.recurringBadge}>
                          <ThemedText style={styles.recurringText}>{item.recurring}</ThemedText>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.actionsColumn}>
                    <Pressable
                      style={styles.actionButton}
                      onPress={() => handleToggleComplete(item)}
                    >
                      <ThemedText style={styles.actionText}>
                        {item.completed ? '↻ Restore' : '✓ Done'}
                      </ThemedText>
                    </Pressable>
                    <Pressable style={styles.deleteButton} onPress={() => handleDelete(item)}>
                      <ThemedText style={styles.deleteText}>Delete</ThemedText>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          }}
        />
          )}
        </>
      ) : (
        /* History View */
        <>
          <View style={styles.listHeader}>
            <ThemedText style={styles.listTitle}>History</ThemedText>
          </View>
          
          {loading ? (
            <View style={CommonStyles.emptyState}>
              <ThemedText style={CommonStyles.emptyStateText}>Loading history...</ThemedText>
            </View>
          ) : historyItems.length === 0 ? (
            <View style={CommonStyles.emptyState}>
              <ThemedText style={CommonStyles.emptyStateText}>
                No reminders in history yet.
              </ThemedText>
            </View>
          ) : (
            <FlatList
              data={historyItems}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                    const priorityColors = getPriorityColor(item.priority);
                    const isPast = new Date(item.reminder_date + 'T' + item.reminder_time) < new Date();
                    
                    return (
                      <Pressable
                        key={`reminder-${item.id}`}
                        style={[styles.reminderCard, item.completed && styles.completedCard, item.failed === 1 && styles.failedCard]}
                        onLongPress={() => handleDelete(item)}
                      >
                        <View style={styles.cardContent}>
                          <View style={styles.leftContent}>
                            <View style={styles.titleRow}>
                              <ThemedText
                                style={[
                                  styles.title,
                                  item.completed && styles.completedText,
                                ]}
                              >
                                {item.title}
                              </ThemedText>
                              {item.completed ? (
                                <View style={styles.completedBadge}>
                                  <ThemedText style={styles.completedBadgeText}>✓ Done</ThemedText>
                                </View>
                              ) : null}
                              {item.failed === 1 ? (
                                <View style={styles.failedBadge}>
                                  <ThemedText style={styles.failedBadgeText}>✕ Failed</ThemedText>
                                </View>
                              ) : null}
                              {!item.completed && item.failed !== 1 && isPast ? (
                                <View style={styles.pendingBadge}>
                                  <ThemedText style={styles.pendingBadgeText}>! Pending</ThemedText>
                                </View>
                              ) : null}
                            </View>
                            
                        {item.description ? (
                          <ThemedText style={styles.description}>{item.description}</ThemedText>
                        ) : null}
                        
                        <View style={styles.metaRow}>
                          <View style={styles.metaItem}>
                            <ThemedText style={styles.metaText}>
                              {new Date(item.reminder_date).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </ThemedText>
                          </View>
                          <View style={styles.metaItem}>
                            <ThemedText style={styles.metaText}>
                              {item.event_time || item.reminder_time}
                            </ThemedText>
                          </View>
                          {item.category && item.category !== 'Other' ? (
                            <View style={styles.metaItem}>
                              <ThemedText style={styles.metaText}>{item.category}</ThemedText>
                            </View>
                          ) : null}
                        </View>

                        <View style={styles.badgesRow}>
                          <View style={[styles.priorityBadge, { backgroundColor: priorityColors.bg }]}>
                            <ThemedText style={[styles.priorityText, { color: priorityColors.text }]}>
                              {item.priority.toUpperCase()}
                            </ThemedText>
                          </View>
                        </View>
                      </View>

                      <View style={styles.actionsColumn}>
                        <Pressable
                          style={[styles.actionButton, item.completed && styles.completedButton]}
                          onPress={() => handleToggleComplete(item)}
                        >
                          <ThemedText style={[styles.actionText, item.completed && styles.completedActionText]}>
                            {item.completed ? '↻' : '✓'}
                          </ThemedText>
                        </Pressable>
                        <Pressable
                          style={[styles.crossButton, item.failed === 1 && styles.crossButtonActive]}
                          onPress={() => handleMarkFailed(item)}
                        >
                          <ThemedText style={[styles.crossButtonText, item.failed === 1 && styles.crossButtonTextActive]}>✕</ThemedText>
                        </Pressable>
                        <Pressable
                          style={[styles.notesButton, item.notes && styles.notesButtonFilled]}
                          onPress={() => handleOpenNotes(item)}
                        >
                          <ThemedText style={styles.notesButtonText}>📝</ThemedText>
                        </Pressable>
                      </View>
                    </View>
                    {item.notes ? (
                      <View style={styles.notesPreview}>
                        <ThemedText style={styles.notesPreviewText} numberOfLines={2}>
                          {item.notes}
                        </ThemedText>
                      </View>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          )}
        </>
      )}

      {/* Add Reminder Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={CommonStyles.modalOverlay}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setModalVisible(false)} />
          <View style={[CommonStyles.modalContent, { paddingBottom: Spacing.xl }]}>
            <View style={CommonStyles.modalHeader}>
              <ThemedText style={CommonStyles.modalTitle}>
                New Reminder
              </ThemedText>
              <Pressable onPress={() => setModalVisible(false)}>
                <ThemedText style={styles.closeButton}>✕</ThemedText>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>

            {/* Title Input */}
            <View style={styles.formGroup}>
              <ThemedText style={CommonStyles.label}>What do you want to be reminded about? *</ThemedText>
              <TextInput
                placeholder="Enter reminder title..."
                placeholderTextColor={AppColors.slate400}
                value={form.title}
                onChangeText={(title) => setForm((f) => ({ ...f, title }))}
                style={[CommonStyles.input, styles.input, styles.titleInput]}
                autoFocus
              />
            </View>

            {/* Date Picker */}
            <View style={styles.formGroup}>
              <ThemedText style={CommonStyles.label}>Date *</ThemedText>
              <Pressable
                style={styles.dateButton}
                onPress={() => setShowDatePicker(true)}
              >
                <ThemedText style={styles.dateButtonText}>
                  {new Date(form.date).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </ThemedText>
              </Pressable>
              {showDatePicker ? (
                <DateTimePicker
                  value={(() => {
                    const [year, month, day] = form.date.split('-').map(Number);
                    return new Date(year, month - 1, day);
                  })()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, selectedDate) => {
                    if (Platform.OS === 'android') {
                      setShowDatePicker(false);
                    }
                    if (event.type === 'set' && selectedDate) {
                      const year = selectedDate.getFullYear();
                      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
                      const day = String(selectedDate.getDate()).padStart(2, '0');
                      const dateStr = `${year}-${month}-${day}`;
                      setForm((f) => ({ ...f, date: dateStr }));
                      if (Platform.OS === 'ios') {
                        setShowDatePicker(false);
                      }
                    } else if (event.type === 'dismissed') {
                      setShowDatePicker(false);
                    }
                  }}
                />
              ) : null}
            </View>

            {/* Time Picker */}
            <View style={styles.formGroup}>
              <ThemedText style={CommonStyles.label}>Time *</ThemedText>
              <Pressable
                style={styles.dateButton}
                onPress={() => setShowTimePicker(true)}
              >
                <ThemedText style={styles.dateButtonText}>{form.time}</ThemedText>
              </Pressable>
              {showTimePicker ? (
                <DateTimePicker
                  value={(() => {
                    const [hours, minutes] = form.time.split(':');
                    const date = new Date();
                    date.setHours(parseInt(hours) || 0, parseInt(minutes) || 0);
                    return date;
                  })()}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(event, selectedTime) => {
                    if (Platform.OS === 'android') {
                      setShowTimePicker(false);
                    }
                    if (event.type === 'set' && selectedTime) {
                      const hours = String(selectedTime.getHours()).padStart(2, '0');
                      const minutes = String(selectedTime.getMinutes()).padStart(2, '0');
                      setForm((f) => ({ ...f, time: `${hours}:${minutes}` }));
                      if (Platform.OS === 'ios') {
                        setShowTimePicker(false);
                      }
                    } else if (event.type === 'dismissed') {
                      setShowTimePicker(false);
                    }
                  }}
                />
              ) : null}
            </View>

            {/* Notification Info */}
            <View style={styles.formGroup}>
                <ThemedText style={CommonStyles.label}>Notifications</ThemedText>
                <ThemedText style={styles.notificationHint}>
                  🔔 You'll receive notifications 2 hours before, 15 minutes before, and at event time
                </ThemedText>
                <Pressable
                  style={styles.testSoundButton}
                  onPress={async () => {
                    try {
                      await previewNotificationSound(false);
                    } catch (error) {
                      console.error('Failed to preview sound:', error);
                      Alert.alert('Preview Failed', 'Could not play sound preview. Please check notification permissions.');
                    }
                  }}
                >
                  <ThemedText style={styles.testSoundText}>
                    🔊 Test Notification Sound
                  </ThemedText>
                </Pressable>
                <Pressable
                  style={styles.customizeSoundsLink}
                  onPress={openNotificationSettings}
                >
                  <ThemedText style={styles.customizeSoundsText}>
                    ⚙️ Customize sounds in system settings
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}
            </ScrollView>

            {/* Modal Actions */}
            <View style={styles.modalActions}>
              <Pressable
                style={[CommonStyles.buttonOutline, { flex: 1 }]}
                onPress={() => setModalVisible(false)}
              >
                <ThemedText style={CommonStyles.buttonOutlineText}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[CommonStyles.buttonPrimary, { flex: 1, backgroundColor: '#7c3aed' }]}
                onPress={() => void handleAdd()}
              >
                <ThemedText style={CommonStyles.buttonPrimaryText}>
                  Set Reminder
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Notes Modal */}
      <Modal visible={notesModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={CommonStyles.modalOverlay}
        >
          <Pressable style={{ flex: 1 }} onPress={() => setNotesModalVisible(false)} />
          <View style={[CommonStyles.modalContent, { paddingBottom: Spacing.xl }]}>
            <View style={CommonStyles.modalHeader}>
              <ThemedText style={CommonStyles.modalTitle}>Notes</ThemedText>
              <Pressable onPress={() => setNotesModalVisible(false)}>
                <ThemedText style={styles.closeButton}>✕</ThemedText>
              </Pressable>
            </View>

            <View style={styles.formGroup}>
              <ThemedText style={CommonStyles.label}>Add notes about this reminder</ThemedText>
              <TextInput
                placeholder="e.g., Failed to complete on time, will reschedule..."
                placeholderTextColor={AppColors.slate400}
                multiline
                numberOfLines={4}
                value={notesText}
                onChangeText={setNotesText}
                style={[CommonStyles.input, styles.notesInput]}
              />
            </View>

            <View style={styles.modalActions}>
              <Pressable
                style={[CommonStyles.buttonOutline, { flex: 1 }]}
                onPress={() => setNotesModalVisible(false)}
              >
                <ThemedText style={CommonStyles.buttonOutlineText}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[CommonStyles.buttonPrimary, { flex: 1, backgroundColor: '#7c3aed' }]}
                onPress={() => void handleSaveNotes()}
              >
                <ThemedText style={CommonStyles.buttonPrimaryText}>Save Notes</ThemedText>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  tabsWrapper: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    alignItems: 'center',
  },
  tabsContainer: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: AppColors.slate200,
    width: '100%',
    maxWidth: 400,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    position: 'relative',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: AppColors.slate500,
  },
  tabTextActive: {
    color: '#7c3aed',
    fontWeight: '700',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -2,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#7c3aed',
    borderRadius: 2,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.slate800,
  },
  addButton: {
    ...CommonStyles.buttonPrimary,
    backgroundColor: '#7c3aed',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  addButtonText: {
    ...CommonStyles.buttonPrimaryText,
    fontSize: 14,
  },
  listContent: {
    padding: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing['3xl'],
  },
  reminderCard: {
    ...CommonStyles.card,
    marginBottom: Spacing.sm,
  },
  completedCard: {
    opacity: 0.7,
    backgroundColor: AppColors.slate100,
  },
  failedCard: {
    backgroundColor: '#fee2e2',
    borderColor: '#fecaca',
    borderWidth: 1,
  },
  cardContent: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  leftContent: {
    flex: 1,
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.slate800,
    flex: 1,
  },
  completedText: {
    textDecorationLine: 'line-through',
  },
  completedBadge: {
    backgroundColor: AppColors.successLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  completedBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: AppColors.successDark,
  },
  pendingBadge: {
    backgroundColor: AppColors.warningLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: AppColors.warningDark,
  },
  failedBadge: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  failedBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#dc2626',
  },
  completedButton: {
    backgroundColor: AppColors.slate200,
  },
  completedActionText: {
    color: AppColors.slate600,
  },
  description: {
    fontSize: 13,
    color: AppColors.slate600,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: Spacing.sm,
    backgroundColor: AppColors.slate100,
    borderRadius: BorderRadius.sm,
  },
  metaText: {
    fontSize: 12,
    color: AppColors.slate700,
    fontWeight: '500',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  priorityBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  recurringBadge: {
    backgroundColor: AppColors.slate200,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  recurringText: {
    fontSize: 10,
    fontWeight: '500',
    color: AppColors.slate700,
  },
  actionsColumn: {
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  actionButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: AppColors.successLight,
    minWidth: 32,
    alignItems: 'center',
  },
  actionText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppColors.successDark,
  },
  notesButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: AppColors.slate200,
    minWidth: 32,
    alignItems: 'center',
  },
  notesButtonFilled: {
    backgroundColor: AppColors.info,
  },
  notesButtonText: {
    fontSize: 11,
  },
  notesPreview: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: AppColors.slate200,
  },
  notesPreviewText: {
    fontSize: 12,
    color: AppColors.slate600,
    fontStyle: 'italic',
  },
  notesInput: {
    height: 100,
    textAlignVertical: 'top',
  },
  crossButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: AppColors.slate300,
    minWidth: 32,
    alignItems: 'center',
  },
  crossButtonActive: {
    backgroundColor: '#dc2626',
  },
  crossButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppColors.slate700,
  },
  crossButtonTextActive: {
    color: '#ffffff',
  },
  deleteButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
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
  formGroup: {
    marginBottom: Spacing.md,
  },
  notificationHint: {
    fontSize: 12,
    color: AppColors.slate500,
    marginTop: Spacing.xs,
    fontStyle: 'italic',
  },
  testSoundButton: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: AppColors.primary,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    ...Shadows.sm,
  },
  testSoundText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  customizeSoundsLink: {
    marginTop: Spacing.xs,
    paddingVertical: Spacing.xs,
    alignItems: 'center',
  },
  customizeSoundsText: {
    fontSize: 12,
    color: AppColors.primary,
    textDecorationLine: 'underline',
  },
  formRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  input: {
    fontSize: 14,
  },
  dateButton: {
    ...CommonStyles.input,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  dateButtonText: {
    fontSize: 14,
    color: AppColors.slate800,
    fontWeight: '500',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
    paddingTop: 10,
  },
  segmentContainer: {
    flexDirection: 'row',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: AppColors.slate300,
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    backgroundColor: 'transparent',
    minWidth: 80,
  },
  segmentSmall: {
    paddingHorizontal: 16,
  },
  segmentActive: {
    backgroundColor: AppColors.primary,
  },
  segmentHighActive: {
    backgroundColor: AppColors.danger,
  },
  segmentLowActive: {
    backgroundColor: AppColors.success,
  },
  segmentTextActive: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 13,
  },
  segmentTextInactive: {
    color: AppColors.slate600,
    fontSize: 13,
  },
  calendarContainer: {
    padding: Spacing.lg,
    paddingBottom: Spacing['3xl'],
  },
  calendarCard: {
    ...CommonStyles.card,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    backgroundColor: AppColors.surfaceElevated,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  monthButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: AppColors.slate100,
  },
  monthButtonText: {
    fontSize: 20,
    color: AppColors.slate700,
    fontWeight: '600',
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: AppColors.slate900,
  },
  dayLabelsRow: {
    flexDirection: 'row',
    marginBottom: Spacing.sm,
  },
  dayLabel: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  dayLabelText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.slate600,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDay: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
    marginBottom: 2,
    position: 'relative',
  },
  calendarDayToday: {
    backgroundColor: AppColors.slate100,
  },
  calendarDaySelected: {
    backgroundColor: '#fef3c7',
  },
  calendarDayOtherMonth: {
    opacity: 0.3,
  },
  calendarDayText: {
    fontSize: 14,
    fontWeight: '500',
    color: AppColors.slate800,
  },
  calendarDayTextToday: {
    fontWeight: '700',
    color: AppColors.slate900,
  },
  calendarDayTextSelected: {
    fontWeight: '700',
    color: AppColors.slate900,
  },
  calendarDayTextOtherMonth: {
    color: AppColors.slate400,
  },
  reminderDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3b82f6',
  },
  legendContainer: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.lg,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: AppColors.slate200,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 13,
    color: AppColors.slate600,
    fontWeight: '500',
  },
  dateMenuOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    zIndex: 1000,
  },
  dateMenuCard: {
    ...CommonStyles.card,
    width: '80%',
    maxWidth: 300,
    padding: 0,
    overflow: 'hidden',
  },
  dateMenuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: AppColors.slate50,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate200,
  },
  dateMenuTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: AppColors.slate800,
  },
  dateMenuClose: {
    fontSize: 18,
    color: AppColors.slate500,
  },
  dateMenuOption: {
    padding: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate100,
  },
  dateMenuOptionText: {
    fontSize: 15,
    fontWeight: '500',
    color: AppColors.slate700,
  },
  dateMenuReminders: {
    padding: Spacing.md,
    backgroundColor: AppColors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate200,
  },
  dateMenuRemindersTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
  },
  dateMenuReminderItem: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    backgroundColor: AppColors.surface,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: AppColors.slate200,
  },
  dateMenuReminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  dateMenuReminderTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.slate800,
    flex: 1,
    marginRight: Spacing.xs,
  },
  dateMenuReminderTime: {
    fontSize: 11,
    color: AppColors.slate600,
  },
  dateMenuPriorityBadge: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  dateMenuPriorityText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dateMenuNoReminders: {
    padding: Spacing.lg,
    alignItems: 'center',
    backgroundColor: AppColors.slate50,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.slate200,
  },
  dateMenuNoRemindersText: {
    fontSize: 13,
    color: AppColors.slate500,
    fontStyle: 'italic',
  },
  dateDisplayCard: {
    backgroundColor: AppColors.slate50,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: AppColors.slate200,
  },
  dateDisplayLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.slate600,
    marginBottom: Spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dateDisplayValue: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.slate800,
    marginBottom: Spacing.xs,
  },
  dateDisplayTime: {
    fontSize: 15,
    color: '#7c3aed',
    fontWeight: '600',
    marginBottom: Spacing.md,
  },
  notificationInfo: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: AppColors.slate200,
  },
  notificationInfoText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.slate700,
    marginBottom: 4,
  },
  notificationInfoItem: {
    fontSize: 11,
    color: AppColors.slate600,
    marginLeft: Spacing.sm,
    lineHeight: 16,
  },
  titleInput: {
    fontSize: 15,
    fontWeight: '500',
  },
  notificationOptions: {
    gap: Spacing.md,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    borderColor: AppColors.slate300,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  checkboxChecked: {
    backgroundColor: '#7c3aed',
    borderColor: '#7c3aed',
  },
  checkboxCheck: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxLabel: {
    fontSize: 14,
    color: AppColors.slate700,
    fontWeight: '500',
  },
  customIntervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  customIntervalInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  notificationPreview: {
    fontSize: 12,
    color: AppColors.slate600,
    fontStyle: 'italic',
    marginTop: Spacing.xs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
});
