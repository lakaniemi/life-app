import { useIsRestoring } from "@tanstack/react-query";
import * as SplashScreen from "expo-splash-screen";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  type ReactNode,
} from "react";

import { useClearQueryCache } from "@/api/query-provider";
import {
  clearSessionToken,
  loadSessionToken,
  onSessionRejected,
  setSessionToken,
  useSessionState,
} from "@/api/session-token";
import { logout } from "@/features/session/api";
import GoogleSignIn from "@/modules/google-sign-in";
import { useSnackbar } from "@/ui/snackbar";

type SessionContextValue = {
  status: "signedIn" | "signedOut";
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | undefined>(
  undefined,
);

// Renders nothing, under the splash screen, until the stored token is read and
// the cache restored: the route guards decide by both.
export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const { status } = useSessionState();
  const isRestoring = useIsRestoring();
  const clearQueryCache = useClearQueryCache();
  const snackbar = useSnackbar();

  useEffect(() => {
    void loadSessionToken();
  }, []);

  const isLoaded = status !== "loading" && !isRestoring;
  useEffect(() => {
    if (isLoaded) {
      SplashScreen.hide();
    }
  }, [isLoaded]);

  // The token is cleared first, and at once, so that the 401s of parallel
  // requests no longer count.
  const cleanup = async () => {
    const tokenCleared = clearSessionToken();
    // A leftover Retry would repeat this user's change as the next user.
    snackbar.clear();
    await clearQueryCache();
    await tokenCleared;
  };

  const onRejected = useEffectEvent(() => void cleanup());
  useEffect(
    () =>
      onSessionRejected(() => {
        onRejected();
      }),
    [],
  );

  if (status === "loading" || isRestoring) {
    return null;
  }

  // An interrupted sign-out or an unreadable token can leave an earlier
  // session's data in the cache.
  const signIn = async (newToken: string) => {
    await clearQueryCache();
    await setSessionToken(newToken);
  };

  const signOut = async () => {
    // Not awaited: the request has already read the token, and sign-out
    // shouldn't wait for a slow connection to time out.
    logout().catch(() => undefined);
    // Otherwise the sign-in sheet would pick the same account again at once.
    await GoogleSignIn.signOut().catch(() => undefined);
    await cleanup();
  };

  return (
    <SessionContext.Provider value={{ status, signIn, signOut }}>
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = (): SessionContextValue => {
  const context = useContext(SessionContext);
  if (context === undefined) {
    throw new Error("useSession must be used inside a SessionProvider");
  }
  return context;
};
