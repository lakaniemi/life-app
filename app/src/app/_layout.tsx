import "@/i18n/i18n";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { UpdateGate } from "@/features/app-update/update-gate";
import { SessionProvider } from "@/features/session/session-provider";
import { AppProviders } from "@/ui/app-providers";

// SessionProvider hides it once the token is read and the cache restored.
void SplashScreen.preventAutoHideAsync();

const RootLayout = () => {
  return (
    <AppProviders>
      <SessionProvider>
        <UpdateGate>
          <Stack />
        </UpdateGate>
      </SessionProvider>
    </AppProviders>
  );
};

export default RootLayout;
