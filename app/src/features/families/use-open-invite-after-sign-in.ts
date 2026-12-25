import { usePathname, useRouter, type Href } from "expo-router";
import { useEffect, useEffectEvent, useRef } from "react";
import { Linking } from "react-native";

import { useHasFamily } from "@/features/families/active-family";
import { useSession } from "@/features/session/session-provider";

// The sign-in guard drops an invite link opened while signed out. This opens
// the latest one again once the user has signed in.
export const useOpenInviteAfterSignIn = () => {
  const isSignedIn = useSession().status === "signedIn";
  const landingPath = useHasFamily() ? "/" : "/family-setup";
  const hasLanded = usePathname() === landingPath;
  const router = useRouter();
  const pendingInvite = useRef<Href | null>(null);

  const rememberInvite = useEffectEvent((url: string | null | undefined) => {
    if (!isSignedIn && url) {
      pendingInvite.current = inviteHref(url) ?? pendingInvite.current;
    }
  });

  useEffect(() => {
    // Not expo-linking's getLinkingURL: on Android it returns the latest link
    // for as long as the process lives, so reopening the app could bring back
    // an invite already dealt with.
    void Linking.getInitialURL().then((url) => rememberInvite(url));
    const subscription = Linking.addEventListener("url", ({ url }) =>
      rememberInvite(url),
    );
    return () => subscription.remove();
  }, []);

  // Not before the guards have finished redirecting: a redirect replaces the
  // screen on top, which would be the invite.
  useEffect(() => {
    if (isSignedIn && hasLanded && pendingInvite.current !== null) {
      router.push(pendingInvite.current);
      pendingInvite.current = null;
    }
  }, [isSignedIn, hasLanded, router]);
};

const inviteHref = (url: string): Href | null => {
  const query = /^[^:]+:\/\/join\?(.+)$/.exec(url)?.[1];
  return query === undefined ? null : `/join?${query}`;
};
