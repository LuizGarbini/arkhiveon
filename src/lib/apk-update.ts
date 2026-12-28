import {
	Capacitor,
	type PluginListenerHandle,
	registerPlugin,
} from "@capacitor/core";

/** Publicado pelo workflow build-apk.yml no release `apk-latest`. */
export const APK_LATEST_JSON_URL =
	"https://github.com/LuizGarbini/arkhiveon/releases/download/apk-latest/latest.json";

export {
	APK_CHECK_INTERVAL_MS,
	type ApkManifest,
	parseApkManifest,
	shouldOfferUpdate,
} from "./apk-release";

export const APK_SNOOZE_KEY = "arkhiveon.apkUpdate.snoozedVersion";

interface ApkUpdaterPlugin {
	getInstalledVersion(): Promise<{ versionCode: number; versionName: string }>;
	fetchManifest(o: { url: string }): Promise<{ body: string }>;
	canInstall(): Promise<{ allowed: boolean }>;
	openInstallSettings(): Promise<void>;
	downloadAndInstall(o: { url: string; sha256?: string }): Promise<void>;
	addListener(
		e: "progress",
		cb: (p: { percent: number }) => void,
	): Promise<PluginListenerHandle>;
}

export const ApkUpdater = registerPlugin<ApkUpdaterPlugin>("ApkUpdater");

export function isAndroidApp(): boolean {
	try {
		return Capacitor.getPlatform() === "android";
	} catch {
		return false;
	}
}
