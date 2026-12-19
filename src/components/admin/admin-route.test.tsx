// @vitest-environment jsdom
import {
	createMemoryHistory,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

	it("admin delegado entra no console sem Administradores e sem Pilotos/Planos", async () => {
		caps.isPlatformAdmin = true;
		await renderAt("/admin");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-shell]")).not.toBeNull(),
		);
		expect(screen.queryByText("Administradores")).toBeNull();
		expect(document.querySelector('[data-admin-nav="admins"]')).toBeNull();
		expect(screen.queryByText(/Pilotos IA & Biblioteca/)).toBeNull();
		expect(screen.queryByText(/Planos de Usuários/)).toBeNull();
		expect(
			screen.getByText("Pilotos e Planos chegam nas próximas etapas"),
		).toBeDefined();
		// Casca própria: sem a sidebar do app.
		expect(
			screen.queryByLabelText("Ir para a visão inicial (Dashboard)"),
		).toBeNull();
	});

	it("Super-Admin entra no console e vê Administradores, sem Pilotos/Planos", async () => {
		caps.isSuperAdmin = true;
		caps.isPlatformAdmin = true;
		await renderAt("/admin");
		await waitFor(() =>
			expect(document.querySelector("[data-admin-shell]")).not.toBeNull(),
		);
		expect(document.querySelector('[data-admin-nav="admins"]')).not.toBeNull();
		expect(
			screen.getByRole("heading", { name: /Administradores da plataforma/i }),
		).toBeDefined();
		expect(screen.queryByText(/Planos de Usuários/)).toBeNull();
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
