import "@/i18n/i18n";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { UpdateGate } from "@/features/app-update/update-gate";
import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import {
  SessionProvider,
  useSession,
} from "@/features/session/session-provider";
import { AppProviders } from "@/ui/app-providers";

// SessionProvider hides it once the token is read and the cache restored.
void SplashScreen.preventAutoHideAsync();

const RootLayout = () => {
  return (
    <AppProviders>
      <SessionProvider>
        <UpdateGate>
          <ActiveFamilyProvider>
            <RootStack />
          </ActiveFamilyProvider>
        </UpdateGate>
      </SessionProvider>
    </AppProviders>
  );
};

// A guard that turns false drops its screens from history and redirects.
const RootStack = () => {
  const { status } = useSession();
  const isSignedIn = status === "signedIn";
  const hasFamily = useHasFamily();

  return (
    <Stack>
      <Stack.Protected guard={isSignedIn} redirectTo="/sign-in">
        <Stack.Protected guard={hasFamily} redirectTo="/family-setup">
          <Stack.Screen name="index" />
          {/* Guarded because it opens on top of Home. Left open when Home is
              removed, it would have nothing to close to. */}
          <Stack.Screen
            name="account"
            options={{
              presentation: "transparentModal",
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="family"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!hasFamily} redirectTo="/">
          <Stack.Screen name="family-setup" options={{ headerShown: false }} />
        </Stack.Protected>
        {/* Not presentation "modal": when joining removes family setup from
            below, it would turn into a card, and remounting loses its state. */}
        <Stack.Screen
          name="join"
          options={{ animation: "slide_from_bottom" }}
        />
        <Stack.Screen name="update" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="/">
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
};

export default RootLayout;
