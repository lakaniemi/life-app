import { File, Paths } from "expo-file-system";
import { startActivityAsync } from "expo-intent-launcher";
import { useCallback, useEffect, useRef, useState } from "react";

import { latestApkUrl } from "@/lib/config";

const apkMimeType = "application/vnd.android.package-archive";

// Intent.FLAG_GRANT_READ_URI_PERMISSION: the file belongs to this app.
const grantReadUriPermission = 1;

type DownloadAndInstallOptions = {
  // undefined when the server didn't send the file's size.
  onProgress: (progress: number | undefined) => void;
  signal: AbortSignal;
};

// Resolves when the user comes back from the installer, installed or not.
export const downloadAndInstall = async ({
  onProgress,
  signal,
}: DownloadAndInstallOptions): Promise<void> => {
  const file = new File(Paths.cache, "life-app.apk");
  // A download onto an existing file fails.
  if (file.exists) {
    file.delete();
  }

  const task = File.createDownloadTask(latestApkUrl, file, {
    // totalBytes is -1 when the response has no Content-Length.
    onProgress: ({ bytesWritten, totalBytes }) => {
      onProgress(totalBytes > 0 ? bytesWritten / totalBytes : undefined);
    },
    signal,
  });
  // null means the task was paused, which nothing here does.
  if (!(await task.downloadAsync())) {
    throw new Error("The download didn't finish");
  }

  await startActivityAsync("android.intent.action.VIEW", {
    data: file.contentUri,
    type: apkMimeType,
    flags: grantReadUriPermission,
  });
};

export type ApkInstallState =
  | { status: "idle" }
  | { status: "downloading"; progress: number | undefined }
  | { status: "failed" };

export const useApkInstall = () => {
  const [state, setState] = useState<ApkInstallState>({ status: "idle" });
  const running = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    return () => {
      running.current?.abort();
      running.current = undefined;
    };
  }, []);

  const install = useCallback(async () => {
    if (running.current) {
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setState({ status: "downloading", progress: undefined });
    try {
      await downloadAndInstall({
        onProgress: (progress) => {
          setState({ status: "downloading", progress });
        },
        signal: controller.signal,
      });
      setState({ status: "idle" });
    } catch {
      if (!controller.signal.aborted) {
        setState({ status: "failed" });
      }
    } finally {
      // Not if a remount already started a newer download.
      if (running.current === controller) {
        running.current = undefined;
      }
    }
  }, []);

  return { state, install };
};
