export const APK_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export type ApkManifest = {
	versionCode: number;
	versionName: string;
	apkUrl: string;
	sha256?: string;
	releasedAt?: string;
};

/** Valida o JSON publicado; retorna null se faltar algo essencial. */
export function parseApkManifest(
	raw: unknown,
	isValidUrl: (url: string) => boolean = (url) => url.startsWith("https://"),
): ApkManifest | null {
	let v: unknown = raw;
	if (typeof v === "string") {
		try {
			v = JSON.parse(v);
		} catch {
			return null;
		}
	}
	if (!v || typeof v !== "object") return null;
	const o = v as Record<string, unknown>;
	const code = Number(o.versionCode);
	if (!Number.isInteger(code) || code <= 0) return null;
	if (typeof o.apkUrl !== "string" || !isValidUrl(o.apkUrl)) return null;
	return {
		versionCode: code,
		versionName:
			typeof o.versionName === "string" ? o.versionName : String(code),
		apkUrl: o.apkUrl,
		sha256:
			typeof o.sha256 === "string" && /^[a-f0-9]{64}$/i.test(o.sha256)
				? o.sha256.toLowerCase()
				: undefined,
		releasedAt: typeof o.releasedAt === "string" ? o.releasedAt : undefined,
	};
}

/** Mostrar aviso? Só se for maior que o instalado e não adiado pra essa mesma versão. */
export function shouldOfferUpdate(
	installedCode: number,
	manifest: ApkManifest | null,
	snoozedCode?: number | null,
): boolean {
	if (!manifest) return false;
	if (!(manifest.versionCode > installedCode)) return false;
	if (snoozedCode != null && snoozedCode >= manifest.versionCode) return false;
	return true;
}
