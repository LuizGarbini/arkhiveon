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
	backgroundColor: "#0b0a0f",
	icon: "./assets/app-icon.png",
	// Volta do login com Google; o endereço já é aceito pelo Supabase.
	scheme: distributeApk ? "com.arkhiveon.app" : "arkhiveon-preview",
	plugins: [
		["expo-build-properties", { ios: { enableSceneSupport: true } }],
		"expo-font",
		"expo-document-picker",
		[
			"expo-image-picker",
			{
				photosPermission:
					"O Arkhiveon usa a foto que você escolher no retrato do personagem e nas imagens da campanha.",
				cameraPermission: false,
				microphonePermission: false,
			},
		],
		"expo-image",
		[
			"expo-splash-screen",
			{
				image: "./assets/splash-icon.png",
				imageWidth: 180,
				backgroundColor: "#0b0a0f",
			},
		],
	],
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
