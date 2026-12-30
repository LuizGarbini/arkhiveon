// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const v2 = vi.hoisted(() => ({ access: vi.fn<() => boolean | null>() }));
vi.mock("@/lib/vtt/vtt-v2-access", () => ({
	useVttV2Access: (campaignId: string | null) =>
		campaignId ? v2.access() : false,
}));

import { VTTEmptyTable } from "./vtt-empty-table";

beforeEach(() => v2.access.mockReturnValue(true));
afterEach(cleanup);

it("com a Mesa V2 liberada, o mestre escolhe entre a aventura pronta e a própria cena", () => {
	const onCreateScene = vi.fn();
	render(
		<VTTEmptyTable campaignId="camp" isGM onCreateScene={onCreateScene} />,
	);
	expect(
		screen.getByRole("link", { name: /aventura pronta/ }).getAttribute("href"),
	).toBe("/vtt-v2.html?campanha=camp&abrir=aventuras");
	fireEvent.click(screen.getByRole("button", { name: /Criar primeira cena/ }));
	expect(onCreateScene).toHaveBeenCalledOnce();
});

it("o jogador só espera", () => {
	render(
		<VTTEmptyTable campaignId="camp" isGM={false} onCreateScene={vi.fn()} />,
	);
	expect(screen.getByText("Aguardando a cena do mestre")).toBeTruthy();
	expect(screen.queryByRole("button")).toBeNull();
	expect(screen.queryByRole("link")).toBeNull();
});

it.each([
	["sem a Mesa V2", false],
	["enquanto a liberação é verificada", null],
])("%s, o mestre só vê a criação da própria cena", (_caso, access) => {
	v2.access.mockReturnValue(access);
	const onCreateScene = vi.fn();
	render(
		<VTTEmptyTable campaignId="camp" isGM onCreateScene={onCreateScene} />,
	);
	expect(screen.queryByRole("link")).toBeNull();
	expect(screen.queryByText(/aventura pronta/)).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: /Criar primeira cena/ }));
	expect(onCreateScene).toHaveBeenCalledOnce();
});
