import type { ExpoConfig } from "expo/config";

import withReleaseSigning from "./plugins/with-release-signing.ts";
import appVersion from "./version.json";

// Evaluated in Node whenever Expo reads the config, never on the device.
const variants = {
  development: {
    name: "Life App Dev",
    androidPackage: "com.lakaniemi.lifeapp.dev",
    scheme: "lifeapp-dev",
    // The Android emulator reaches the Mac's localhost at 10.0.2.2.
    apiUrl: "http://10.0.2.2:8080",
  },
  production: {
    name: "Life App",
    androidPackage: "com.lakaniemi.lifeapp",
    scheme: "lifeapp",
    apiUrl: "https://life-app-api.lakaniemi.com",
  },
} as const;

const latestReleaseDownloads =
  "https://github.com/lakaniemi/life-app/releases/latest/download";

// Public, like a URL. Each variant's Android client exists only in Google
// Cloud and is never named in code (docs/AUTH.md).
const googleWebClientId =
  "869111607553-6j8r61ndql21a9set5aa5mklfss0qhmq.apps.googleusercontent.com";

// Requested by Expo's template and expo-file-system, and used by nothing in
// the released app: updates download into the app's own storage. Development
// builds keep them, because React Native's debug overlays draw over the app.
const unusedPermissions = [
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
];

type Variant = keyof typeof variants;

const selectedVariant = (): Variant => {
  const value = process.env.APP_VARIANT ?? "development";
  if (!(value in variants)) {
    throw new Error(
      `Unknown APP_VARIANT "${value}"; expected one of: ${Object.keys(variants).join(", ")}`,
    );
  }
  return value as Variant;
};

const variantName = selectedVariant();
const variant = variants[variantName];

const config: ExpoConfig = {
  name: variant.name,
  slug: "life-app",
  version: appVersion.version,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: variant.scheme,
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: variant.androidPackage,
  },
  android: {
    package: variant.androidPackage,
    versionCode: appVersion.versionCode,
    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    permissions: ["android.permission.REQUEST_INSTALL_PACKAGES"],
    blockedPermissions:
      variantName === "production" ? unusedPermissions : undefined,
  },
  plugins: [
    "expo-router",
    "expo-localization",
    // Keeps secure-store values out of Android's backups: their Keystore key
    // never leaves this phone, so a restored copy couldn't be decrypted.
    "expo-secure-store",
    // Does nothing without options, but `expo install` fails until it's
    // listed.
    "expo-status-bar",
    // Otherwise it adds the microphone permission, for recording video.
    ["expo-camera", { recordAudioAndroid: false }],
    [
      "expo-splash-screen",
      {
        backgroundColor: "#208AEF",
        image: "./assets/images/splash-icon.png",
        imageWidth: 76,
      },
    ],
  ],
  extra: {
    // Production ignores API_URL, so a stray one can't ship a build pointing at
    // a dev address. || rather than ??, so that an empty API_URL falls back too.
    apiUrl:
      (variantName === "development" && process.env.API_URL) || variant.apiUrl,
    // undefined, not null: Expo's config resolver turns a null into {}.
    latestReleaseUrl:
      variantName === "production"
        ? `${latestReleaseDownloads}/latest.json`
        : process.env.LATEST_RELEASE_URL || undefined,
    latestApkUrl: `${latestReleaseDownloads}/life-app.apk`,
    googleWebClientId,
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default withReleaseSigning(config);
