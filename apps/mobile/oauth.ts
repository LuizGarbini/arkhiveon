export const oauthRedirect = "arkhiveon-preview://auth/callback";

const allowedProviders = new Set(["google", "discord", "github"]);

export function oauthOrigin(url?: string): string | null {
	if (!url) return null;
	try {
		const parsed = new URL(url);
		return parsed.protocol === "https:" && !parsed.username && !parsed.password
			? parsed.origin
			: null;
	} catch {
		return null;
	}
}

export function readOAuthRequest(data: string, origin: string) {
	try {
		const message: unknown = JSON.parse(data);
		if (
			!message ||
			typeof message !== "object" ||
			!("type" in message) ||
			message.type !== "oauth"
		)
			return null;
		if (
			!("requestId" in message) ||
			typeof message.requestId !== "string" ||
			!("url" in message) ||
			typeof message.url !== "string"
		)
			return null;

		const url = new URL(message.url);
		if (
			url.origin !== origin ||
			url.pathname !== "/auth/v1/authorize" ||
			url.username ||
			url.password ||
			url.searchParams.get("redirect_to") !== oauthRedirect ||
			!allowedProviders.has(url.searchParams.get("provider") ?? "")
		) {
			return null;
		}
		return { url: url.href, requestId: message.requestId };
	} catch {
		return null;
	}
}

export const enableOAuthBridge = `(() => {
	if (window.top === window) window.arkhiveonExpoOAuthRedirect = ${JSON.stringify(oauthRedirect)};
	return true;
})();`;

export function relayOAuthResult(requestId: string, url: string | null) {
	return `(() => {
		window.dispatchEvent(new CustomEvent("arkhiveon:expo-oauth-result", {
			detail: ${JSON.stringify({ requestId, url })},
		}));
		return true;
	})();`;
}
