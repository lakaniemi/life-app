import { usePathname, useRouter } from "expo-router";
import { useEffect, useEffectEvent, useRef } from "react";
import { Linking } from "react-native";

import { useHasFamily } from "@/features/families/active-family";
import { parseInviteToken } from "@/features/families/invite-link";
import { useSession } from "@/features/session/session-provider";

// The sign-in guard drops an invite link opened while signed out. This opens
// the latest one again once the user has signed in.
export const useOpenInviteAfterSignIn = () => {
  const isSignedIn = useSession().status === "signedIn";
  const landingPath = useHasFamily() ? "/" : "/family-setup";
  const hasLanded = usePathname() === landingPath;
  const router = useRouter();
  const pendingToken = useRef<string | undefined>(undefined);

  const rememberInvite = useEffectEvent((url: string | null | undefined) => {
    if (!isSignedIn && url) {
      pendingToken.current = parseInviteToken(url) ?? pendingToken.current;
    }
  });

  useEffect(() => {
    // Not expo-linking's getLinkingURL: on Android it returns the latest link
    // for as long as the process lives, so reopening the app could bring back
    // an invite already dealt with.
    void Linking.getInitialURL().then((url) => {
      rememberInvite(url);
    });
    const subscription = Linking.addEventListener("url", ({ url }) => {
      rememberInvite(url);
    });
    return () => {
      subscription.remove();
    };
  }, []);

  // Not before the guards have finished redirecting: a redirect replaces the
  // screen on top, which would be the invite.
  useEffect(() => {
    if (isSignedIn && hasLanded && pendingToken.current !== undefined) {
      router.push({
        pathname: "/join",
        params: { token: pendingToken.current },
      });
      pendingToken.current = undefined;
    }
  }, [isSignedIn, hasLanded, router]);
};
