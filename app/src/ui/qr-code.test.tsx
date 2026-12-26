import { render, screen } from "@testing-library/react-native";
import { encode } from "uqr";

import { QrCode } from "@/ui/qr-code";

jest.mock("uqr", () => ({ encode: jest.fn() }));

describe("QrCode", () => {
  test("draws each run of dark cells, also at the edges", async () => {
    jest.mocked(encode).mockReturnValue({
      size: 3,
      data: [
        [true, true, false],
        [false, false, false],
        [true, false, true],
      ],
    } as never);

    await render(<QrCode value="hello" size={90} accessibilityLabel="Code" />);

    const code = screen.getByLabelText("Code");
    expect(JSON.stringify(code)).toContain(
      "M0 0h2v1h-2zM0 2h1v1h-1zM2 2h1v1h-1z",
    );
  });

  test("leaves the empty edge that scanners need", async () => {
    await render(<QrCode value="hello" size={90} accessibilityLabel="Code" />);

    expect(encode).toHaveBeenCalledWith(
      "hello",
      expect.objectContaining({ border: 4 }),
    );
  });
});
