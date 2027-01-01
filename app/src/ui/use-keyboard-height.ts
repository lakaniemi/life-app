import { useEffect, useState } from "react";
import { Keyboard } from "react-native";

// How much of a Screen's content the keyboard covers. KeyboardAvoidingView
// would leave out the native header's height, because it measures its position
// within its parent.
export const useKeyboardHeight = (): number => {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener("keyboardDidShow", ({ endCoordinates }) => {
        setHeight(endCoordinates.height);
      }),
      Keyboard.addListener("keyboardDidHide", () => {
        setHeight(0);
      }),
    ];
    return () => {
      subscriptions.forEach((subscription) => {
        subscription.remove();
      });
    };
  }, []);

  return height;
};
