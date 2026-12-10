import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { ApiError, rememberedCashbook, setActiveCashbook } from "../services/apiClient";
import {
  changePassword as changePasswordRequest,
  fetchCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  updateCategoryNameVisibility,
  type ChangePasswordInput,
  type LoginInput,
} from "../services/authApi";
import type { CategoryNameVisibility } from "../types/category";
import type { User } from "../types/user";

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  refreshUser: () => Promise<User | null>;
  login: (input: LoginInput) => Promise<User>;
  logout: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
  selectCashbook: (cashbookId: number) => Promise<User | null>;
  setCategoryNameLanguage: (language: keyof CategoryNameVisibility, visible: boolean) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

async function restoreCashbook(account: User): Promise<User> {
  const id = rememberedCashbook(account.id);
  const preferred = id && id !== account.cashbook_id ? await fetchCurrentUser(id) : null;
  const current = preferred?.id === account.id && preferred.cashbook_id === id ? preferred : account;
  setActiveCashbook(current.id, current.cashbook_id ?? null);
  return current;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUser = await restoreCashbook(await fetchCurrentUser());
      setUser(currentUser);
      setError(null);
      return currentUser;
    } catch (err) {
      setUser(null);
      if (!isAuthError(err)) {
        setError(err instanceof Error ? err.message : "Sitzung konnte nicht geprüft werden.");
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Recheck the cookie before redirecting. A late response may belong to a previous login.
    const recheck = () => { void refreshUser(); };
    window.addEventListener("nuam-session-expired", recheck);
    recheck();
    return () => window.removeEventListener("nuam-session-expired", recheck);
  }, [refreshUser]);

  const login = useCallback(async (input: LoginInput) => {
    const loggedInUser = await restoreCashbook(await loginRequest(input));
    setUser(loggedInUser);
    setError(null);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
    }
  }, []);

  const changePassword = useCallback(
    async (input: ChangePasswordInput) => {
      await changePasswordRequest(input);
      await refreshUser();
    },
    [refreshUser],
  );

  const selectCashbook = useCallback(async (cashbookId: number) => {
    const selected = await fetchCurrentUser(cashbookId);
    if (selected.id !== user?.id || selected.cashbook_id !== cashbookId) {
      throw new Error("Diese Kasse ist nicht mehr verfügbar. Bitte lade die Seite neu.");
    }
    setActiveCashbook(selected.id, cashbookId);
    setUser(selected);
    return selected;
  }, [user]);

  const accountId = user?.id;
  const setCategoryNameLanguage = useCallback(async (language: keyof CategoryNameVisibility, visible: boolean) => {
    if (!accountId) {
      throw new Error("Bitte melde dich erneut an.");
    }

    const visibility = await updateCategoryNameVisibility(accountId, language, visible);
    setUser((current) => current?.id === accountId ? { ...current, category_name_visibility: visibility } : current);
  }, [accountId]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      error,
      refreshUser,
      login,
      logout,
      changePassword,
      selectCashbook,
      setCategoryNameLanguage,
    }),
    [changePassword, error, isLoading, login, logout, refreshUser, selectCashbook, setCategoryNameLanguage, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
