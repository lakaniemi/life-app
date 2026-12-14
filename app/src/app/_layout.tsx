import "@/i18n/i18n";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { UpdateGate } from "@/features/app-update/update-gate";
import { SessionProvider } from "@/features/session/session-provider";
import { AppProviders } from "@/ui/app-providers";

// Kept up until the session token is read and the persisted query cache is
// restored (SessionProvider hides it), so the first screen renders with its
// cached data.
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
