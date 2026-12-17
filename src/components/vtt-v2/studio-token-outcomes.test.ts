// @vitest-environment jsdom
import { Group, OrthographicCamera, type Vector3 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import { mountStudioTokenVitals } from "./studio-token-vitals";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const outcome = (next: Partial<ActiveTokenOutcome> = {}) => ({
	id: crypto.randomUUID(),
	tokenId: "orc",
	verdict: "failed" as const,
	started: performance.now(),
	...next,
});
function setup() {
	const host = document.createElement("div");
	Object.defineProperties(host, {
		clientWidth: { value: 375 },
		clientHeight: { value: 400 },
	});
	const repaint = vi.fn();
	const vitals = mountStudioTokenVitals(host, repaint);
	const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 20);
	camera.position.z = 8;
	const paint = (covered?: (point: Vector3) => boolean) =>
		vitals.layoutFeedback(camera, covered);
	return { host, vitals, paint, repaint, group: new Group() };
}

it("mostra vários alvos ao mesmo tempo, mesmo sem PV, e some no prazo", () => {
	const { host, vitals, paint, repaint, group } = setup();
	const other = new Group();
	other.position.x = 2;
	vitals.showOutcome("orc", group, outcome());
	vitals.showOutcome("ana", other, outcome({ verdict: "passed" }));
	paint();
	const labels = [...host.querySelectorAll("[data-outcome]")];
	expect(labels.map((label) => label.textContent)).toEqual([
		"Falhou",
		"Passou",
	]);
	expect(host.querySelector("[data-vtt-outcomes]")?.ariaHidden ?? "true").toBe(
		"true",
	);
	// A atualização de uma peça sem PV não apaga o resultado dela.
	vitals.update("orc", group, undefined, false);
	paint();
	expect(host.querySelectorAll("[data-outcome]")).toHaveLength(2);
	vi.advanceTimersByTime(2400);
	expect(host.querySelectorAll("[data-outcome]")).toHaveLength(0);
	expect(repaint).toHaveBeenCalled();
	vitals.dispose();
});

it("peça coberta, escondida ou removida perde o resultado e ele não volta", () => {
	const { host, vitals, paint, group } = setup();
	const count = () => host.querySelectorAll("[data-outcome]").length;
	vitals.showOutcome("orc", group, outcome());
	paint(() => true);
	expect(count()).toBe(0);
	paint();
	expect(count()).toBe(0);

	vitals.showOutcome("orc", group, outcome());
	group.visible = false;
	paint();
	expect(count()).toBe(0);
	group.visible = true;
	vitals.showOutcome("orc", group, outcome());
	paint();
	expect(count()).toBe(1);
	vitals.remove("orc");
	expect(count()).toBe(0);
	vitals.dispose();
	expect(host.querySelector("[data-vtt-outcomes]")).toBeNull();
});
