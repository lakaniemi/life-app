import Svg, { Path, Rect } from "react-native-svg";
import { encode } from "uqr";

// The empty edge that the QR code standard requires, in cells.
const quietZone = 4;

// SVG path commands that draw a 1×1 square for each dark cell: move to its
// corner, then right, down, left and back to the start.
const darkCellsPath = (rows: boolean[][]) =>
  rows
    .flatMap((row, y) =>
      row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");

type QrCodeProps = {
  value: string;
  size: number;
  accessibilityLabel: string;
};

export const QrCode = ({ value, size, accessibilityLabel }: QrCodeProps) => {
  const code = encode(value, { ecc: "M", border: quietZone });

  // The viewBox makes one unit one cell, and SVG scales the drawing to the size.
  // Not the theme's colors: some scanners can't read a light code on a dark
  // background.
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${code.size} ${code.size}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Rect width={code.size} height={code.size} fill="white" />
      <Path d={darkCellsPath(code.data)} fill="black" />
    </Svg>
  );
};
