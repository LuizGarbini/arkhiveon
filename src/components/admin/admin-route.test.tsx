// @vitest-environment jsdom
import {
	createMemoryHistory,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import { routeTree } from "@/routeTree.gen";

window.matchMedia =
	window.matchMedia ||
	(() => ({
		matches: false,
		media: "",
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	}));

const { caps, rpcCalls } = vi.hoisted(() => ({
	caps: {
		isSuperAdmin: false,
		isPlatformAdmin: false,
		isLoading: false,
		error: null as string | null,
	},
	rpcCalls: [] as string[],
}));

vi.mock("@/lib/auth", () => ({
	AuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useAuth: () => ({
		loading: false,
		session: {
			user: { id: "test-user-id", email: "pessoa@exemplo.test" },
		},
		user: { id: "test-user-id", email: "pessoa@exemplo.test" },
		plan: "free",
		storageUsedBytes: 0,
		isPro: false,
		planLoading: false,
	}),
}));

vi.mock("@/lib/admin/use-admin-capabilities", () => ({
	useAdminCapabilities: () => ({ ...caps, refresh: vi.fn() }),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@/lib/admin/admin-api")>();
	return {
		...original,
		adminListPlatformAdmins: vi.fn(async () => {
			rpcCalls.push("admin_list_platform_admins");
			return [];
		}),
		adminListPilotCampaigns: vi.fn(async () => {
			rpcCalls.push("admin_list_pilot_campaigns");
			return [];
		}),
		adminListFeatureUsers: vi.fn(async () => {
			rpcCalls.push("admin_list_feature_users");
			return [];
		}),
		adminListUsers: vi.fn(async () => {
			rpcCalls.push("admin_list_users");
			return [];
		}),
		adminListAuditLog: vi.fn(async () => {
			rpcCalls.push("admin_list_audit_log");
			return [];
		}),
	};
});

import type React from "react";

async function renderAt(path: string) {
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: [path] }),
	});
	render(<RouterProvider router={router} />);
	return router;
}

