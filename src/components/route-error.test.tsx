// @vitest-environment jsdom

import type { Session } from "@supabase/supabase-js";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from "vitest";
import { useRPGStore } from "@/lib/store";
import { routeTree } from "../routeTree.gen";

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

vi.mock("@/lib/auth", () => {
	const session: Session = {
		access_token: "test-access-token",
		expires_at: 1,
		expires_in: 3600,
		refresh_token: "test-refresh-token",
		token_type: "bearer",
		user: {
			app_metadata: {},
			aud: "authenticated",
			created_at: "2026-01-01T00:00:00.000Z",
			email: "test@arkhiveon.com",
			id: "test-user-id",
			user_metadata: {},
		},
	};
	return {
		AuthProvider: ({ children }: { children: ReactNode }) => children,
		useAuth: () => ({
			loading: false,
			session,
			user: session.user,
			plan: "free",
			storageUsedBytes: 0,
			isPro: false,
			planLoading: false,
			resetPassword: vi.fn(),
			signIn: vi.fn(),
			signInWithOAuth: vi.fn(),
			signOut: vi.fn(),
			signUp: vi.fn(),
			updatePassword: vi.fn(),
		}),
	};
});

const SIDEBAR_BRAND = "Ir para a visão inicial (Dashboard)";

function renderAt(href: string) {
	const router = createRouter({ routeTree });
	render(<RouterProvider router={router} />);
	void router.navigate({ href });
	return router;
}

describe("erro de tela dentro do layout", () => {
	let consoleError: MockInstance<Console["error"]>;

	beforeEach(() => {
		// React e o registro de falhas escrevem no console: silencia e observa.
		consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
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

	afterEach(() => {
		cleanup();
		consoleError.mockRestore();
	});

	it("mostra o erro no miolo e mantém sidebar e cabeçalho", async () => {
		renderAt("/error-preview?case=type&layout=app");

		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain("Esta tela não abriu");
		expect(alert.textContent).not.toContain("Cannot read properties");
		expect(alert.closest("main")).not.toBeNull();

		// Sidebar e cabeçalho continuam: os dois têm a marca que leva ao painel.
		expect(screen.getAllByRole("link", { name: SIDEBAR_BRAND })).toHaveLength(
			2,
		);
		expect(
			screen
				.getByRole("link", { name: "Ir para o painel" })
				.getAttribute("href"),
		).toBe("/dashboard");
	});

	it("registra a falha uma vez, pelo ponto único", async () => {
		renderAt("/error-preview?case=type&layout=app");
		await screen.findByRole("alert");

		const reports = consoleError.mock.calls.filter(
			([first]: unknown[]) =>
				typeof first === "string" && first.startsWith("[arkhiveon] falha"),
		);
		expect(reports).toHaveLength(1);
		expect(reports[0]?.[0]).toBe("[arkhiveon] falha de tela (screen)");
		expect(reports[0]?.[1]).toBeInstanceOf(TypeError);
	});

	it("sai do erro ao navegar para outra tela", async () => {
		const router = renderAt("/error-preview?case=type&layout=app");
		await screen.findByRole("alert");

		await router.navigate({ to: "/settings" });

		await waitFor(() => {
			expect(screen.getByText("Preferências da plataforma")).toBeDefined();
		});
		expect(screen.queryByText("Esta tela não abriu")).toBeNull();
	});

	it("fora do layout, a falha continua na tela cheia da raiz", async () => {
		renderAt("/error-preview?case=type");

		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain("Esta tela não abriu");
		expect(alert.closest("main")).toBeNull();
		expect(screen.queryByRole("link", { name: SIDEBAR_BRAND })).toBeNull();
		expect(
			screen
				.getByRole("link", { name: "Voltar ao início" })
				.getAttribute("href"),
		).toBe("/");
	});
});
