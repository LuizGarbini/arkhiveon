// @vitest-environment jsdom

import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useStorageContext } from "./use-storage-context";

const auth = vi.hoisted(() => ({
	user: { id: "u1" } as { id: string } | null,
	plan: "free" as "free" | "pro",
	storageUsedBytes: 38_400_000,
	planLoading: false,
	planStatus: "ready" as "loading" | "ready" | "error",
	overLimitSince: null as string | null,
}));

const campaign = vi.hoisted(() => ({
	id: null as string | null,
	rpc: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
	useActiveCampaignId: () => campaign.id,
}));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({ rpc: campaign.rpc }),
}));

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		user: auth.user,
		plan: auth.plan,
		storageUsedBytes: auth.storageUsedBytes,
		planLoading: auth.planLoading,
		planStatus: auth.planStatus,
		overLimitSince: auth.overLimitSince,
	}),
}));

describe("useStorageContext", () => {
	afterEach(() => {
		cleanup();
		auth.user = { id: "u1" };
		auth.plan = "free";
		auth.storageUsedBytes = 38_400_000;
		auth.planLoading = false;
		auth.planStatus = "ready";
		auth.overLimitSince = null;
		window.localStorage.clear();
		campaign.id = null;
		campaign.rpc.mockReset();
	});

	it("lê o cache de user_plans e deixa o recorte PDF/imagens vazio", () => {
		const { result } = renderHook(() => useStorageContext());
		expect(result.current).toEqual({
			status: "ready",
			label: "free",
			usedBytes: 38_400_000,
			limitBytes: 100_000_000,
			usedPdfs: null,
			usedImages: null,
			overLimitSince: null,
			payerName: null,
		});
	});

	it("usa a mesa ativa e a cota do dono mesmo se o convidado tiver Pro", async () => {
		auth.plan = "pro";
		campaign.id = "mesa-alheia";
		campaign.rpc.mockResolvedValueOnce({
			error: null,
			data: {
				campaign_used: 72_000_000,
				campaign_images: 2_000_000,
				campaign_pdfs: 70_000_000,
				payer_used: 92_000_000,
				payer_limit: 100_000_000,
				payer_plan: "free",
				is_owner: false,
			},
		});
		const { result } = renderHook(() => useStorageContext());
		expect(result.current.status).toBe("loading");
		await waitFor(() =>
			expect(result.current).toMatchObject({
				status: "ready",
				label: "free",
				usedBytes: 92_000_000,
				limitBytes: 100_000_000,
				campaignUsage: { usedBytes: 72_000_000, isOwner: false },
				usedPdfs: 70_000_000,
				usedImages: 2_000_000,
			}),
		);
		expect(campaign.rpc).toHaveBeenCalledWith("campaign_storage_summary", {
			p_campaign_id: "mesa-alheia",
		});
	});

	it("Pro usa o limite de 10 GB", () => {
		auth.plan = "pro";
		auth.storageUsedBytes = 1_310_000_000;
		const { result } = renderHook(() => useStorageContext());
		expect(result.current.label).toBe("pro");
		expect(result.current.limitBytes).toBe(10_000_000_000);
		expect(result.current.usedBytes).toBe(1_310_000_000);
	});

	it("enquanto o plano não chega, status é loading — a UI não deve mostrar Free/0 MB", () => {
		auth.planLoading = true;
		auth.planStatus = "loading";
		const { result } = renderHook(() => useStorageContext());
		expect(result.current.status).toBe("loading");
	});

	it("plano com erro não cai em ready/Free", () => {
		auth.planStatus = "error";
		const { result } = renderHook(() => useStorageContext());
		expect(result.current.status).toBe("error");
	});

	it("sem usuário autenticado fica em loading", () => {
		auth.user = null;
		const { result } = renderHook(() => useStorageContext());
		expect(result.current.status).toBe("loading");
	});
});
