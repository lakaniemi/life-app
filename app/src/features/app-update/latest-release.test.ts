import {
  fetchLatestRelease,
  isNewer,
} from "@/features/app-update/latest-release";
import {
  mockNoRelease,
  mockReleaseCheck,
  mockReleaseCheckFailure,
} from "@/testing/mock-release";

const url = "https://releases.test/latest.json";

describe("fetchLatestRelease", () => {
  test("parses the file", async () => {
    const fetchMock = mockReleaseCheck('{"version":"0.0.2","versionCode":2}');

    expect(await fetchLatestRelease(url)).toEqual({
      version: "0.0.2",
      versionCode: 2,
    });
    expect(fetchMock).toHaveBeenCalledWith(url, expect.anything());
  });

  test("is null without a release (404)", async () => {
    mockNoRelease();

    expect(await fetchLatestRelease(url)).toBeNull();
  });

  test("is null for a server error", async () => {
    mockReleaseCheck("", 500);

    expect(await fetchLatestRelease(url)).toBeNull();
  });

  test("is null for a body that isn't JSON", async () => {
    mockReleaseCheck("<html>Sign in to the Wi-Fi</html>");

    expect(await fetchLatestRelease(url)).toBeNull();
  });

  test("is null for a body of the wrong shape", async () => {
    mockReleaseCheck('{"version":"0.0.2","versionCode":"2"}');

    expect(await fetchLatestRelease(url)).toBeNull();
  });

  test("is null without a connection", async () => {
    mockReleaseCheckFailure();

    expect(await fetchLatestRelease(url)).toBeNull();
  });
});

describe("isNewer", () => {
  const release = { version: "0.0.5", versionCode: 5 };

  test("is true for a higher versionCode", () => {
    expect(isNewer(release, 4)).toBe(true);
  });

  test("is false for the same versionCode", () => {
    expect(isNewer(release, 5)).toBe(false);
  });

  test("is false for a lower versionCode", () => {
    expect(isNewer(release, 6)).toBe(false);
  });

  test("is false when the running versionCode is unknown", () => {
    expect(isNewer(release, undefined)).toBe(false);
  });
});
