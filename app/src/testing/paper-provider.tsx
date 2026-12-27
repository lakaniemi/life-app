import type { ReactNode } from "react";
import { PaperProvider, ThemeProvider } from "react-native-paper";

import { lightTheme } from "@/ui/theme";

// With no duration, Paper's own animations end as they start. Otherwise they
// run frame by frame on real timers, also after a test has moved on.
// PaperProvider sets the scale itself, from the device's reduce-motion setting,
// so the theme goes in below it.
const theme = { ...lightTheme, animation: { scale: 0 } };

export const TestPaperProvider = ({ children }: { children: ReactNode }) => (
  <PaperProvider>
    <ThemeProvider theme={theme}>{children}</ThemeProvider>
  </PaperProvider>
);
