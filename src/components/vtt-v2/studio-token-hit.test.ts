import { Group, InstancedMesh, Mesh } from "three";
import { describe, expect, it, vi } from "vitest";
import { mountStudioTokenHit, STUDIO_TOKEN_HIT_MS } from "./studio-token-hit";

function encounter() {
	const attacker = new Group();
	attacker.position.set(0, 0, -2);
	const target = new Group();
	const body = new Group();
	body.name = "token-body";
	target.add(body);
	return { attacker, target, body, effects: mountStudioTokenHit() };
}

describe("impacto da jogada na miniatura 3D", () => {
	it("orienta o acerto pelo atacante sem mover a miniatura antes do dano", () => {
		const { attacker, target, body, effects } = encounter();
		effects.strike("target", target, 0, {
			outcome: "hit",
			attacker,
			canShow: () => true,
		});
		const impact = target.getObjectByName("token-hit");
		expect(impact?.rotation.y).toBeCloseTo(Math.PI / 2);
		expect(body.position.length()).toBe(0);
		expect(effects.animating).toBe(true);
		effects.tick(STUDIO_TOKEN_HIT_MS);
		expect(impact?.parent).toBeNull();
		expect(effects.animating).toBe(false);

		effects.strike("target", target, 300);
		expect(body.position.length()).toBeGreaterThan(0);
		effects.dispose();
		expect(body.position.length()).toBe(0);
	});

	it("faz um erro passar de lado sem faíscas de contato", () => {
		const { attacker, target, body, effects } = encounter();
		effects.strike("target", target, 0, {
			outcome: "miss",
			attacker,
			canShow: () => true,
		});
		const impact = target.getObjectByName("token-hit");
		const arc = impact?.children.find(
			(child) => child instanceof Mesh && !(child instanceof InstancedMesh),
		);
		const sparks = impact?.children.find(
			(child) => child instanceof InstancedMesh,
		);
		expect(arc?.position.z).toBeGreaterThan(0.5);
		expect(sparks?.count).toBe(0);
		const initialX = arc?.position.x ?? 0;
		effects.tick(STUDIO_TOKEN_HIT_MS / 2);
		expect(arc?.position.x).toBeLessThan(initialX);
		expect(body.position.length()).toBe(0);
		effects.dispose();
	});

	it("destaca o crítico com um arco maior pelo mesmo tempo do acerto comum", () => {
		const { attacker, target, effects } = encounter();
		const options = { attacker, canShow: () => true };
		effects.strike("target", target, 0, { ...options, outcome: "hit" });
		const regular = target.getObjectByName("token-hit");
		const regularSize = regular?.children[0].scale.x ?? 0;
		effects.strike("target", target, 0, { ...options, outcome: "critical" });
		const critical = target.getObjectByName("token-hit");
		expect(critical?.children[0].scale.x).toBeGreaterThan(regularSize);
		expect(regular?.parent).toBeNull();
		effects.tick(STUDIO_TOKEN_HIT_MS - 1);
		expect(critical?.parent).toBe(target);
		effects.tick(STUDIO_TOKEN_HIT_MS);
		expect(critical?.parent).toBeNull();
		effects.dispose();
	});

	it("omite o efeito fora da visão e remove um crítico quando a visibilidade muda", () => {
		const { attacker, target, effects } = encounter();
		let visible = false;
		const options = {
			outcome: "critical",
			attacker,
			canShow: () => visible,
		} as const;
		effects.strike("target", target, 0, options);
		expect(target.getObjectByName("token-hit")).toBeUndefined();
		visible = true;
		effects.strike("target", target, 0, options);
		expect(target.getObjectByName("token-hit")).toBeDefined();
		visible = false;
		effects.tick(20);
		expect(target.getObjectByName("token-hit")).toBeUndefined();
		expect(effects.animating).toBe(false);
		effects.dispose();
	});
});

it("reutiliza os rastros, encerra a reação anterior e descarta cada malha uma vez", () => {
	const { attacker, target, effects } = encounter();
	const react = vi.fn();
	const disposals = new Map();
	for (const outcome of ["hit", "hit", "critical", "miss", "damage"] as const) {
		react.mockClear();
		effects.strike(
			"target",
			target,
			0,
			outcome === "damage"
				? undefined
				: { attacker, outcome, canShow: () => true, react },
		);
		if (outcome !== "hit" || disposals.size > 0)
			expect(react).toHaveBeenCalledWith(1, Math.PI / 2);
		const arc = target.getObjectByName("token-hit")?.children[0];
		if (!(arc instanceof Mesh)) throw new Error("Rastro ausente");
		expect(arc.material.vertexColors).toBe(true);
		expect(arc.material.forceSinglePass).toBe(true);
		if (!disposals.has(arc.geometry))
			disposals.set(arc.geometry, vi.spyOn(arc.geometry, "dispose"));
		effects.tick(46);
	}
	expect(disposals.size).toBe(3);
	effects.dispose();
	for (const spy of disposals.values()) expect(spy).toHaveBeenCalledTimes(1);
});
