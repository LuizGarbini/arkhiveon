// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GuideInvitation } from "./studio-guide";

afterEach(cleanup);

function open(table: { href: string; fromCampaign: boolean }, ready = true) {
	const actions = { onPlay: vi.fn(), onStart: vi.fn(), onDismiss: vi.fn() };
	render(<GuideInvitation {...actions} ready={ready} table={table} />);
	return actions;
}

it("quem veio da mesa pode jogar, montar ou voltar para ela", () => {
	const actions = open({ href: "/campaigns/camp/vtt", fromCampaign: true });
	fireEvent.click(
		screen.getByRole("button", { name: /Jogar uma demonstração/ }),
	);
	fireEvent.click(screen.getByRole("button", { name: /Montar minha mesa/ }));
	expect(actions.onPlay).toHaveBeenCalledOnce();
	expect(actions.onStart).toHaveBeenCalledOnce();
	expect(
		screen
			.getByRole("link", { name: /Voltar à mesa atual/ })
			.getAttribute("href"),
	).toBe("/campaigns/camp/vtt");
});

it("sem campanha, o terceiro caminho leva ao painel; a demonstração não espera os mapas", () => {
	open({ href: "/dashboard", fromCampaign: false }, false);
	expect(
		screen
			.getByRole("link", { name: /Ir às minhas mesas/ })
			.getAttribute("href"),
	).toBe("/dashboard");
	expect(
		screen.getByRole<HTMLButtonElement>("button", {
			name: /Jogar uma demonstração/,
		}).disabled,
	).toBe(false);
	expect(
		screen.getByRole<HTMLButtonElement>("button", {
			name: /Montar minha mesa/,
		}).disabled,
	).toBe(true);
});
