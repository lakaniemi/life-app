// The release check fetches latest.json with a plain `fetch`, not through the
// API client. Each of these makes `fetch` answer it, and returns the mock.
export const mockReleaseCheck = (body: string, status = 200) =>
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(() => Promise.resolve(new Response(body, { status })));

export const mockRelease = (versionCode: number) =>
  mockReleaseCheck(
    JSON.stringify({ version: `0.0.${versionCode}`, versionCode }),
  );

export const mockNoRelease = () => mockReleaseCheck("Not Found", 404);

export const mockReleaseCheckFailure = () =>
  jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new TypeError("Network request failed"));

// The running build, 0.0.5 with versionCode 5, for a test file that reads it:
//   import type * as MockRelease from "@/testing/mock-release";
//   jest.mock("expo-application", () =>
//     jest
//       .requireActual<typeof MockRelease>("@/testing/mock-release")
//       .mockExpoApplication(),
//   );
export const mockExpoApplication = () => ({
  nativeApplicationVersion: "0.0.5",
  nativeBuildVersion: "5",
});
