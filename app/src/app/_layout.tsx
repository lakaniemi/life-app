import "@/i18n/i18n";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { UpdateGate } from "@/features/app-update/update-gate";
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
          <RootStack />
        </UpdateGate>
      </SessionProvider>
    </AppProviders>
  );
};

// A guard that turns false drops its screens from history and redirects.
const RootStack = () => {
  const { status } = useSession();
  const isSignedIn = status === "signedIn";

  return (
    <Stack>
      <Stack.Protected guard={isSignedIn} redirectTo="/sign-in">
        <Stack.Screen name="index" />
        <Stack.Screen name="update" />
        <Stack.Screen
          name="account"
          options={{
            presentation: "transparentModal",
            animation: "slide_from_right",
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="/">
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
};

export default RootLayout;
