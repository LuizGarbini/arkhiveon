// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useVTTCombatAudio } from "@/lib/vtt/combat-audio";
import { useVTTOpeningAudio } from "@/lib/vtt/opening-audio";
import { VTTAmbienceControl } from "./vtt-ambience";

const audio = vi.hoisted(() => ({
	unlock: vi.fn(async () => {}),
	play: vi.fn(async (_preset: string) => true),
	stop: vi.fn(),
	setVolume: vi.fn(),
	dispose: vi.fn(),
}));
vi.mock("@/lib/vtt/ambience-audio", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/ambience-audio")>()),
	createAmbiencePlayer: () => audio,
}));

beforeEach(() => {
	vi.clearAllMocks();
	vi.stubGlobal("AudioContext", class {});
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

it("acompanha a publicação após um gesto e mantém a escolha pessoal independente", async () => {
	const rain = { id: "city", name: "Cidade", ambiencePreset: "rain" } as const;
	const harbor = {
		id: "harbor",
		name: "Porto",
		ambiencePreset: "shore",
	} as const;
	const crypt = {
		id: "crypt",
		name: "Cripta",
		ambiencePreset: "crypt",
	} as const;
	const quiet = { id: "quiet", name: "Sala", ambiencePreset: null };
	const props = { campaignId: "campaign" };
	const view = render(<VTTAmbienceControl {...props} liveScene={rain} />);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	expect(audio.play).not.toHaveBeenCalled();

	fireEvent.click(
		await screen.findByRole("button", { name: /Acompanhar som da mesa/ }),
	);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("rain"));
	expect(audio.unlock).toHaveBeenCalledOnce();
	view.rerender(<VTTAmbienceControl {...props} liveScene={harbor} />);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("shore"));
	view.rerender(<VTTAmbienceControl {...props} liveScene={crypt} />);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("crypt"));
	expect(
		screen.getByRole("button", { name: /Acompanhar som da mesa/ }).textContent,
	).toContain("Cripta com sino");
	view.rerender(<VTTAmbienceControl {...props} liveScene={quiet} />);
	expect(audio.stop).toHaveBeenCalledOnce();

	fireEvent.click(screen.getByRole("button", { name: /^Lareira/ }));
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("hearth"));
	view.rerender(<VTTAmbienceControl {...props} liveScene={rain} />);
	expect(audio.play.mock.calls).toEqual([
		["rain"],
		["shore"],
		["crypt"],
		["hearth"],
	]);
	fireEvent.click(
		screen.getByRole("button", { name: "Desligar som ambiente" }),
	);
	expect(audio.stop).toHaveBeenCalledTimes(2);
});

it("troca só o áudio de quem acompanha a mesa e volta ao som da cena depois do combate", async () => {
	const scene = {
		id: "crypt",
		name: "Cripta",
		ambiencePreset: "crypt",
		combatAmbiencePreset: "tension",
	} as const;
	const view = render(<VTTAmbienceControl liveScene={scene} />);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	fireEvent.click(
		await screen.findByRole("button", { name: /Acompanhar som da mesa/ }),
	);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("crypt"));
	view.rerender(
		<VTTAmbienceControl liveScene={{ ...scene, combatActive: true }} />,
	);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("tension"));
	expect(
		screen.getByRole("button", { name: /Acompanhar som da mesa/ }).textContent,
	).toContain("Em combate");
	view.rerender(<VTTAmbienceControl liveScene={scene} />);
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("crypt"));
	fireEvent.click(screen.getByRole("button", { name: /^Lareira/ }));
	await waitFor(() => expect(audio.play).toHaveBeenLastCalledWith("hearth"));
	view.rerender(
		<VTTAmbienceControl liveScene={{ ...scene, combatActive: true }} />,
	);
	expect(audio.play.mock.calls).toEqual([
		["crypt"],
		["tension"],
		["crypt"],
		["hearth"],
	]);
});

it("o mestre configura a cena selecionada e pode repetir depois de uma falha", async () => {
	const editingScene = { id: "cave", name: "Ossuário", ambiencePreset: null };
	const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
	render(
		<VTTAmbienceControl
			campaignId="campaign"
			canEditJam
			editingScene={editingScene}
			onSaveScene={save}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	fireEvent.click(await screen.findByLabelText("Som compartilhado"));
	const cave = await screen.findByRole("option", { name: "Gruta" });
	await act(async () => fireEvent.mouseMove(cave));
	await act(async () => fireEvent.click(cave));
	expect(screen.getByLabelText("Som compartilhado").textContent).toContain(
		"Gruta",
	);
	fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
	expect((await screen.findByRole("alert")).textContent).toMatch(
		/Não foi possível salvar o som da cena/,
	);
	await act(async () =>
		fireEvent.click(screen.getByRole("button", { name: "Salvar" })),
	);
	expect(save.mock.calls).toEqual([
		["cave", { ambiencePreset: "cave" }],
		["cave", { ambiencePreset: "cave" }],
	]);
	expect(audio.play).not.toHaveBeenCalled();
});

it("não oferece a configuração compartilhada a um jogador", async () => {
	const scene = { id: "scene", name: "Cais", ambiencePreset: "shore" } as const;
	render(
		<VTTAmbienceControl
			campaignId="campaign"
			liveScene={scene}
			editingScene={scene}
			onSaveScene={vi.fn()}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	expect(
		await screen.findByRole("button", { name: /Acompanhar som da mesa/ }),
	).toBeTruthy();
	expect(screen.queryByLabelText("Som compartilhado")).toBeNull();
});

it("ativa e desativa os efeitos 3D sem ligar o som ambiente", async () => {
	useVTTCombatAudio.setState({ enabled: false });
	render(<VTTAmbienceControl combatEffects />);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	const effects = await screen.findByRole("button", {
		name: "Efeitos do combate 3D",
	});
	expect(effects.getAttribute("aria-pressed")).toBe("false");
	fireEvent.click(effects);
	expect(effects.getAttribute("aria-pressed")).toBe("true");
	expect(audio.play).not.toHaveBeenCalled();
	fireEvent.click(effects);
	expect(effects.getAttribute("aria-pressed")).toBe("false");
});

it("mantém os sons de portas independentes do ambiente e do combate", async () => {
	useVTTCombatAudio.setState({ enabled: false });
	useVTTOpeningAudio.setState({ enabled: false });
	render(<VTTAmbienceControl combatEffects />);
	fireEvent.click(screen.getByRole("button", { name: "Som ambiente" }));
	const opening = await screen.findByRole("button", {
		name: "Sons de portas e janelas",
	});
	expect(opening.getAttribute("aria-pressed")).toBe("false");
	fireEvent.click(opening);
	expect(opening.getAttribute("aria-pressed")).toBe("true");
	expect(useVTTCombatAudio.getState().enabled).toBe(false);
	expect(audio.play).not.toHaveBeenCalled();
	fireEvent.click(opening);
	expect(opening.getAttribute("aria-pressed")).toBe("false");
});
