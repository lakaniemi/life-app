import { fireEvent, screen } from "@testing-library/react-native";
import { View } from "react-native";

// For a test file that shows the scan screen with the camera allowed:
//   import type * as Camera from "@/testing/camera";
//   jest.mock("expo-camera", () =>
//     jest.requireActual<typeof Camera>("@/testing/camera").mockExpoCamera(),
//   );
// The camera is a plain view that keeps its props.
export const mockExpoCamera = () => ({
  CameraView: (props: object) => <View {...props} />,
  PermissionStatus: { UNDETERMINED: "undetermined" },
  useCameraPermissions: () => [{ granted: true }, jest.fn(), jest.fn()],
});

// The camera reading a QR code. A test can't show it one, so this fires the
// camera's own event, which reaches the screen's `onBarcodeScanned`.
export const scanQrCode = (data: string) =>
  fireEvent(screen.getByLabelText("Camera"), "barcodeScanned", { data });
