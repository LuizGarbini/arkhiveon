// @vitest-environment jsdom
import {
	createMemoryHistory,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hasPendingInvite } from "@/lib/invite-link";
import type { JoinOutcome } from "@/lib/join-campaign";
import { useRPGStore } from "@/lib/store";
import { routeTree } from "../routeTree.gen";

const ID = "7562f7c4-413f-4ebc-81aa-fdc3f9264b48";
const mocks = vi.hoisted(() => ({
	user: null as { id: string; email: string } | null,
	signOut: vi.fn(async () => null),
	join: vi.fn<() => Promise<JoinOutcome>>(),
	scene: vi.fn<() => Promise<string | null>>(async () => null),
}));

vi.mock("@/lib/auth", () => ({
	AuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useAuth: () => ({
		user: mocks.user,
		session: mocks.user ? { user: mocks.user } : null,
		loading: false,
		signOut: mocks.signOut,
	}),
}));
vi.mock("@/lib/join-campaign", () => ({
	joinCampaign: mocks.join,
	readLiveScene: mocks.scene,
}));

window.matchMedia = ((media: string) => ({
	matches: false,
	media,
	addEventListener: vi.fn(),
	removeEventListener: vi.fn(),
})) as never;

async function open() {
	const router = createRouter({
		routeTree,
		history: createMemoryHistory({ initialEntries: [`/join/${ID}`] }),
	});
	const navigate = vi.spyOn(router, "navigate");
	render(<RouterProvider router={router} />);
	await act(async () => {});
	return navigate;
}

beforeEach(() => {
	mocks.join.mockReset();
	mocks.scene.mockReset().mockResolvedValue(null);
	mocks.user = { id: "lia", email: "lia@exemplo.test" };
	localStorage.clear();
	useRPGStore.setState({
		loadCampaigns: vi.fn(async () => undefined),
		switchCampaign: vi.fn(async () => undefined),
	});
});
afterEach(cleanup);

it("quem chega sem conta recebe a carta, sem pedido ao servidor", async () => {
	mocks.user = null;
	const navigate = await open();
	expect(
		await screen.findByRole("heading", {
			name: "Você foi chamado para uma mesa",
		}),
	).toBeTruthy();
	expect(mocks.join).not.toHaveBeenCalled();
	fireEvent.click(
		screen.getByRole("button", { name: "Aceitar e criar conta" }),
	);
	expect(hasPendingInvite()).toBe(true);
	expect(navigate).toHaveBeenCalledWith(
		expect.objectContaining({ to: "/auth", search: { mode: "register" } }),
	);
});

it("sem convite, diz qual e-mail liberar e tenta de novo até entrar", async () => {
	mocks.join
		.mockResolvedValueOnce({ status: "not-invited" })
		.mockResolvedValueOnce({
			status: "joined",
			role: "viewer",
			campaignName: "A Costa Afogada",
		});
	mocks.scene.mockResolvedValue("Cais");
	const navigate = await open();
	expect(await screen.findByText("lia@exemplo.test")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: /tentar de novo/ }));
	expect(
		await screen.findByRole("heading", { name: "A Costa Afogada" }),
	).toBeTruthy();
	await waitFor(() =>
		expect(navigate).toHaveBeenCalledWith(
			expect.objectContaining({
				to: "/campaigns/$campaignId/vtt",
				params: { campaignId: ID },
			}),
		),
	);
});

it.each([
	["full", "A mesa está cheia"],
	["failed", "Não foi possível abrir o convite"],
	["broken-link", "Este link está incompleto"],
] as const)("%s explica o que houve", async (status, title) => {
	mocks.join.mockResolvedValue({ status });
	await open();
	expect(await screen.findByRole("heading", { name: title })).toBeTruthy();
});
