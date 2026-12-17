// @vitest-environment jsdom
import { OrthographicCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import type { ActivePing } from "@/lib/vtt/ping-queue";
import { mountStudioPings } from "./studio-pings";

it("acompanha a projeção da mesa, oculta alvos indisponíveis e expira sem renderizar", () => {
	vi.useFakeTimers();
	vi.setSystemTime(10_000);
	const host = document.createElement("div");
	const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
	camera.position.z = 2;
	camera.updateMatrixWorld();
	let target: Vector3 | null = new Vector3();
	const overlay = mountStudioPings(host, camera, () => target?.clone() ?? null);
	const ping: ActivePing = {
		id: "ping",
		kind: "highlight",
		tokenId: "hero",
		userId: "gm",
		userName: "Ana",
		color: "",
		x: 0,
		y: 0,
		timestamp: Date.now(),
	};
	try {
		overlay.update([ping]);
		overlay.paint();
		const marker = host.querySelector<HTMLElement>("[aria-hidden] > div");
		expect(marker?.textContent).toBe("Destacar · Ana");
		expect(marker?.style.left).toBe("50%");

		target.x = 0.5;
		overlay.paint();
		expect(marker?.style.left).toBe("75%");

		target.x = 2;
		overlay.paint();
		expect(marker?.style.display).toBe("none");

		target = null;
		overlay.paint();
		expect(marker?.style.display).toBe("none");
		vi.advanceTimersByTime(4_500);
		expect(host.textContent).toBe("");
	} finally {
		overlay.dispose();
		vi.useRealTimers();
	}
	expect(host.childElementCount).toBe(0);
});
