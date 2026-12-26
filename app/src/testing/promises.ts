// A promise the test settles itself, for anything but API requests, which
// have controlled routes (mock-api.ts).
export const deferred = <T = void>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

// A promise that never settles, to hold something in its loading state.
export const never = () => new Promise<never>(() => {});
