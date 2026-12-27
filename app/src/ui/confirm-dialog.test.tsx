import { screen } from "@testing-library/react-native";

import { press, renderScreen } from "@/testing/render-screen";
import { ConfirmDialog } from "@/ui/confirm-dialog";

const renderDialog = async (
  props: Partial<Parameters<typeof ConfirmDialog>[0]> = {},
) => {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  await renderScreen(
    <ConfirmDialog
      title="Remove Dallas?"
      message="They lose access to the family."
      confirmLabel="Remove"
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />,
  );
  return { onConfirm, onClose };
};

describe("ConfirmDialog", () => {
  test("shows the title and the message", async () => {
    await renderDialog();

    expect(screen.getByText("Remove Dallas?")).toBeOnTheScreen();
    expect(
      screen.getByText("They lose access to the family."),
    ).toBeOnTheScreen();
  });

  test("confirms", async () => {
    const { onConfirm, onClose } = await renderDialog();

    await press("Remove");

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  test("closes on Cancel", async () => {
    const { onConfirm, onClose } = await renderDialog();

    await press("Cancel");

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  test("can't be confirmed or cancelled while pending", async () => {
    const { onConfirm, onClose } = await renderDialog({ isPending: true });

    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await press("Remove");
    await press("Cancel");

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  test("shows an error", async () => {
    await renderDialog({ error: "Couldn't connect." });

    expect(screen.getByText("Couldn't connect.")).toBeOnTheScreen();
  });
});
