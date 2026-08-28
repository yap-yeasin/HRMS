// NOTE: this is a standalone Vite app (not a Claude.ai artifact), so
// localStorage is fine here — the "no browser storage" restriction only
// applies to artifacts rendered inside claude.ai.

interface Tokens {
  accessToken: string | null;
  refreshToken: string | null;
}

const ACCESS_KEY = 'hrms_access_token';
const REFRESH_KEY = 'hrms_refresh_token';

export function getTokens(): Tokens {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function setTokens(tokens: Tokens): void {
  if (tokens.accessToken) localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  if (tokens.refreshToken) localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}
