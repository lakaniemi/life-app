import { parseItemText } from "@/features/shopping/parse-item-text";

describe("parseItemText", () => {
  test.each([
    { text: "2 milk", name: "milk", quantity: 2 },
    { text: "99 eggs", name: "eggs", quantity: 99 },
    { text: "  2   oat milk ", name: "oat milk", quantity: 2 },
  ])(
    "reads the number in front of $text as the quantity",
    ({ text, ...item }) => {
      expect(parseItemText(text)).toEqual(item);
    },
  );

  test.each([
    "milk",
    "500 g minced meat",
    "100 eggs",
    "0 milk",
    "2% milk",
    "7",
  ])("reads all of %s as the name", (text) => {
    expect(parseItemText(text)).toEqual({ name: text });
  });

  test("is an empty name when there's only space", () => {
    expect(parseItemText("  ")).toEqual({ name: "" });
  });
});
