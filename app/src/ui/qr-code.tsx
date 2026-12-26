import Svg, { Path, Rect } from "react-native-svg";
import { encode } from "uqr";

// The empty edge that the QR code standard requires, in cells.
const quietZone = 4;

// One rectangle for each horizontal run of dark cells.
const darkCellsPath = (rows: boolean[][]) =>
  rows
    .flatMap((row, y) =>
      row.map((isDark, x) => {
        if (!isDark || row[x - 1]) {
          return "";
        }
        const end = row.indexOf(false, x);
        const length = (end === -1 ? row.length : end) - x;
        return `M${x} ${y}h${length}v1h-${length}z`;
      }),
    )
    .join("");

type QrCodeProps = {
  value: string;
  size: number;
  accessibilityLabel: string;
};

export const QrCode = ({ value, size, accessibilityLabel }: QrCodeProps) => {
  const code = encode(value, { ecc: "M", border: quietZone });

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
