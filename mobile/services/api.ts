import axios from 'axios';

// Expo uses EXPO_PUBLIC_* vars for runtime env.
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000/api';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10_000,
});

let currentToken: string | null = null;

export function setAuthToken(token: string | null) {
  currentToken = token;
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete api.defaults.headers.common.Authorization;
  }
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && currentToken) {
      // Token no longer valid; drop it, but do not break local flows.
      setAuthToken(null);
    }
    return Promise.reject(error);
  },
);

