// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useStudioGraphics } from "@/lib/vtt/studio-graphics";
import { VTTGraphicsMenu } from "./vtt-graphics-menu";

afterEach(() => {
	cleanup();
	useStudioGraphics.getState().setMode("auto");
	localStorage.clear();
});

it("abre o menu, aplica o perfil escolhido e guarda a preferência no navegador", async () => {
	render(<VTTGraphicsMenu />);
	const trigger = screen.getByRole("button", { name: "Qualidade gráfica 3D" });
	fireEvent.click(trigger);
	const light = await screen.findByRole("menuitemradio", { name: "Leve" });
	fireEvent.click(light);

	expect(useStudioGraphics.getState().mode).toBe("light");
	expect(localStorage.getItem("arkhiveon:vtt-3d-graphics")).toBe("light");
	expect(trigger.title).toContain("Leve");
});
