import { requireOptionalNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import {
	APK_CHECK_INTERVAL_MS,
	type ApkManifest,
	parseApkManifest,
	shouldOfferUpdate,
} from "../../src/lib/apk-release";

type InstallResult =
	| "opened"
	| "permission"
	| "checksum"
	| "version"
	| "signature";

const installErrors: Record<Exclude<InstallResult, "opened">, string> = {
	permission: "Permita a instalação de atualizações para o Arkhiveon.",
	checksum: "O arquivo baixado não corresponde à atualização. Tente de novo.",
	version: "O arquivo não contém uma versão mais recente deste aplicativo.",
	signature: "A assinatura da atualização é diferente da versão instalada.",
};

interface ApkInstaller {
	applicationId: string;
	installedVersion(): Promise<number>;
	canInstall(): Promise<boolean>;
	openInstallSettings(): Promise<void>;
	install(version: number, sha256: string): Promise<InstallResult>;
}

type InstallableApk = ApkManifest & { sha256: string };
type Phase =
	| "idle"
	| "checking"
	| "permission"
	| "downloading"
	| "installer"
	| "error";

const installer =
	Platform.OS === "android"
		? requireOptionalNativeModule<ApkInstaller>("ArkhiveonApkInstaller")
		: null;

const apkRelease =
	"https://github.com/LuizGarbini/arkhiveon/releases/download/apk-expo/";
const testUrl = __DEV__
	? process.env.EXPO_PUBLIC_ARKHIVEON_APK_TEST_URL
	: undefined;
const testOrigin = testUrl ? localOrigin(testUrl) : null;
const manifestUrl =
	testOrigin && testUrl
		? testUrl
		: installer?.applicationId === "com.arkhiveon.app"
			? `${apkRelease}latest.json`
			: null;

export const directApkUpdates = installer !== null && manifestUrl !== null;

function deferredVersionFile() {
	return new File(Paths.document, "apk-update-deferred");
}

function localOrigin(raw: string): string | null {
	try {
		const url = new URL(raw);
		return url.protocol === "http:" &&
			["127.0.0.1", "10.0.2.2", "localhost"].includes(url.hostname)
			? url.origin
			: null;
	} catch {
		return null;
	}
}

function isDistributionUrl(raw: string) {
	return testOrigin
		? localOrigin(raw) === testOrigin
		: raw === `${apkRelease}Arkhiveon.apk`;
}

export function useApkUpdate() {
	const [candidate, setCandidate] = useState<InstallableApk | null>(null);
	const [phase, setPhase] = useState<Phase>("idle");
	const [progress, setProgress] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);
	const dismissed = useRef<number | null>(null);
	const installing = useRef(false);

	useEffect(() => {
		if (!installer || !manifestUrl) return;
		try {
			const file = deferredVersionFile();
			if (file.exists) {
				const version = Number(file.textSync());
				if (Number.isSafeInteger(version) && version > 0)
					dismissed.current = version;
			}
		} catch {
			// Updating stays available if the preference could not be read.
		}
		const native = installer;
		const url = new URL(manifestUrl);
		let active = true;
		let lastCheck = 0;
		let pending: AbortController | null = null;
		async function check() {
			if (pending || installing.current || Date.now() - lastCheck < 60_000)
				return;
			lastCheck = Date.now();
			const request = new AbortController();
			pending = request;
			url.searchParams.set("t", String(lastCheck));
			const timeout = setTimeout(() => request.abort(), 15_000);
			try {
				const [response, version] = await Promise.all([
					fetch(url.href, { signal: request.signal }),
					native.installedVersion(),
				]);
				if (!response.ok) return;
				const release = parseApkManifest(
					await response.json(),
					isDistributionUrl,
				);
				if (active && !installing.current) {
					setCandidate(
						release?.sha256 &&
							shouldOfferUpdate(version, release, dismissed.current)
							? { ...release, sha256: release.sha256 }
							: null,
					);
				}
			} catch {
				// Keep the last known release when the network is unavailable.
			} finally {
				clearTimeout(timeout);
				pending = null;
			}
		}
		void check();
		const refresh = setInterval(() => void check(), APK_CHECK_INTERVAL_MS);
		const events = AppState.addEventListener("change", (state) => {
			if (state === "active") void check();
		});
		return () => {
			active = false;
			pending?.abort();
			clearInterval(refresh);
			events.remove();
		};
	}, []);

	async function apply() {
		if (!installer || !candidate || installing.current) return;
		installing.current = true;
		setPhase("checking");
		setError(null);
		setProgress(null);
		let download: File | undefined;
		let installError: string | undefined;
		try {
			if (!(await installer.canInstall())) {
				await installer.openInstallSettings();
				setPhase("permission");
				return;
			}
			setPhase("downloading");
			const folder = new Directory(Paths.cache, "apk-updates");
			folder.create({ idempotent: true });
			download = new File(folder, "arkhiveon.apk");
			await File.downloadFileAsync(candidate.apkUrl, download, {
				idempotent: true,
				onProgress: ({ bytesWritten, totalBytes }) => {
					if (totalBytes > 0)
						setProgress(
							Math.min(100, Math.floor((bytesWritten / totalBytes) * 100)),
						);
				},
			});
			const result = await installer.install(
				candidate.versionCode,
				candidate.sha256,
			);
			if (result !== "opened") {
				installError = installErrors[result];
				throw new Error(installError);
			}
			setPhase("installer");
		} catch {
			try {
				if (download?.exists) download.delete();
			} catch {
				// A failed download can already have removed the partial file.
			}
			setPhase("error");
			setError(
				installError ??
					"Não foi possível preparar a atualização. Tente de novo.",
			);
		} finally {
			installing.current = false;
		}
	}

	function later() {
		if (!candidate) return;
		dismissed.current = candidate.versionCode;
		try {
			const file = deferredVersionFile();
			file.create({ overwrite: true });
			file.write(String(candidate.versionCode));
		} catch {
			// Still defer it for the rest of this session.
		}
		setPhase("idle");
		setCandidate(null);
	}

	const busy = phase === "checking" || phase === "downloading";
	const message =
		phase === "checking"
			? "Verificando a permissão de instalação…"
			: phase === "permission"
				? "Permita a instalação para o Arkhiveon nas configurações, volte e toque em Atualizar."
				: phase === "downloading"
					? `Baixando a atualização${progress === null ? "…" : ` · ${progress}%`}`
					: phase === "installer"
						? "Confirme a atualização no instalador do Android."
						: phase === "error"
							? error
							: `Versão ${candidate?.versionName} disponível. Salve seu trabalho antes de atualizar.`;

	return candidate
		? { apply, later, busy, message, retry: phase === "error" }
		: null;
}
