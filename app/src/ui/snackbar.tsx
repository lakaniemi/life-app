import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Snackbar } from "react-native-paper";

import { useKeyboardHeight } from "@/ui/use-keyboard-height";

type SnackbarOptions = {
  action?: { label: string; onPress: () => void };
  // In milliseconds. Defaults to Paper's medium duration (7 s).
  duration?: number;
};

type Message = SnackbarOptions & { id: number; text: string };

type SnackbarContextValue = {
  show: (text: string, options?: SnackbarOptions) => void;
  // Drops every message, shown and queued.
  clear: () => void;
};

const SnackbarContext = createContext<SnackbarContextValue | undefined>(
  undefined,
);

// Paper's Snackbar is only a component, so the queue lives here.
export const SnackbarProvider = ({ children }: { children: ReactNode }) => {
  const [queue, setQueue] = useState<Message[]>([]);
  const nextId = useRef(0);
  // Here, because the height comes only when the keyboard opens, and a Snackbar
  // often appears after that.
  const keyboardHeight = useKeyboardHeight();

  const show = (text: string, options?: SnackbarOptions) => {
    const id = nextId.current++;
    setQueue((messages) => [...messages, { ...options, id, text }]);
  };

  const dismiss = (id: number) => {
    setQueue((messages) => messages.filter((message) => message.id !== id));
  };

  const clear = () => {
    setQueue([]);
  };

  const current = queue[0];

  return (
    <SnackbarContext.Provider value={{ show, clear }}>
      {children}
      {current && (
        // A new key per message remounts the Snackbar, so each one gets
        // Paper's entry animation and its own dismiss timer.
        <Snackbar
          key={current.id}
          visible
          onDismiss={() => {
            dismiss(current.id);
          }}
          action={current.action}
          duration={current.duration}
          wrapperStyle={{ bottom: keyboardHeight }}
        >
          {current.text}
        </Snackbar>
      )}
    </SnackbarContext.Provider>
  );
};

export const useSnackbar = (): SnackbarContextValue => {
  const context = useContext(SnackbarContext);
  if (context === undefined) {
    throw new Error("useSnackbar must be used inside a SnackbarProvider");
  }
  return context;
};