describe("/admin gate (CA6)", () => {
	beforeEach(() => {
		cleanup();
		rpcCalls.length = 0;
		caps.isSuperAdmin = false;
		caps.isPlatformAdmin = false;
		caps.isLoading = false;
		caps.error = null;
		useRPGStore.setState({
			activeCampaignId: "campaign-1",
			activeWorldId: "world-1",
			campaignLoadStatus: "ready",
			campaigns: [
				{
					id: "campaign-1",
					name: "Campanha",
					description: "",
					ownerId: "test-user-id",
					worldId: "world-1",
					myRole: "owner",
					createdAt: 1,
				},
			],
			hasLoadedCampaigns: true,
			loadCampaigns: vi.fn().mockResolvedValue(undefined),
			loadRemoteData: vi.fn().mockResolvedValue(undefined),
			setupRealtime: vi.fn().mockReturnValue(() => {}),
		});
	});
	afterEach(() => cleanup());

	it("usuário comum vê acesso negado e nenhum dado administrativo", async () => {
		await renderAt("/admin");
		await waitFor(() =>
			expect(screen.getByText("Acesso restrito")).toBeDefined(),
		);
		expect(document.querySelector("[data-admin-shell]")).toBeNull();
		expect(screen.queryByText("Administradores")).toBeNull();
		expect(rpcCalls).toEqual([]);
		expect(screen.getByRole("link", { name: /Voltar ao app/ })).toBeDefined();
	});

	it("admin delegado entra direto em Recursos, sem Administradores, e vê Planos & Auditoria", async () => {
		caps.isPlatformAdmin = true;
		await renderAt("/admin");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-shell]")).not.toBeNull(),
		);
		expect(screen.queryByText("Administradores")).toBeNull();
		expect(document.querySelector('[data-admin-nav="admins"]')).toBeNull();
		const pilotsNav = document.querySelector('[data-admin-nav="pilots"]');
		expect(pilotsNav).not.toBeNull();
		expect(pilotsNav?.getAttribute("aria-current")).toBe("page");
		expect(
			document.querySelector('[data-admin-section="pilots"]'),
		).not.toBeNull();
		expect(document.querySelector('[data-admin-nav="plans"]')).not.toBeNull();
		fireEvent.click(
			document.querySelector('[data-admin-nav="plans"]') as HTMLElement,
		);
		await waitFor(() =>
			expect(
				document.querySelector("[data-plans-mode='delegated']"),
			).not.toBeNull(),
		);
		expect(rpcCalls).not.toContain("admin_list_users");
		await waitFor(() => expect(rpcCalls).toContain("admin_list_audit_log"));
		expect(rpcCalls).not.toContain("admin_list_users");
		fireEvent.click(
			document.querySelector('[data-admin-nav="pilots"]') as HTMLElement,
		);
		await waitFor(() =>
			expect(
				document.querySelector('[data-admin-section="pilots"]'),
			).not.toBeNull(),
		);
		expect(
			screen.queryByText("Pilotos e Planos chegam nas próximas etapas"),
		).toBeNull();
		// Casca própria: sem a sidebar do app.
		expect(
			screen.queryByLabelText("Ir para a visão inicial (Dashboard)"),
		).toBeNull();
	});

	it("Super-Admin começa em Administradores, vê Recursos e Planos na navegação", async () => {
		caps.isSuperAdmin = true;
		caps.isPlatformAdmin = true;
		await renderAt("/admin");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-shell]")).not.toBeNull(),
		);
		expect(document.querySelector('[data-admin-nav="admins"]')).not.toBeNull();
		expect(
			document
				.querySelector('[data-admin-nav="admins"]')
				?.getAttribute("aria-current"),
		).toBe("page");
		expect(
			screen.getByRole("heading", { name: /Administradores da plataforma/i }),
		).toBeDefined();
		const pilotsNav = document.querySelector<HTMLElement>(
			'[data-admin-nav="pilots"]',
		);
		expect(pilotsNav).not.toBeNull();
		const plansNav = document.querySelector<HTMLElement>(
			'[data-admin-nav="plans"]',
		);
		expect(plansNav).not.toBeNull();

		fireEvent.click(pilotsNav as HTMLElement);
		await waitFor(() =>
			expect(
				document.querySelector('[data-admin-section="pilots"]'),
			).not.toBeNull(),
		);
		expect(pilotsNav?.getAttribute("aria-current")).toBe("page");
		expect(
			screen.queryByRole("heading", { name: /Administradores da plataforma/i }),
		).toBeNull();

		fireEvent.click(plansNav as HTMLElement);
		await waitFor(() =>
			expect(document.querySelector("[data-users-empty]")).not.toBeNull(),
		);
		expect(rpcCalls).toContain("admin_list_users");
		expect(
			document.querySelector("[data-admin-section='audit']"),
		).not.toBeNull();

		fireEvent.click(
			document.querySelector('[data-admin-nav="admins"]') as HTMLElement,
		);
		await waitFor(() =>
			expect(
				screen.getByRole("heading", { name: /Administradores da plataforma/i }),
			).toBeDefined(),
		);
	});

	it("a seção fica no endereço: abre direto, troca e volta com o histórico", async () => {
		caps.isSuperAdmin = true;
		caps.isPlatformAdmin = true;
		const router = await renderAt("/admin?secao=recursos");
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "Recursos" })).toBeDefined(),
		);
		expect(
			document
				.querySelector('[data-admin-nav="pilots"]')
				?.getAttribute("aria-current"),
		).toBe("page");
		expect(
			document.querySelector('[data-admin-nav="pilots"]')?.textContent,
		).toBe("Recursos");

		fireEvent.click(
			document.querySelector('[data-admin-nav="plans"]') as HTMLElement,
		);
		await waitFor(() =>
			expect(router.state.location.search).toEqual({ secao: "planos" }),
		);

		router.history.back();
		await waitFor(() =>
			expect(router.state.location.search).toEqual({ secao: "recursos" }),
		);
		await waitFor(() =>
			expect(screen.getByRole("heading", { name: "Recursos" })).toBeDefined(),
		);
	});

	it("admin delegado que pede Administradores pelo endereço cai em Recursos", async () => {
		caps.isPlatformAdmin = true;
		await renderAt("/admin?secao=administradores");
		await waitFor(() =>
			expect(
				document.querySelector('[data-admin-section="pilots"]'),
			).not.toBeNull(),
		);
		expect(document.querySelector('[data-admin-nav="admins"]')).toBeNull();
		expect(rpcCalls).not.toContain("admin_list_platform_admins");
	});

	it("seção desconhecida no endereço é ignorada", async () => {
		caps.isPlatformAdmin = true;
		await renderAt("/admin?secao=qualquer");
		await waitFor(() =>
			expect(
				document.querySelector('[data-admin-section="pilots"]'),
			).not.toBeNull(),
		);
		expect(
			document
				.querySelector('[data-admin-nav="pilots"]')
				?.getAttribute("aria-current"),
		).toBe("page");
	});

	it("erro de verificação mostra mensagem com Tentar de novo", async () => {
		caps.error = "Não foi possível falar com o servidor. Tente de novo.";
		await renderAt("/admin");
		await waitFor(() =>
			expect(
				screen.getByText("Não foi possível verificar seu acesso"),
			).toBeDefined(),
		);
		expect(
			screen.getByRole("button", { name: "Tentar de novo" }),
		).toBeDefined();
		expect(document.querySelector("[data-admin-shell]")).toBeNull();
	});
});

describe("link Console Admin na sidebar", () => {
	beforeEach(() => {
		cleanup();
		caps.isSuperAdmin = false;
		caps.isPlatformAdmin = false;
		caps.isLoading = false;
		caps.error = null;
		useRPGStore.setState({
			activeCampaignId: "campaign-1",
			campaignLoadStatus: "ready",
			campaigns: [
				{
					id: "campaign-1",
					name: "Campanha",
					description: "",
					ownerId: "test-user-id",
					worldId: "world-1",
					myRole: "owner",
					createdAt: 1,
				},
			],
			hasLoadedCampaigns: true,
			loadCampaigns: vi.fn().mockResolvedValue(undefined),
			loadRemoteData: vi.fn().mockResolvedValue(undefined),
			setupRealtime: vi.fn().mockReturnValue(() => {}),
		});
	});
	afterEach(() => cleanup());

	it("fica oculto para usuário comum", async () => {
		await renderAt("/settings");
		await waitFor(() =>
			expect(
				screen.getAllByLabelText("Ir para a visão inicial (Dashboard)")[0],
			).toBeDefined(),
		);
		expect(document.querySelector("[data-admin-nav-link]")).toBeNull();
	});

	it("fica oculto enquanto carrega", async () => {
		caps.isPlatformAdmin = true;
		caps.isLoading = true;
		await renderAt("/settings");
		await waitFor(() =>
			expect(
				screen.getAllByLabelText("Ir para a visão inicial (Dashboard)")[0],
			).toBeDefined(),
		);
		expect(document.querySelector("[data-admin-nav-link]")).toBeNull();
	});

	it("aparece para admin delegado e Super-Admin", async () => {
		caps.isPlatformAdmin = true;
		await renderAt("/settings");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-nav-link]")).not.toBeNull(),
		);
		cleanup();
		caps.isSuperAdmin = true;
		await renderAt("/settings");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-nav-link]")).not.toBeNull(),
		);
	});
});
