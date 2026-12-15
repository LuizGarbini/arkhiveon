import {
	libraryFileIdFromPath,
	libraryReaderReadyEvent,
} from "./library-bridge";
import { vttCampaignFromPath } from "./vtt-zoom-bridge";

const loopbackHosts = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

export function appEntry(rawUrl: string, development: boolean): URL | null {
	try {
		const url = new URL(rawUrl);
		const allowed =
			url.protocol === "https:" ||
			(development &&
				url.protocol === "http:" &&
				loopbackHosts.has(url.hostname));
		if (!allowed || url.username || url.password) return null;
		if (url.pathname === "/") url.pathname = "/dashboard";
		return url;
	} catch {
		return null;
	}
}

export function appPath(url: string, origin: string): string | null {
	try {
		const parsed = new URL(url);
		return parsed.origin === origin ? parsed.pathname : null;
	} catch {
		return null;
	}
}

export function showNativeTabs(path: string): boolean {
	return (
		path !== "/" &&
		path !== "/auth" &&
		path !== "/onboarding" &&
		libraryFileIdFromPath(path) === null &&
		vttCampaignFromPath(path) === null
	);
}

// Both WebViews send history changes explicitly. Android may not report SPA
// navigations through its native WebView navigation callback.
export function observeWebNavigation(nativeReader: boolean): string {
	return `(() => {
	if (window.top !== window || window.arkhiveonNativePathObserver) return true;
	window.arkhiveonNativePathObserver = true;
	const publishPath = () => window.ReactNativeWebView.postMessage(window.location.href);
	for (const method of ["pushState", "replaceState"]) {
		const previous = history[method];
		history[method] = function (...args) {
			const result = previous.apply(this, args);
			publishPath();
			return result;
		};
	}
	window.addEventListener("popstate", publishPath);
	publishPath();
	window.dispatchEvent(new Event("arkhiveon:bridge-ready"));
	if (${nativeReader}) {
		window.arkhiveonNativePdfReader = true;
		window.dispatchEvent(new Event(${JSON.stringify(libraryReaderReadyEvent)}));
	}
	return true;
})();`;
}

export function navigateWeb(path: string): string {
	return `(() => {
		const next = ${JSON.stringify(path)};
		if (window.location.pathname !== next) {
			const handledByRouter = !window.dispatchEvent(new CustomEvent("arkhiveon:native-navigate", {
				cancelable: true,
				detail: next,
			}));
			if (!handledByRouter) window.location.assign(next);
		}
		return true;
	})();`;
}
