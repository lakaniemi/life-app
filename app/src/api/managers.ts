import { focusManager, onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync } from "expo-network";
import { AppState } from "react-native";

// TanStack Query listens to the browser's focus and online events, which
// React Native doesn't have.
export const connectQueryManagers = () => {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) => {
      setFocused(state === "active");
    });
    return () => {
      subscription.remove();
    };
  });

  onlineManager.setEventListener((setOnline) => {
    // Not isInternetReachable: on Android it needs Google's connectivity
    // check, which emulators and some networks fail. The listener fires only
    // on changes, hence the initial read, which loses to an earlier change.
    let hasChanged = false;
    const subscription = addNetworkStateListener((state) => {
      hasChanged = true;
      setOnline(state.isConnected !== false);
    });
    getNetworkStateAsync()
      .then((state) => {
        if (!hasChanged) {
          setOnline(state.isConnected !== false);
        }
      })
      // Without a reading, stay with TanStack Query's default: online.
      .catch(() => {});
    return () => {
      subscription.remove();
    };
  });
};
