// The real module, not the mock from jest.setup.ts that the other tests use,
// read against a config shaped like Expo's.
const loadConfigWith = (extra: Record<string, unknown>) => {
  jest.resetModules();
  jest.doMock("expo-constants", () => ({
    __esModule: true,
    default: { expoConfig: { extra } },
  }));
  return jest.requireActual<typeof import("@/api/config")>("@/api/config");
};

const required = {
  apiUrl: "http://10.0.2.2:8080",
  latestApkUrl: "https://releases.test/life-app.apk",
  googleWebClientId: "123-abc.apps.googleusercontent.com",
};

describe("googleWebClientId", () => {
  test("is the configured client ID", () => {
    const config = loadConfigWith(required);

    expect(config.googleWebClientId).toBe(
      "123-abc.apps.googleusercontent.com",
    );
  });

  test("fails at load when it isn't a client ID", () => {
    expect(() =>
      loadConfigWith({ ...required, googleWebClientId: "123" }),
    ).toThrow();
  });
});

describe("latestApkUrl", () => {
  test("is the configured URL", () => {
    const config = loadConfigWith(required);

    expect(config.latestApkUrl).toBe("https://releases.test/life-app.apk");
  });

  test("fails at load when the config leaves it out", () => {
    const { latestApkUrl: _, ...withoutApkUrl } = required;
    expect(() => loadConfigWith(withoutApkUrl)).toThrow();
  });
});

describe("latestReleaseUrl", () => {
  test("is the configured URL", () => {
    const config = loadConfigWith({
      ...required,
      latestReleaseUrl: "http://10.0.2.2:8000/latest.json",
    });

    expect(config.latestReleaseUrl).toBe("http://10.0.2.2:8000/latest.json");
  });

  // The development variant's config leaves it out. Expo's config resolver
  // would turn a null into {}, which crashed the app at launch.
  test("is undefined when the config leaves it out", () => {
    const config = loadConfigWith(required);

    expect(config.latestReleaseUrl).toBeUndefined();
  });
});
