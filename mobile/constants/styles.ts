import { StyleSheet, Platform } from 'react-native';

// Color palette matching web design
export const AppColors = {
  // Background colors
  background: '#ffffff',
  surface: '#f8f8f8',
  surfaceElevated: '#ffffff',
  
  // Text colors
  textPrimary: '#1a1a1a',
  textSecondary: '#4a4a4a',
  textTertiary: '#888888',
  
  // Border colors
  borderLight: '#eeeeee',
  border: '#d4d4d4',
  borderDark: '#b0b0b0',
  
  // Slate colors (matching Tailwind slate)
  slate50: '#f8fafc',
  slate100: '#f1f5f9',
  slate200: '#e2e8f0',
  slate300: '#cbd5e1',
  slate400: '#94a3b8',
  slate500: '#64748b',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1e293b',
  slate900: '#0f172a',
  
  // Accent colors
  primary: '#0f766e',
  primaryHover: '#0d5f5a',
  success: '#16a34a',
  successLight: '#dcfce7',
  successDark: '#15803d',
  danger: '#dc2626',
  dangerLight: '#fee2e2',
  dangerDark: '#b91c1c',
  warning: '#d97706',
  info: '#3b82f6',
  
  // UI state colors
  green600: '#16a34a',
  red600: '#dc2626',
  blue600: '#2563eb',
};

// Shared shadows
export const Shadows = {
  xs: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 8,
    elevation: 4,
  },
  xl: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  },
};

// Shared border radius values
export const BorderRadius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 20,
  full: 999,
};

// Common spacing values
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
};

// Typography
export const Typography = {
  title: {
    fontSize: 24,
    fontWeight: '700' as const,
    color: AppColors.slate800,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: AppColors.slate800,
  },
  body: {
    fontSize: 14,
    fontWeight: '400' as const,
    color: AppColors.slate600,
  },
  caption: {
    fontSize: 12,
    fontWeight: '400' as const,
    color: AppColors.slate500,
  },
  small: {
    fontSize: 10,
    fontWeight: '500' as const,
    color: AppColors.slate500,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
};

// Common component styles
export const CommonStyles = StyleSheet.create({
  // Containers
  screenContainer: {
    flex: 1,
    backgroundColor: AppColors.surface,
  },
  contentContainer: {
    padding: Spacing.lg,
    paddingBottom: Spacing['2xl'],
  },
  
  // Cards
  card: {
    backgroundColor: AppColors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: AppColors.slate200,
    ...Shadows.sm,
  },
  
  cardHeader: {
    marginBottom: Spacing.sm,
  },
  
  cardTitle: {
    ...Typography.subtitle,
    marginBottom: Spacing.xs,
  },
  
  // Buttons
  buttonPrimary: {
    backgroundColor: AppColors.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  
  buttonPrimaryText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  
  buttonSecondary: {
    backgroundColor: AppColors.slate100,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  buttonSecondaryText: {
    color: AppColors.slate800,
    fontSize: 14,
    fontWeight: '600',
  },
  
  buttonOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: AppColors.slate300,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  buttonOutlineText: {
    color: AppColors.slate700,
    fontSize: 14,
    fontWeight: '600',
  },
  
  buttonSmall: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: BorderRadius.full,
  },
  
  buttonSmallText: {
    fontSize: 12,
    fontWeight: '600',
  },
  
  // Inputs
  input: {
    borderWidth: 1,
    borderColor: AppColors.slate300,
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    backgroundColor: AppColors.surfaceElevated,
    color: AppColors.textPrimary,
  },
  
  inputFocused: {
    borderColor: AppColors.primary,
    ...Shadows.sm,
  },
  
  // Labels
  label: {
    ...Typography.body,
    fontWeight: '500',
    marginBottom: Spacing.xs,
    color: AppColors.slate700,
  },
  
  // Headers
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  
  pageTitle: {
    ...Typography.title,
    fontSize: 28,
  },
  
  // Stats Cards
  statsCard: {
    backgroundColor: AppColors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: AppColors.slate200,
    ...Shadows.sm,
  },
  
  statsLabel: {
    ...Typography.small,
    color: AppColors.slate500,
    marginBottom: Spacing.xs,
  },
  
  statsValue: {
    fontSize: 28,
    fontWeight: '700',
    color: AppColors.slate800,
  },
  
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  
  modalContent: {
    backgroundColor: AppColors.surfaceElevated,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
    padding: Spacing.lg,
    maxHeight: '90%',
  },
  
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  
  modalTitle: {
    ...Typography.title,
    fontSize: 20,
  },
  
  // Lists
  listSeparator: {
    height: 1,
    backgroundColor: AppColors.borderLight,
    marginVertical: Spacing.sm,
  },
  
  emptyState: {
    paddingVertical: Spacing['3xl'],
    alignItems: 'center',
  },
  
  emptyStateText: {
    ...Typography.body,
    color: AppColors.textTertiary,
    textAlign: 'center',
  },
  
  // Divider
  divider: {
    height: 1,
    backgroundColor: AppColors.borderLight,
    marginVertical: Spacing.md,
  },
});
