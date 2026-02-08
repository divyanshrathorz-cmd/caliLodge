import * as SecureStore from 'expo-secure-store';

import { api, setAuthToken } from './api';

const TOKEN_KEY = 'auth_token';

export type AuthUser = {
  _id: string;
  name: string;
  email: string;
  profilePhoto?: string | null;
};

export type AuthState = {
  user: AuthUser | null;
  token: string | null;
};

export async function loadStoredAuth(): Promise<AuthState> {
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!token) {
      setAuthToken(null);
      return { user: null, token: null };
    }

    setAuthToken(token);
    const me = await api.get<AuthUser>('/auth/me');
    return { user: me.data, token };
  } catch (e) {
    setAuthToken(null);
    return { user: null, token: null };
  }
}

export async function login(email: string, password: string): Promise<AuthState> {
  const res = await api.post<{
    _id: string;
    name: string;
    email: string;
    profilePhoto?: string;
    token: string;
  }>('/auth/login', { email, password });

  const { token, ...user } = res.data;
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  setAuthToken(token);

  return {
    user,
    token,
  };
}

export async function logout(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  setAuthToken(null);
}

