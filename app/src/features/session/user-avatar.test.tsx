import { render, screen } from "@testing-library/react-native";

import { UserAvatar } from "@/features/session/user-avatar";

describe("UserAvatar", () => {
  test("shows the first letter of the name, in upper case", async () => {
    await render(<UserAvatar name=" ellen" size={32} />);

    expect(screen.getByText("E")).toBeOnTheScreen();
  });

  test.each([undefined, " "])(
    "shows no letter when the name is %j",
    async (name) => {
      await render(<UserAvatar name={name} size={32} />);

      expect(screen.queryByText(/[a-z]/i)).toBeNull();
    },
  );
});
