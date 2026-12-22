import { describe, expect, it } from "vitest";
import {
	installOfferMode,
	isIosSafari,
	PWA_INSTALL_SNOOZE_MS,
	parseSnoozedUntil,
} from "./pwa-install";

const ANDROID_CHROME =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_SAFARI =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1";
const IPHONE_IN_APP =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0";
const IPAD_AS_MAC =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const DESKTOP_CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const base = {
	hasPrompt: false,
	userAgent: ANDROID_CHROME,
	maxTouchPoints: 5,
	isStandalone: false,
	isNativeApp: false,
	isInstalled: false,
	snoozedUntil: null,
	now: 1_000_000,
};

describe("installOfferMode", () => {
	it("oferece o pedido nativo no Android quando o navegador o entregou", () => {
		expect(installOfferMode({ ...base, hasPrompt: true })).toBe("prompt");
	});

	it("não oferece no Android sem o pedido do navegador", () => {
		expect(installOfferMode(base)).toBeNull();
	});

	it("mostra o caminho do Compartilhar no Safari do iPhone", () => {
		expect(installOfferMode({ ...base, userAgent: IPHONE_SAFARI })).toBe("ios");
	});

	it("fica quieto no computador, mesmo com o pedido disponível", () => {
		expect(
			installOfferMode({
				...base,
				hasPrompt: true,
				userAgent: DESKTOP_CHROME,
				maxTouchPoints: 0,
			}),
		).toBeNull();
	});

	it("não aparece para quem já abriu como app", () => {
		const offer = { ...base, hasPrompt: true };
		expect(installOfferMode({ ...offer, isStandalone: true })).toBeNull();
		expect(installOfferMode({ ...offer, isNativeApp: true })).toBeNull();
		expect(installOfferMode({ ...offer, isInstalled: true })).toBeNull();
	});

	it("respeita o adiamento e volta a oferecer depois dele", () => {
		const snoozedUntil = base.now + PWA_INSTALL_SNOOZE_MS;
		const offer = { ...base, hasPrompt: true, snoozedUntil };
		expect(installOfferMode(offer)).toBeNull();
		expect(installOfferMode({ ...offer, now: snoozedUntil })).toBe("prompt");
	});
});

describe("isIosSafari", () => {
	it("reconhece o iPad que se apresenta como Mac", () => {
		expect(isIosSafari(IPAD_AS_MAC, 5)).toBe(true);
		expect(isIosSafari(IPAD_AS_MAC, 0)).toBe(false);
	});

	it("ignora Chrome e navegadores embutidos no iPhone", () => {
		expect(isIosSafari(IPHONE_CHROME, 5)).toBe(false);
		expect(isIosSafari(IPHONE_IN_APP, 5)).toBe(false);
	});
});

describe("parseSnoozedUntil", () => {
	it("lê o carimbo salvo e descarta lixo", () => {
		expect(parseSnoozedUntil("1700000000000")).toBe(1_700_000_000_000);
		expect(parseSnoozedUntil(null)).toBeNull();
		expect(parseSnoozedUntil("abc")).toBeNull();
		expect(parseSnoozedUntil("0")).toBeNull();
	});
});
