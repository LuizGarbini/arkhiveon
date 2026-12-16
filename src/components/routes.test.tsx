// @vitest-environment jsdom

import type { Session, User } from "@supabase/supabase-js";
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
	within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import { routeTree } from "../routeTree.gen";

vi.mock("@paper-design/shaders-react", async (importOriginal) => ({
	...(await importOriginal<typeof import("@paper-design/shaders-react")>()),
	Dithering: ({ speed }: { speed: number }) => (
		<canvas data-testid="card-artwork" data-speed={speed} />
	),
}));

// Mock matchMedia for jsdom environment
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

// Mock the auth context hook
vi.mock("@/lib/auth", () => {
	return {
		AuthProvider: ({ children }: { children: ReactNode }) => children,
		useAuth: () => ({
			user: {
				id: "test-user-id",
				email: "test@arkhiveon.com",
			} as unknown as User,
			loading: false,
			session: {
				user: {
					id: "test-user-id",
					email: "test@arkhiveon.com",
				} as unknown as User,
			} as unknown as Session,
			plan: "free",
			storageUsedBytes: 0,
			isPro: false,
			planLoading: false,
			signIn: vi.fn(),
			signUp: vi.fn(),
			signOut: vi.fn(),
			resetPassword: vi.fn(),
			updatePassword: vi.fn(),
			signInWithOAuth: vi.fn(),
		}),
	};
});

describe("Routes smoke tests", () => {
	beforeEach(() => {
		cleanup();
		useRPGStore.setState({
			loadCampaigns: vi.fn().mockResolvedValue(undefined),
			loadRemoteData: vi.fn().mockResolvedValue(undefined),
			setupRealtime: vi.fn().mockReturnValue(() => {}),
		});
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});
	it.each([
		["login", "Entre na sua conta"],
		["register", "Confirmar Senha"],
	])(
		"opens the V2 %s form from the local app entry point",
		async (mode, label) => {
			const defaults = auth.useAuth();
			vi.spyOn(auth, "useAuth").mockReturnValue({
				...defaults,
				session: null,
				user: null,
			});
			const router = createRouter({
				routeTree,
				history: createMemoryHistory({
					initialEntries: [`/auth?mode=${mode}`],
				}),
			});
			render(<RouterProvider router={router} />);
			const form = await screen.findByRole("region", {
				name: "Acesso à conta",
			});
			expect(within(form).getByText(label)).toBeTruthy();
			expect(form.querySelector('[data-slot="auth-die"]')).toBeTruthy();
			await waitFor(() =>
				expect(
					Number(screen.getByTestId("card-artwork").dataset.speed),
				).toBeGreaterThan(0),
			);
		},
	);
	it("shows an existing account error beside the registration email", async () => {
		const defaults = auth.useAuth();
		const signUp = vi.fn().mockResolvedValue({
			error: "User already registered",
			signedIn: false,
		});
		vi.spyOn(auth, "useAuth").mockReturnValue({
			...defaults,
			session: null,
			user: null,
			signUp,
		});
		const router = createRouter({
			routeTree,
			history: createMemoryHistory({
				initialEntries: ["/auth?mode=register"],
			}),
		});
		render(<RouterProvider router={router} />);
		const form = await screen.findByRole("region", {
			name: "Acesso à conta",
		});
		fireEvent.change(within(form).getByLabelText("Nome"), {
			target: { value: "Gabriel" },
		});
		fireEvent.change(within(form).getByLabelText("E-mail"), {
			target: { value: "gabriel@example.com" },
		});
		fireEvent.change(within(form).getByLabelText("Senha", { exact: true }), {
			target: { value: "example-password" },
		});
		fireEvent.change(within(form).getByLabelText("Confirmar Senha"), {
			target: { value: "example-password" },
		});
		fireEvent.click(within(form).getByRole("button", { name: "Criar conta" }));

		const alert = await within(form).findByRole("alert");
		expect(alert.textContent).toContain("Este e-mail já está cadastrado.");
		expect(alert.textContent).not.toContain("User already registered");
		fireEvent.click(
			within(alert).getByRole("button", { name: "Entrar na conta" }),
		);
		expect(await within(form).findByText("Entre na sua conta")).toBeTruthy();
	});
	it("renders auth page or redirects without crashing", async () => {
		const router = createRouter({
			routeTree,
		});

		render(<RouterProvider router={router} />);

		await router.navigate({ to: "/auth", search: { mode: "login" } });

		await waitFor(() => {
			expect(document.title).toContain("Arkhiveon");
		});
	});

	it("renders dashboard page without crashing", async () => {
		const router = createRouter({
			routeTree,
		});

		render(<RouterProvider router={router} />);

		await router.navigate({ to: "/dashboard" });

		await waitFor(() => {
			expect(document.title).toContain("Dashboard");
		});
	});

	it("renders characters page without crashing", async () => {
		useRPGStore.setState({
			campaigns: [
				{
					id: "test-campaign-id",
					name: "Test Campaign",
					description: "",
					ownerId: "test-user-id",
					worldId: "test-world-id",
					myRole: "owner",
					createdAt: Date.now(),
				},
			],
			activeCampaignId: "test-campaign-id",
			hasLoadedCampaigns: true,
		});

		const router = createRouter({
			routeTree,
		});

		render(<RouterProvider router={router} />);

		await router.navigate({ to: "/characters" });

		await waitFor(() => {
			expect(document.title).toContain("Personagens");
		});
	});

	it("renders items page without crashing", async () => {
		useRPGStore.setState({
			campaigns: [
				{
					id: "test-campaign-id",
					name: "Test Campaign",
					description: "",
					ownerId: "test-user-id",
					worldId: "test-world-id",
					myRole: "owner",
					createdAt: Date.now(),
				},
			],
			activeCampaignId: "test-campaign-id",
			hasLoadedCampaigns: true,
			items: [],
		});

		const router = createRouter({
			routeTree,
		});

		render(<RouterProvider router={router} />);

		await router.navigate({ to: "/items" });

		await waitFor(() => {
			expect(document.title).toContain("Itens");
		});
	});
});
