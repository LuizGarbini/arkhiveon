// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { VTTPlayerCard } from "./vtt-player-card";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const player: StudioToken = {
	id: "hero",
	name: "Elara",
	point: { x: 10, y: 30 },
};

it("localiza a miniatura e abre a ficha em ações separadas sem inventar PV", () => {
	const onLocate = vi.fn();
	const onSheet = vi.fn();
	render(
		<VTTPlayerCard token={player} onLocate={onLocate} onSheet={onSheet} />,
	);
	expect(screen.getByText("EL")).toBeTruthy();
	expect(screen.queryByText(/PV/)).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Localizar Elara" }));
	expect(onLocate).toHaveBeenCalledTimes(1);
	expect(onSheet).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Abrir ficha de Elara" }));
	expect(onLocate).toHaveBeenCalledTimes(1);
	expect(onSheet).toHaveBeenCalledTimes(1);
});

it("atualiza a vida, preserva 0 PV e respeita o máximo privado da ficha vinculada", () => {
	const props = { onLocate: vi.fn(), onSheet: vi.fn() };
	const vitals = { current: 14, max: 38, temporary: 7 };
	const { rerender } = render(
		<VTTPlayerCard {...props} token={{ ...player, vitals }} />,
	);
	const locate = screen.getByRole("button", { name: "Localizar Elara" });
	expect(locate.textContent).toContain("14 / 38");
	expect(locate.getAttribute("aria-description")).toContain("7 PV temporários");
	rerender(
		<VTTPlayerCard
			{...props}
			token={{
				...player,
				vitals: { ...vitals, current: 0, temporary: 0, fromSheet: true },
			}}
		/>,
	);
	expect(locate.textContent).toContain("PV 0");
	expect(locate.textContent).not.toMatch(/38|temp/);
	expect(locate.getAttribute("aria-description")).toBe("0 PV");
	rerender(
		<VTTPlayerCard
			{...props}
			token={{ ...player, vitals: { ...vitals, max: 0 } }}
		/>,
	);
	expect(locate.textContent).not.toContain("PV");
	expect(locate.getAttribute("aria-description")).toBeNull();
});

it("usa o retrato da ficha e volta à figura quando a imagem fica indisponível", () => {
	vi.stubGlobal(
		"Image",
		class {
			onload?: () => void;
			onerror?: () => void;
			set src(url: string) {
				if (url === "/elara.png") this.onload?.();
				else this.onerror?.();
			}
		},
	);
	const props = { onLocate: vi.fn(), onSheet: vi.fn() };
	const token = {
		...player,
		identityPortrait: "/elara.png",
		figure: "scout" as const,
	};
	const { rerender } = render(<VTTPlayerCard {...props} token={token} />);
	const locate = screen.getByRole("button", { name: "Localizar Elara" });
	expect(locate.querySelector("img")?.getAttribute("src")).toBe("/elara.png");
	rerender(
		<VTTPlayerCard
			{...props}
			token={{ ...token, identityPortrait: "/erro.png" }}
		/>,
	);
	expect(locate.querySelector("img")).toBeNull();
	expect(
		locate
			.querySelector("[data-slot=avatar-fallback] span")
			?.getAttribute("style"),
	).toContain("background-position");
});
