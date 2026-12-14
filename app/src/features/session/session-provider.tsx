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
  useSessionToken,
} from "@/api/session-token";
import { logout } from "@/features/session/api";
import GoogleSignIn from "@/modules/google-sign-in";

type SessionContextValue = {
  status: "signedIn" | "signedOut";
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

// Whether the user is signed in, and the two ways that changes. Children
// render only once the stored token has been read, so they never see an
// unknown state; until then the splash screen covers the app.
export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const token = useSessionToken();
  const isRestoring = useIsRestoring();
  const clearQueryCache = useClearQueryCache();

  useEffect(() => {
    void loadSessionToken();
  }, []);

  // One place waits for everything the first screen needs: the token and the
  // restored query cache.
  const isLoaded = token !== undefined && !isRestoring;
  useEffect(() => {
    if (isLoaded) {
      SplashScreen.hide();
    }
  }, [isLoaded]);

  // The same cleanup for signing out and for the API rejecting the session.
  // Clearing the token first, which takes effect at once, makes the 401s of
  // any parallel requests no longer count.
  const cleanup = async () => {
    const tokenCleared = clearSessionToken();
    await clearQueryCache();
    await tokenCleared;
  };

  // An effect event always sees the latest cleanup, so the subscription
  // doesn't have to be renewed on every render.
  const onRejected = useEffectEvent(() => void cleanup());
  useEffect(() => onSessionRejected(() => onRejected()), []);

  if (token === undefined) {
    return null;
  }

  // Empties the cache first, because a sign-out the app was killed in the
  // middle of, or a stored token that couldn't be read, can leave an earlier
  // session's data behind.
  const signIn = async (newToken: string) => {
    await clearQueryCache();
    await setSessionToken(newToken);
  };

  const signOut = async () => {
    // Best-effort, and not awaited: the request has already read the token,
    // and signing out shouldn't wait for a slow connection to time out. The
    // session then just expires in the API.
    logout().catch(() => undefined);
    // Without this, the sign-in sheet would pick the same account again at
    // once. A failure only costs that.
    await GoogleSignIn.signOut().catch(() => undefined);
    await cleanup();
  };

  return (
    <SessionContext.Provider
      value={{ status: token ? "signedIn" : "signedOut", signIn, signOut }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = (): SessionContextValue => {
  const context = useContext(SessionContext);
  if (context === null) {
    throw new Error("useSession must be used inside a SessionProvider");
  }
  return context;
};
