# Services Directory

This directory contains all service modules for the mobile app.

## Active Services (Local-Only)

- **transactions.ts** - Transaction CRUD operations using SQLite
- **reminders.ts** - Reminder CRUD and local notification scheduling
- **analytics.ts** - Analytics calculations from local SQLite data
- **pdf.ts** - PDF export functionality

## Deprecated Services (No Longer Used)

- **api.ts** - Backend API client (deprecated - app is now fully local)
- **auth.ts** - Authentication service (deprecated - no backend)
- **sync.ts** - Cloud sync service (deprecated - no backend)

The app is now **100% local-first** with:
- Local SQLite database for all data storage
- Local notifications via expo-notifications
- No backend dependencies
- Works completely offline
