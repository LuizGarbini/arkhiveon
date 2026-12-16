// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { askAttack, attackAsked, suggestAttackTarget } from "./attack-target";
import { useCombatStore } from "./combat-store";
import type { VTTToken } from "./types";

const token = (id: string, x: number, over: Partial<VTTToken> = {}) =>
	({
		id,
		x,
		y: 0,
		sceneId: "s1",
		layer: "token",
		controlledBy: [],
		hpCurrent: 10,
		hpMax: 10,
		...over,
	}) as unknown as VTTToken;
const hero = token("hero", 0, { controlledBy: ["u1"] });
const ally = token("ally", 10, { controlledBy: ["u2"] });
const near = token("near", 50);
const far = token("far", 200);

afterEach(() =>
	useCombatStore.setState({ combatId: null, sceneId: null, combatants: [] }),
);

describe("alvo sugerido", () => {
	it("é o adversário de pé mais próximo, nunca o colega", () => {
		expect(suggestAttackTarget(hero, [hero, ally, far, near])).toBe("near");
		const down = token("near", 50, { hpCurrent: 0 });
		expect(suggestAttackTarget(hero, [down, far])).toBe("far");
		expect(suggestAttackTarget(hero, [hero, ally])).toBeNull();
	});
	it("mantém o último alvo enquanto ele estiver à vista", () => {
		expect(suggestAttackTarget(hero, [near, far], "far")).toBe("far");
		expect(suggestAttackTarget(hero, [near], "far")).toBe("near");
	});
	it("não revela peça escondida, salvo a que o mestre já escolheu", () => {
		const secret = token("secret", 10, { isHidden: true });
		const layer = token("layer", 20, { layer: "gm" });
		expect(suggestAttackTarget(hero, [secret, layer, far])).toBe("far");
		expect(suggestAttackTarget(hero, [secret, far], "secret")).toBe("secret");
	});
	it("no combate, só quem está na luta", () => {
		useCombatStore.setState({
			combatId: "c",
			sceneId: "s1",
			combatants: [{ tokenId: "far" }] as never,
		});
		expect(suggestAttackTarget(hero, [near, far])).toBe("far");
	});
	it("o pedido de abrir vale para uma peça só", () => {
		askAttack("hero");
		expect(attackAsked("hero")).toBe(true);
		expect(attackAsked("ally")).toBe(false);
	});
});
