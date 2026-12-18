// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const members = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vtt/feed-sync", () => ({ refreshFeedMembers: members }));

import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTAdventureReady } from "./vtt-adventure-ready";

afterEach(cleanup);

const show = () =>
	render(
		<VTTAdventureReady
			adventure={{ sceneId: "cais", sceneName: "Cais", guideSaved: false }}
			startMinimized
			onChange={vi.fn()}
			onOpenGuide={vi.fn()}
			onInvite={vi.fn()}
			onOpenCharacters={vi.fn()}
			onOpenCast={vi.fn()}
			onPublish={vi.fn()}
			onClose={vi.fn()}
		/>,
	);

it("quem aceitou o convite aparece ao reabrir a lista", async () => {
	useRPGStore.setState({ activeCampaignId: "mesa" });
	useRollStore.setState({ members: [] });
	members.mockImplementation(async () => {
		useRollStore.setState({
			members: [{ userId: "lia", role: "viewer", handle: "lia" }],
		});
	});
	show();
	fireEvent.click(screen.getByRole("button", { name: /Pronto para jogar/ }));
	await waitFor(() => screen.getByText("1 jogador na campanha."));
	expect(members).toHaveBeenCalledWith("mesa");
});

it("com outra cena aberta, não afirma que o grupo está fora do cais", () => {
	useVTTStore.setState({ activeSceneId: "torre", tokens: [] });
	show();
	fireEvent.click(screen.getByRole("button", { name: /Pronto para jogar/ }));
	expect(screen.queryByText(/O grupo ainda não está na cena/)).toBeNull();
});

it("não dá o grupo por pronto enquanto falta a peça de um jogador", () => {
	useRPGStore.setState({
		activeCampaignId: "mesa",
		characters: [
			{ id: "odila", characterName: "Odila", createdBy: "otto" },
			{ id: "marta", characterName: "Marta", createdBy: "mestra" },
		] as Character[],
	});
	useRollStore.setState({
		members: [
			{ userId: "mestra", role: "owner", handle: "mestra" },
			{ userId: "otto", role: "viewer", handle: "otto" },
		],
	});
	const piece = (id: string) =>
		({
			id,
			name: id,
			sceneId: "cais",
			characterId: id,
			layer: "token",
		}) as VTTToken;
	useVTTStore.setState({
		activeSceneId: "cais",
		scenes: [],
		tokens: [piece("marta")],
	});
	const onOpenCharacters = vi.fn();
	const list = (
		<VTTAdventureReady
			adventure={{
				sceneId: "cais",
				sceneName: "Cais",
				guideSaved: false,
				castChecked: true,
			}}
			onChange={vi.fn()}
			onOpenGuide={vi.fn()}
			onInvite={vi.fn()}
			onOpenCharacters={onOpenCharacters}
			onOpenCast={vi.fn()}
			onPublish={vi.fn()}
			onClose={vi.fn()}
		/>
	);
	render(list);
	const step = screen.getByRole("button", { name: /Conferir quem aparece/ });
	expect(step.textContent).toContain("Falta Odila, de otto");
	expect(step.textContent).not.toContain("(feito)");
	fireEvent.click(step);
	expect(onOpenCharacters).toHaveBeenCalledOnce();
	cleanup();
	act(() => useVTTStore.setState({ tokens: [piece("marta"), piece("odila")] }));
	render(list);
	expect(
		screen.getByRole("button", { name: /Conferir quem aparece/ }).textContent,
	).toContain("(feito)");
	cleanup();
	// A cena foi excluída: a lista não sobra na tela.
	act(() => useVTTStore.setState({ scenes: [{ id: "torre" }] as VTTScene[] }));
	render(list);
	expect(screen.queryByText(/Pronto para jogar/)).toBeNull();
	act(() => useVTTStore.setState({ scenes: [], tokens: [] }));
});
