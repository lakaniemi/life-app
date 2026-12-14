import Constants from "expo-constants";
import { z } from "zod";

// Parsed when this module loads, so a misconfigured build fails at launch. A
// regex, not z.url(): React Native's URL class is a loose polyfill, so a URL
// check would mean less on the device than in tests.
const urlSchema = z.string().regex(/^https?:\/\/[^\s/]+(\/\S*)?$/);

export const apiUrl = urlSchema
  .transform((url) => url.replace(/\/+$/, ""))
  .parse(Constants.expoConfig?.extra?.apiUrl);

export const latestApkUrl = urlSchema.parse(
  Constants.expoConfig?.extra?.latestApkUrl,
);

// The Web OAuth client, not the Android one: it's the ID token's audience,
// which the API checks (docs/AUTH.md).
export const googleWebClientId = z
  .string()
  .regex(/^[\w-]+\.apps\.googleusercontent\.com$/)
  .parse(Constants.expoConfig?.extra?.googleWebClientId);

// Undefined in the development variant, which doesn't check for updates.
export const latestReleaseUrl = urlSchema
  .optional()
  .parse(Constants.expoConfig?.extra?.latestReleaseUrl);
