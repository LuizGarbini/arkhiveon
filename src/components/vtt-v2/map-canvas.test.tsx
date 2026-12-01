// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { MapCanvas } from "./map-canvas";
import { makeEffect } from "./scene-preview";
import { makeMap } from "./studio-model";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("cancela quadros atrás do catálogo e retoma quando ele fecha", () => {
	const frames = new Map<number, FrameRequestCallback>();
	let nextId = 0;
	vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
		const id = ++nextId;
		frames.set(id, callback);
		return id;
	});
	vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
	class Observer {
		observe() {}
		disconnect() {}
	}
	vi.stubGlobal("ResizeObserver", Observer);
	vi.stubGlobal("IntersectionObserver", Observer);
	vi.stubGlobal("matchMedia", () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}));
	vi.stubGlobal(
		"Image",
		class {
			decode() {
				return new Promise<void>(() => {});
			}
		},
	);
	vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	const canvasPrototype: {
		getContext(contextId: "2d"): CanvasRenderingContext2D | null;
	} = HTMLCanvasElement.prototype;
	vi.spyOn(canvasPrototype, "getContext").mockReturnValue(
		{} as CanvasRenderingContext2D,
	);

	const map = {
		...makeMap("Mapa animado"),
		effects: [makeEffect("rain", [{ x: 0.2, y: 0.3 }])],
	};
	const props: ComponentProps<typeof MapCanvas> = {
		map,
		animate: true,
		player: false,
		selected: null,
		draft: [],
		showToken: false,
	};
	const paused = { suspended: true };
	const view = render(<MapCanvas {...props} />);
	expect(frames.size).toBe(1);
	view.rerender(<MapCanvas {...props} {...paused} />);
	expect(frames.size).toBe(0);
	view.rerender(<MapCanvas {...props} />);
	expect(frames.size).toBe(1);
});
