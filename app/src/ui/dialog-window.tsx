import type { ReactNode } from "react";
import { Modal } from "react-native";

type DialogWindowProps = { onClose: () => void; children: ReactNode };

// Goes around a Paper Dialog instead of Paper's Portal. In a window of its own,
// the dialog gets the screen reader's focus. In a Portal, the focus stays on
// what's behind it, where a double tap would still press it.
export const DialogWindow = ({ onClose, children }: DialogWindowProps) => (
  <Modal
    visible
    transparent
    statusBarTranslucent
    navigationBarTranslucent
    onRequestClose={onClose}
  >
    {children}
  </Modal>
);
