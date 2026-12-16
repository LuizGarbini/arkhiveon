// @vitest-environment jsdom
import {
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
import { useRollStore } from "@/lib/vtt/roll-store";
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
