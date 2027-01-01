import { useEffect, useState } from "react";

const messageDuration = 3000;

export const useTemporaryMessage = () => {
  // An object, so that showing the same text again restarts the time.
  const [message, setMessage] = useState<{ text: string }>();

  useEffect(() => {
    if (message === undefined) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setMessage(undefined);
    }, messageDuration);
    return () => {
      clearTimeout(timer);
    };
  }, [message]);

  return {
    message: message?.text,
    showMessage: (text: string) => {
      setMessage({ text });
    },
  };
};
