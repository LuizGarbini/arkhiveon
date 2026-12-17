// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useStudioGraphics } from "@/lib/vtt/studio-graphics";
import { VTTGraphicsMenu } from "./vtt-graphics-menu";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	useStudioGraphics.getState().setActionCamera(false);
	useStudioGraphics.getState().setMode("auto");
	localStorage.clear();
});

it("abre o menu, aplica o perfil escolhido e guarda a preferência no navegador", async () => {
	render(<VTTGraphicsMenu />);
	const trigger = screen.getByRole("button", { name: "Opções da vista 3D" });
	fireEvent.click(trigger);
	const light = await screen.findByRole("menuitemradio", { name: "Leve" });
	fireEvent.click(light);

	expect(useStudioGraphics.getState().mode).toBe("light");
	expect(localStorage.getItem("arkhiveon:vtt-3d-graphics")).toBe("light");
	expect(trigger.title).toContain("Leve");
});

it("ativa a câmera de ação neste navegador sem alterar o perfil nem os pings", async () => {
	const onChange = vi.fn();
	useStudioGraphics.getState().setMode("high");
	render(<VTTGraphicsMenu cameraPings={{ follow: true, onChange }} />);
	fireEvent.click(screen.getByRole("button", { name: "Opções da vista 3D" }));
	const camera = await screen.findByRole("menuitemcheckbox", {
		name: "Câmera de ação",
		description: /Seguir turnos.*volta à vista anterior/,
		checked: false,
	});
	fireEvent.click(camera);
	expect(camera.getAttribute("aria-checked")).toBe("true");
	expect(useStudioGraphics.getState().actionCamera).toBe(true);
	expect(onChange).not.toHaveBeenCalled();

	vi.resetModules();
	const restored = await import("@/lib/vtt/studio-graphics");
	expect(restored.useStudioGraphics.getState().actionCamera).toBe(true);
	expect(restored.useStudioGraphics.getState().mode).toBe("high");

	fireEvent.click(camera);
	expect(camera.getAttribute("aria-checked")).toBe("false");
	expect(localStorage.getItem("arkhiveon:vtt-3d-action-camera")).toBe("0");
});

it("permite ativar a câmera na sessão quando o navegador bloqueia o armazenamento", async () => {
	vi.stubGlobal("localStorage", {
		getItem() {
			throw new Error("Leitura bloqueada");
		},
		setItem() {
			throw new Error("Gravação bloqueada");
		},
	});
	vi.resetModules();
	const { useStudioGraphics: store } = await import(
		"@/lib/vtt/studio-graphics"
	);
	expect(store.getState().actionCamera).toBe(false);
	store.getState().setActionCamera(true);
	expect(store.getState().actionCamera).toBe(true);
});
