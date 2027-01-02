import "@/i18n/i18n";

import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";

import { UpdateGate } from "@/features/app-update/update-gate";
import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import { useOpenInviteAfterSignIn } from "@/features/families/use-open-invite-after-sign-in";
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
  useOpenInviteAfterSignIn();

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
          <Stack.Screen
            name="about"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="invite"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="shopping-lists/index"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="shopping-lists/[listId]"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="shopping-lists/[listId]/edit"
            options={{ presentation: "card", animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="shopping-lists/[listId]/finish"
            options={{
              presentation: "formSheet",
              headerShown: false,
              sheetAllowedDetents: "fitToContents",
              sheetGrabberVisible: true,
              sheetCornerRadius: 28,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!hasFamily} redirectTo="/">
          <Stack.Screen name="family-setup" options={{ headerShown: false }} />
          <Stack.Screen
            name="create-family"
            options={{
              title: "",
              headerTransparent: true,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="scan-invite"
            options={{
              title: "",
              headerTransparent: true,
              animation: "slide_from_right",
            }}
          />
          <Stack.Screen
            name="join-with-invite"
            options={{
              title: "",
              headerTransparent: true,
              animation: "slide_from_right",
            }}
          />
        </Stack.Protected>
        <Stack.Screen
          name="join"
          options={{ presentation: "card", animation: "slide_from_bottom" }}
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
