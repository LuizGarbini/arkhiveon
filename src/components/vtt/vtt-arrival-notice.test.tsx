// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTArrivalNotice } from "./vtt-arrival-notice";

const initial = useVTTStore.getState();
const scene = {
	id: "cais",
	fogEnabled: true,
	fogExploration: true,
} as VTTScene;
const hero = {
	id: "odila",
	sceneId: "cais",
	layer: "token",
	isHidden: false,
	characterId: "ficha",
} as VTTToken;

beforeEach(() => {
	useVTTStore.setState({
		...initial,
		isGM: false,
		tokens: [],
		wallsStatus: "ready",
		lightZonesStatus: "ready",
	});
});
afterEach(cleanup);

const button = () =>
	screen.queryByRole("button", { name: "Escolher personagem" });

test("explica a tela escura e abre a lista de personagens", () => {
	render(<VTTArrivalNotice scene={scene} />);
	const choose = button();
	if (!choose) throw new Error("aviso ausente");
	fireEvent.click(choose);
	expect(useVTTStore.getState().showRosterDrawer).toBe(true);
	expect(button()).toBeNull();
});

test("some quando alguém do grupo entra; peça em outra cena não conta", () => {
	useVTTStore.setState({ tokens: [{ ...hero, sceneId: "farol" }] });
	render(<VTTArrivalNotice scene={scene} />);
	expect(button()).not.toBeNull();
	act(() => useVTTStore.setState({ tokens: [hero] }));
	expect(button()).toBeNull();
});

test("não aparece para o mestre, com as paredes carregando ou sem exploração", () => {
	const { rerender } = render(
		<VTTArrivalNotice scene={{ ...scene, fogExploration: false }} />,
	);
	expect(button()).toBeNull();
	rerender(<VTTArrivalNotice scene={scene} />);
	act(() => useVTTStore.setState({ wallsStatus: "loading" }));
	expect(button()).toBeNull();
	act(() => useVTTStore.setState({ wallsStatus: "ready", isGM: true }));
	expect(button()).toBeNull();
});
