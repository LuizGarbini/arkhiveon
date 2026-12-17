// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VTTEmptyTable } from "./vtt-empty-table";

afterEach(cleanup);

it("o mestre escolhe entre a aventura pronta e a própria cena", () => {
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
