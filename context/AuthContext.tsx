"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";

import {
  User,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";

import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase";
import { ADMIN_EMAILS } from "@/config/admin";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  logout: async () => {},
});

// Auto-logout after this long since sign-in, regardless of activity.
// Firebase Auth itself persists a session indefinitely (browser
// localStorage) with no built-in expiry, so this is enforced here
// instead — a plain timestamp in localStorage, checked on load and
// re-checked every minute while someone stays on a page. Only
// applies to ordinary customer accounts — the admin account
// (ADMIN_EMAILS, currently just admin@aarvyanaturals.in) is
// deliberately exempt, since forcing the admin out mid-task while
// managing orders would be more disruptive than useful.
const SESSION_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours
const LOGIN_TIMESTAMP_KEY = "aarvya_login_at";

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const forceLogoutExpiredSession = async () => {
    localStorage.removeItem(LOGIN_TIMESTAMP_KEY);
    await signOut(auth);
    router.push("/login?sessionExpired=1");
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);

      if (!firebaseUser) {
        localStorage.removeItem(LOGIN_TIMESTAMP_KEY);
        if (intervalRef.current) clearInterval(intervalRef.current);
        return;
      }

      // Admin account is exempt — never start or check the timer,
      // and clear any leftover timestamp from a previous non-admin
      // session in this same browser so it can't accidentally apply.
      const isAdmin = !!firebaseUser.email && ADMIN_EMAILS.includes(firebaseUser.email);
      if (isAdmin) {
        localStorage.removeItem(LOGIN_TIMESTAMP_KEY);
        if (intervalRef.current) clearInterval(intervalRef.current);
        return;
      }

      // First time we see this session (a fresh sign-in, or the
      // first page load after this code shipped for someone already
      // signed in) — start the 2-hour clock now. Stored in
      // localStorage, not component state, so it survives page
      // reloads and new tabs without resetting.
      const storedAt = localStorage.getItem(LOGIN_TIMESTAMP_KEY);
      const loginAt = storedAt ? Number(storedAt) : Date.now();
      if (!storedAt) {
        localStorage.setItem(LOGIN_TIMESTAMP_KEY, String(loginAt));
      }

      const checkExpiry = () => {
        if (Date.now() - loginAt >= SESSION_DURATION_MS) {
          forceLogoutExpiredSession();
        }
      };

      checkExpiry(); // covers the case where 2 hours already passed since last visit
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(checkExpiry, 60 * 1000);
    });

    return () => {
      unsubscribe();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logout = async () => {
    localStorage.removeItem(LOGIN_TIMESTAMP_KEY);
    await signOut(auth);
    router.push("/");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

