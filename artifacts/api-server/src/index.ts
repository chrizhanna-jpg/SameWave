import "./loadEnv";
import app from "./app";
import { logger } from "./lib/logger";
import { startPhotoRetentionCleanup } from "./lib/photoRetentionCleanup";
import { getPhotoRetentionDays } from "./lib/photoRetention";
import { getAndroidLatestDebugInfo } from "./androidLatest";
import { ensureDeckPreviewSchema } from "./lib/ensureDeckPreviewSchema";
import { ensureMatchingSchema } from "./lib/ensureMatchingSchema";
import { ensureDailyTopicSchema } from "./lib/ensureDailyTopicSchema";
import { ensureDailyTopicAutomationCache } from "./lib/ensureDailyTopicAutomationCache";
import { ensureRippleRemovedNoticesSchema } from "./lib/rippleRemovedNotices";
import { ensureAndroidLatestSchema } from "./lib/ensureAndroidLatestSchema";
import { ensurePresetCatalogSchema } from "./lib/ensurePresetCatalogSchema";
import { refreshPresetCatalogActiveIds } from "./lib/presetCatalog";
import { refreshFeelingsCatalogActiveIds } from "./lib/feelingsCatalog";
import { isR2Enabled, r2ConfigWarning } from "./lib/r2PhotoStore";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/** Default IPv4-any so phones on `http://192.168.x.x:PORT` reach this host on Windows. */
const listenHost = process.env["LISTEN_HOST"]?.trim() || "0.0.0.0";

void (async () => {
  try {
    await ensureDeckPreviewSchema();
    await ensureMatchingSchema();
    await ensureDailyTopicSchema();
    await ensureDailyTopicAutomationCache();
    await ensureRippleRemovedNoticesSchema();
    await ensureAndroidLatestSchema();
    await ensurePresetCatalogSchema();
    await refreshPresetCatalogActiveIds();
    await refreshFeelingsCatalogActiveIds();
    const r2Warning = r2ConfigWarning();
    if (r2Warning) logger.warn(r2Warning);
  } catch (err) {
    logger.error({ err }, "startup aborted — deck preview schema");
    process.exit(1);
  }

  const server = app.listen(port, listenHost, () => {
    const androidLatest = getAndroidLatestDebugInfo();
    logger.info(
      {
        port,
        listenHost,
        photoRetentionDays: getPhotoRetentionDays(),
        androidLatestVersionCode: androidLatest.resolved.latestVersionCode,
        androidLatestVersionName: androidLatest.resolved.latestVersionName,
        androidLatestUsingDefaults: androidLatest.usingDefaults,
        photoStorage: isR2Enabled() ? "r2" : "postgres",
      },
      "Server listening",
    );
    if (androidLatest.usingDefaults) {
      logger.warn(
        {
          bundledConfigLoaded: androidLatest.bundledConfigLoaded,
          envVersionCode: androidLatest.envVersionCode,
          fileVersionCode: androidLatest.fileVersionCode,
        },
        "android latest config fell back to defaults — set ANDROID_LATEST_VERSION_CODE on Render",
      );
    }
    startPhotoRetentionCleanup();
  });

  server.on("error", (err) => {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  });
})();
