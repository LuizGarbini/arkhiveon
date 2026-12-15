import type { ExpoConfig } from "expo/config";

const projectId = process.env.EAS_PROJECT_ID;
const distributeApk = process.env.ARKHIVEON_ANDROID_APK === "1";
const versionCode = process.env.ARKHIVEON_ANDROID_VERSION_CODE;
const androidVersionCode = Number(versionCode || 1);
if (
	(distributeApk && !versionCode) ||
	!Number.isSafeInteger(androidVersionCode) ||
	androidVersionCode < 1 ||
	androidVersionCode > 2_100_000_000
) {
	throw new Error(
		"ARKHIVEON_ANDROID_VERSION_CODE must be a valid Android version code.",
	);
}

const config: ExpoConfig = {
	name: distributeApk ? "Arkhiveon" : "Arkhiveon Prévia",
	slug: "arkhiveon-mobile",
	version: distributeApk ? `1.0.${androidVersionCode}` : "1.0.0",
	userInterfaceStyle: "dark",
	icon: "./assets/app-icon.png",
	scheme: "arkhiveon-preview",
	plugins: [["expo-build-properties", { ios: { enableSceneSupport: true } }]],
	ios: {
		bundleIdentifier: "com.arkhiveon.app.expopreview",
		supportsTablet: true,
		infoPlist: {
			NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
		},
	},
	android: {
		package: distributeApk
			? "com.arkhiveon.app"
			: "com.arkhiveon.app.expopreview",
		versionCode: androidVersionCode,
		permissions:
			distributeApk || process.env.EXPO_PUBLIC_ARKHIVEON_APK_TEST_URL
				? ["android.permission.REQUEST_INSTALL_PACKAGES"]
				: [],
	},
	...(projectId && !distributeApk
		? {
				runtimeVersion: { policy: "fingerprint" },
				updates: { url: `https://u.expo.dev/${projectId}` },
				extra: { eas: { projectId } },
			}
		: {}),
};

export default config;
