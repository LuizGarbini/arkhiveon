/**
 * Convite para fixar o Arkhiveon na tela inicial do celular (PWA).
 *
 * No Android (Chrome/Edge) o navegador entrega um `beforeinstallprompt`, que
 * guardamos para abrir o pedido nativo quando a pessoa tocar em "Instalar".
 * No iPhone não existe esse pedido: o Safari só instala pelo menu
 * Compartilhar, então mostramos o caminho.
 */
export const PWA_INSTALL_SNOOZE_KEY = "arkhiveon_pwa_install_snoozed_until";
export const PWA_INSTALLED_KEY = "arkhiveon_pwa_installed";
export const PWA_INSTALL_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export type InstallPromptEvent = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallOfferMode = "prompt" | "ios" | null;

export function isIosSafari(userAgent: string, maxTouchPoints: number) {
	const isIosDevice =
		/iphone|ipad|ipod/i.test(userAgent) ||
		// iPad recente se apresenta como Mac; o toque denuncia.
		(/macintosh/i.test(userAgent) && maxTouchPoints > 1);
	if (!isIosDevice) return false;
	// Navegadores embutidos (TikTok, Instagram) e Chrome/Firefox/Edge no iOS
	// não têm o mesmo "Adicionar à Tela de Início" do Safari.
	return (
		/safari/i.test(userAgent) && !/crios|fxios|edgios|opios/i.test(userAgent)
	);
}

export function isAndroidBrowser(userAgent: string) {
	return /android/i.test(userAgent);
}

/** Decide se e como oferecer a instalação. Só no celular, fora do app. */
export function installOfferMode(input: {
	hasPrompt: boolean;
	userAgent: string;
	maxTouchPoints: number;
	isStandalone: boolean;
	isNativeApp: boolean;
	isInstalled: boolean;
	snoozedUntil: number | null;
	now: number;
}): InstallOfferMode {
	if (input.isStandalone || input.isNativeApp || input.isInstalled) return null;
	if (input.snoozedUntil !== null && input.now < input.snoozedUntil) {
		return null;
	}
	if (input.hasPrompt && isAndroidBrowser(input.userAgent)) return "prompt";
	if (isIosSafari(input.userAgent, input.maxTouchPoints)) return "ios";
	return null;
}

export function parseSnoozedUntil(raw: string | null): number | null {
	const value = Number(raw);
	return raw && Number.isFinite(value) && value > 0 ? value : null;
}

// O navegador dispara o evento uma vez, cedo, antes de o aviso existir na
// tela. Por isso ele é capturado aqui, no carregamento do módulo, e exposto
// como uma store externa (lida com useSyncExternalStore, sem useEffect).
let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function emit() {
	for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
	window.addEventListener("beforeinstallprompt", (event) => {
		// Sem isto o Chrome mostra a própria barra logo na chegada.
		event.preventDefault();
		deferredPrompt = event as InstallPromptEvent;
		emit();
	});
	window.addEventListener("appinstalled", () => {
		deferredPrompt = null;
		try {
			window.localStorage.setItem(PWA_INSTALLED_KEY, "true");
		} catch {
			// armazenamento bloqueado: o aviso só some até recarregar
		}
		emit();
	});
}

export function subscribeInstallPrompt(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getInstallPrompt() {
	return deferredPrompt;
}

/** O pedido nativo só pode ser aberto uma vez por evento. */
export function clearInstallPrompt() {
	deferredPrompt = null;
	emit();
}

export function isStandaloneDisplay() {
	if (typeof window === "undefined") return false;
	const iosStandalone =
		(navigator as Navigator & { standalone?: boolean }).standalone === true;
	return (
		iosStandalone || window.matchMedia("(display-mode: standalone)").matches
	);
}
