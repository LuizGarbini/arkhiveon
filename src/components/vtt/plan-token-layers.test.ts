import { Container } from "pixi.js";
import { expect, it } from "vitest";
import { stackPlanTokens } from "./plan-token-layers";

it("sobe as peças acima do véu para o mestre e devolve para baixo da névoa do jogador", () => {
	const world = new Container();
	const [grid, tokens, spell, fog, veil, explored, ghost] = Array.from(
		{ length: 7 },
		() => world.addChild(new Container()),
	);
	const order = () => world.children.slice();
	const anchors = { fog, staffTop: explored };
	const player = order();
	stackPlanTokens(world, [tokens, spell, null], anchors, false);
	expect(order()).toEqual(player);
	stackPlanTokens(world, [tokens, spell, null], anchors, true);
	const staff = [grid, fog, veil, explored, tokens, spell, ghost];
	expect(order()).toEqual(staff);
	stackPlanTokens(world, [tokens, spell, null], anchors, true);
	expect(order()).toEqual(staff);
	stackPlanTokens(world, [tokens, spell, null], anchors, false);
	expect(order()).toEqual(player);
});
