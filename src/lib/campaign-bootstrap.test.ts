import { describe, expect, it } from "vitest";
import {
	appOnboardingStep,
	isCampaignLoadPending,
	needsAppOnboarding,
	shouldShowEmptyCampaignOnboarding,
	tableLoadErrorView,
} from "./campaign-bootstrap";

describe("isCampaignLoadPending", () => {
	it("only treats idle and loading as pending", () => {
		expect(isCampaignLoadPending("idle")).toBe(true);
		expect(isCampaignLoadPending("loading")).toBe(true);
		expect(isCampaignLoadPending("ready")).toBe(false);
		expect(isCampaignLoadPending("error")).toBe(false);
	});
});

describe("shouldShowEmptyCampaignOnboarding", () => {
	it("does not flash onboarding before campaigns hydrate (cold browser)", () => {
		expect(
			shouldShowEmptyCampaignOnboarding({
				campaignLoadStatus: "loading",
				campaignCount: 0,
			}),
		).toBe(false);
	});

	it("shows onboarding only after hydrate confirms zero campaigns", () => {
		expect(
			shouldShowEmptyCampaignOnboarding({
				campaignLoadStatus: "ready",
				campaignCount: 0,
			}),
		).toBe(true);
	});

	it("hides onboarding when the user already has campaigns", () => {
		expect(
			shouldShowEmptyCampaignOnboarding({
				campaignLoadStatus: "ready",
				campaignCount: 2,
			}),
		).toBe(false);
	});

	it("does not treat a failed load as an empty account", () => {
		expect(
			shouldShowEmptyCampaignOnboarding({
				campaignLoadStatus: "error",
				campaignCount: 0,
			}),
		).toBe(false);
	});
});

describe("needsAppOnboarding", () => {
	it("waits for hydrate", () => {
		expect(
			needsAppOnboarding({ campaignLoadStatus: "loading", campaignCount: 0 }),
		).toBe(false);
	});

	it("requires onboarding with zero campaigns after hydrate", () => {
		expect(
			needsAppOnboarding({ campaignLoadStatus: "ready", campaignCount: 0 }),
		).toBe(true);
	});

	it("skips when the user already has campaigns", () => {
		expect(
			needsAppOnboarding({ campaignLoadStatus: "ready", campaignCount: 1 }),
		).toBe(false);
	});

	it("skips when campaign loading failed", () => {
		expect(
			needsAppOnboarding({ campaignLoadStatus: "error", campaignCount: 0 }),
		).toBe(false);
	});
});

describe("appOnboardingStep", () => {
	it("starts on world when the user owns none", () => {
		expect(appOnboardingStep({ ownedWorldCount: 0 })).toBe("world");
	});

	it("skips to campaign when a Mundo already exists", () => {
		expect(appOnboardingStep({ ownedWorldCount: 1 })).toBe("campaign");
	});
});

describe("tableLoadErrorView", () => {
	const base = {
		isLoadError: true,
		isDashboard: false,
		isCampaignDependentRoute: true,
		hasActiveTableData: false,
	};

	it("sem falha, não mostra aviso nem esconde a tela", () => {
		expect(tableLoadErrorView({ ...base, isLoadError: false })).toEqual({
			showRetryNotice: false,
			hideContent: false,
		});
	});

	it("lista sem os dados da mesa: aviso com nova tentativa no lugar do vazio", () => {
		expect(tableLoadErrorView(base)).toEqual({
			showRetryNotice: true,
			hideContent: true,
		});
	});

	it("com os dados da mesa já na tela, o aviso aparece e a lista fica", () => {
		expect(tableLoadErrorView({ ...base, hasActiveTableData: true })).toEqual({
			showRetryNotice: true,
			hideContent: false,
		});
	});

	it("telas que não dependem da mesa (conta, configurações) continuam", () => {
		expect(
			tableLoadErrorView({ ...base, isCampaignDependentRoute: false }),
		).toEqual({ showRetryNotice: true, hideContent: false });
	});

	it("o painel cuida do próprio aviso", () => {
		expect(tableLoadErrorView({ ...base, isDashboard: true })).toEqual({
			showRetryNotice: false,
			hideContent: false,
		});
	});
});
