// @vitest-environment jsdom
import { Vector3 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountStudioTokenMiniatures } from "./studio-token-miniature";

let models: ReturnType<typeof mountStudioTokenMiniatures>;

beforeEach(() => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	models = mountStudioTokenMiniatures(document.createElement("div"));
});
afterEach(() => {
	models.dispose();
	vi.restoreAllMocks();
});

it.each(["scout", "guard", "mystic", "traveler"] as const)(
	"articula %s em três gestos distintos e recupera a pose inicial",
	(figure) => {
		const piece = models.create("actor", figure);
		const { body, bones, group } = piece;
		const initial = bones.map((b) => b.quaternion.clone());
		const stances = new Set<string>();
		const facing = body.rotation.y;
		for (const projectile of [undefined, true, "spell"] as const) {
			models.setAttackPose(piece, facing, 1, 0, projectile);
			expect(bones[5].rotation.x).toBeLessThan(0);
			models.setAttackPose(piece, facing, 0, 1, projectile);
			expect(bones[5].rotation.x).toBeGreaterThan(0);
			stances.add(
				JSON.stringify(bones.slice(3).map((b) => b.quaternion.toArray())),
			);
			expect(group.position.length()).toBe(0);
			expect(body.rotation.x).toBe(0);
			models.setAttackPose(piece, facing, 0, 0);
			for (const [i, bone] of bones.entries())
				expect(bone.quaternion.angleTo(initial[i])).toBeCloseTo(0);
		}
		expect(stances.size).toBe(3);
	},
);

it.each([0, Math.PI / 2, -Math.PI / 3, Math.PI])(
	"reage na direção do impacto com orientação de %f radianos sem deslocar os pés",
	(facing) => {
		const piece = models.create("defender", "guard");
		const { body, group } = piece;
		group.position.set(3, 0, 2);
		body.rotation.y = facing;
		const pos = body.geometry.getAttribute("position");
		let helmet = 0;
		let foot = 0;
		for (let i = 1; i < pos.count; i++) {
			if (pos.getY(i) > pos.getY(helmet)) helmet = i;
			if (pos.getY(i) < pos.getY(foot)) foot = i;
		}
		function point(index: number) {
			group.updateMatrixWorld(true);
			return body
				.getVertexPosition(index, new Vector3())
				.applyMatrix4(body.matrixWorld);
		}
		const rest = point(helmet);
		const ground = point(foot);
		const angle = 0.61;
		const away = new Vector3(-Math.cos(angle), 0, Math.sin(angle));
		const evade = new Vector3(-Math.sin(angle), 0, -Math.cos(angle));
		models.setReactionPose(piece, "hit", angle, 0.19);
		const normal = point(helmet).sub(rest).dot(away);
		expect(normal).toBeGreaterThan(0.06);
		models.setReactionPose(piece, "critical", angle, 0.19);
		expect(point(helmet).sub(rest).dot(away)).toBeGreaterThan(normal * 1.5);
		models.setReactionPose(piece, "miss", angle, 0.28);
		expect(point(helmet).sub(rest).dot(evade)).toBeGreaterThan(0.13);
		expect(point(foot).distanceTo(ground)).toBeCloseTo(0);
		expect(body.rotation.y).toBe(facing);
		models.setReactionPose(piece, "miss", angle, 1);
		expect(point(helmet).distanceTo(rest)).toBeCloseTo(0);
	},
);

it("a reação se soma à passada e cede à queda ou à troca por retrato", () => {
	const piece = models.create("target");
	models.setTravelPose(piece, 85, 0.5, true);
	const step = piece.bones.map((b) => b.quaternion.clone());
	models.setReactionPose(piece, "critical", 0, 0.19);
	expect(piece.reaction.rotation.z).toBeGreaterThan(0.4);
	for (const [i, bone] of piece.bones.entries())
		expect(bone.quaternion.angleTo(step[i])).toBeCloseTo(0);
	models.setProne(piece, true, undefined, 0, true);
	models.setReactionPose(piece, "critical", 0, 0.19);
	expect(piece.reaction.quaternion.w).toBe(1);
	models.setProne(piece, false, undefined, 100, false);
	piece.body.visible = false;
	models.setReactionPose(piece, "hit", 0, 0.19);
	expect(piece.reaction.quaternion.w).toBe(1);
});
