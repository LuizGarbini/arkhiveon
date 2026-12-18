// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CampaignForm } from "@/components/campaign-form";
import { ToastProvider } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import type { Campaign, MembershipRole } from "@/lib/store/types";
import { setSecondGM, useSecondGM } from "@/lib/vtt/second-gm";

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({ user: { id: "me" } }),
}));
vi.mock("@/lib/vtt/second-gm", () => ({
	useSecondGM: vi.fn(),
	setSecondGM: vi.fn(),
}));

const campaign: Campaign = {
	id: "mesa-alvo",
	name: "Maré Baixa",
	description: "",
	ownerId: "me",
	myRole: "owner",
	worldId: "world",
	createdAt: 1,
};
const initial = { ready: true, userId: null, error: false, refresh: vi.fn() };
const label = { name: "Segundo mestre do VTT" };

async function open(role: MembershipRole = "owner") {
	const selected = {
		...campaign,
		ownerId: role === "owner" ? "me" : "master",
		myRole: role,
	};
	const members = [
		{ id: "1", userId: "me", email: "eu@example.org", role },
		{ id: "2", userId: "a", email: "ana@example.org", role: "editor" as const },
		{
			id: "3",
			userId: "b",
			email: "bruno@example.org",
			role: "editor" as const,
		},
		{
			id: "4",
			userId: "c",
			email: "caio@example.org",
			role: "viewer" as const,
		},
	];
	useRPGStore.setState({
		campaigns: [selected],
		activeCampaignId: "outra",
		loadCampaignMembersAndInvites: async () => ({ members, invites: [] }),
	});
	render(
		<ToastProvider>
			<CampaignForm
				open
				campaign={selected}
				defaultTab="members"
				onOpenChange={() => {}}
			/>
		</ToastProvider>,
	);
	await screen.findByText("caio@example.org");
}

async function choose(name: string) {
	await act(async () => {
		fireEvent.click(screen.getByRole("combobox", label));
	});
	const option = await screen.findByRole("option", { name });
	expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([
		"Somente eu",
		"ana@example.org",
		"bruno@example.org",
	]);
	await act(async () => {
		fireEvent.mouseMove(option);
	});
	await act(async () => {
		fireEvent.click(option);
	});
	return within(await screen.findByRole("alertdialog"));
}

describe("Segundo mestre por campanha", () => {
	beforeEach(() => {
		vi.stubGlobal("matchMedia", () => ({
			matches: false,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		}));
		vi.mocked(useSecondGM).mockReturnValue(initial);
		vi.mocked(setSecondGM).mockResolvedValue(undefined);
	});
	afterEach(() => {
		cleanup();
		vi.clearAllMocks();
		vi.unstubAllGlobals();
	});

	it.each(["editor", "viewer"] as const)(
		"oculta a delegação para %s",
		async (role) => {
			await open(role);
			expect(screen.queryByRole("combobox", label)).toBeNull();
			expect(useSecondGM).not.toHaveBeenCalled();
		},
	);

	it.each([
		{ ready: false, error: false },
		{ ready: true, error: true },
	])("oculta a opção sem confirmação do servidor (%o)", async (state) => {
		vi.mocked(useSecondGM).mockReturnValue({ ...initial, ...state });
		await open();
		expect(useSecondGM).toHaveBeenCalledWith(campaign.id);
		expect(screen.queryByRole("combobox", label)).toBeNull();
	});

	it("explica os poderes e mantém o estado original ao cancelar", async () => {
		await open();
		const alert = await choose("ana@example.org");
		const copy = alert.getByText(/continua titular/).textContent;
		expect(copy).toContain("ana@example.org");
		expect(copy).toContain("camada secreta de Maré Baixa");
		expect(copy).toContain("névoa");
		fireEvent.click(alert.getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(screen.getByRole("combobox", label).textContent).toBe("Somente eu");
		expect(setSecondGM).not.toHaveBeenCalled();
	});

	it.each([
		[null, "ana@example.org", "Ativar acesso", "a"],
		["b", "ana@example.org", "Trocar segundo mestre", "a"],
		["b", "Somente eu", "Revogar acesso", null],
	] as const)(
		"confirma a transição de %s para %s só na mesa escolhida",
		async (userId, name, action, target) => {
			vi.mocked(useSecondGM).mockReturnValue({ ...initial, userId });
			await open();
			const alert = await choose(name);
			if (userId)
				expect(alert.getByText(/continua titular/).textContent).toContain(
					"bruno@example.org",
				);
			expect(setSecondGM).not.toHaveBeenCalled();
			await act(async () => {
				fireEvent.click(alert.getByRole("button", { name: action }));
			});
			expect(setSecondGM).toHaveBeenCalledExactlyOnceWith(campaign.id, target);
			expect(initial.refresh).toHaveBeenCalledOnce();
		},
	);

	it("fecha o pedido se a titularidade mudar antes da confirmação", async () => {
		await open();
		await choose("ana@example.org");
		await act(async () => {
			useRPGStore.setState({
				campaigns: [{ ...campaign, ownerId: "b", myRole: "editor" }],
			});
		});
		expect(screen.queryByRole("alertdialog")).toBeNull();
		expect(screen.queryByRole("combobox", label)).toBeNull();
		expect(setSecondGM).not.toHaveBeenCalled();
	});

	it("descarta uma confirmação desatualizada se o titular mudar o segundo mestre em outra aba", async () => {
		await open();
		await choose("ana@example.org");
		vi.mocked(useSecondGM).mockReturnValue({ ...initial, userId: "b" });
		await act(async () => {
			useRPGStore.setState({ campaigns: [campaign] });
		});
		expect(screen.queryByRole("alertdialog")).toBeNull();
		expect(screen.getByRole("combobox", label).textContent).toBe(
			"bruno@example.org",
		);
		expect(setSecondGM).not.toHaveBeenCalled();
	});

	it("não simula sucesso se a alteração falhar", async () => {
		vi.mocked(setSecondGM).mockRejectedValueOnce(
			new Error("permission denied"),
		);
		await open();
		const alert = await choose("ana@example.org");
		await act(async () => {
			fireEvent.click(alert.getByRole("button", { name: "Ativar acesso" }));
		});
		expect(alert.getByRole("alert").textContent).toContain(
			"Não foi possível atualizar",
		);
		expect(initial.refresh).not.toHaveBeenCalled();
	});
});
