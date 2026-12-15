// @vitest-environment jsdom
import { Vector3 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLOAK_JOINT, SOLE_HEIGHT } from "./studio-figure-rig";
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

it.each(["wolf", "drake", "spider"] as const)(
	"articula o corpo de %s e lança magia pela boca mesmo após troca com zoom e rotação",
	(figure) => {
		const actor = models.create("teste", "guard");
		actor.group.position.set(9, 3, -12);
		actor.group.scale.setScalar(2.5);
		actor.body.rotation.y = 1.42;
		models.setAttackPose(actor, 1.42, 1, 0);
		actor.group.updateMatrixWorld(true);
		expect(models.setFigure(actor, figure)).toBe(true);
		const { body, bones } = actor;
		const original = actor.group.position.clone();
		const other = models.create("outra", figure);
		expect(other.body.geometry).toBe(body.geometry);
		expect(other.body.skeleton).not.toBe(body.skeleton);
		expect(body.bindMatrix.equals(other.body.bindMatrix)).toBe(true);
		actor.group.updateMatrixWorld(true);
		const position = body.geometry.getAttribute("position");
		const sample = new Vector3();
		const current = new Vector3();
		let delta = 0;
		const used = new Set<number>();
		const joints = body.geometry.getAttribute("skinIndex");
		for (let i = 0; i < position.count; i++) {
			used.add(joints.getX(i));
			sample.fromBufferAttribute(position, i);
			body.getVertexPosition(i, current);
			delta = Math.max(delta, current.distanceTo(sample));
		}
		expect(used.size).toBe(6);
		expect(delta).toBeLessThan(0.00001);
		const start = models.castPoint(actor, new Vector3());
		const rest = body.worldToLocal(start.clone());
		expect(rest.z).toBeGreaterThan(0.3);
		models.setTravelPose(actor, 85, 0.5, true);
		expect(bones[1].quaternion.angleTo(bones[2].quaternion)).toBeGreaterThan(
			0.1,
		);
		expect(bones[3].quaternion.angleTo(bones[4].quaternion)).toBeGreaterThan(
			0.1,
		);
		models.setAttackPose(actor, 1.42, 1, 0, "spell");
		const charge = models.castPoint(actor, new Vector3());
		expect(charge.y).toBeGreaterThan(start.y);
		models.setAttackPose(actor, 1.42, 0, 1, "spell");
		const cast = models.castPoint(actor, new Vector3());
		expect(cast.distanceTo(charge)).toBeGreaterThan(0.08);
		models.setAttackPose(actor, 1.42, 0, 0, "spell");
		expect(
			models.castPoint(actor, new Vector3()).distanceTo(start),
		).toBeCloseTo(0);
		expect(actor.group.position.equals(original)).toBe(true);
		expect(
			other.bones.every(
				(b) => b.rotation.x === 0 && b.rotation.y === 0 && b.rotation.z === 0,
			),
		).toBe(true);
		models.setFigure(actor, "scout");
		expect(actor.bones[3].parent).toBe(actor.bones[5]);
		expect(actor.rig).toBeNull();
		expect(
			body.worldToLocal(models.castPoint(actor, new Vector3())).z,
		).toBeCloseTo(0.095);
	},
);

it.each(["guard", "scout", "traveler", "mystic"] as const)(
	"move a bainha de %s sem soltar o fecho ou a peça do tabuleiro",
	(figure) => {
		const piece = models.create("hero", figure);
		const { body, group, bones } = piece;
		const joints = body.geometry.getAttribute("skinIndex");
		const positions = body.geometry.getAttribute("position");
		const cloak = Array.from({ length: positions.count }, (_, i) => i).filter(
			(i) => joints.getX(i) === CLOAK_JOINT,
		);
		const hem = cloak.reduce((a, b) =>
			positions.getY(a) < positions.getY(b) ? a : b,
		);
		const collar = cloak.reduce((a, b) =>
			positions.getY(a) > positions.getY(b) ? a : b,
		);
		function vertex(i: number) {
			group.updateMatrixWorld(true);
			return body.getVertexPosition(i, new Vector3());
		}
		const initial = vertex(hem);
		const clasp = vertex(collar);
		models.setTravelPose(piece, 85, 0.5, true);
		const away = vertex(hem);
		expect(away.z).toBeLessThan(initial.z - 0.013);
		const angle = bones[CLOAK_JOINT].rotation.clone();
		bones[CLOAK_JOINT].rotation.set(0, 0, 0);
		const pinned = vertex(collar);
		bones[CLOAK_JOINT].rotation.copy(angle);
		expect(vertex(collar).distanceTo(pinned)).toBeLessThan(0.00001);
		models.setTravelPose(piece, 170, 1, true);
		expect(vertex(hem).distanceTo(initial)).toBeLessThan(0.00001);
		models.setAttackPose(piece, 0, 0, 1, "spell");
		expect(vertex(hem).z).toBeLessThan(initial.z - 0.013);
		models.setAttackPose(piece, 0, 0, 0, "spell");
		expect(vertex(collar).distanceTo(clasp)).toBeLessThan(0.00001);
		expect(group.position.length()).toBe(0);
		expect(models.animating).toBe(false);
	},
);
it.each(["guard", "scout", "traveler"] as const)(
	"assenta pelo menos uma bota de %s a cada passo",
	(figure) => {
		const piece = models.create("hero", figure);
		const { body, group } = piece;
		const joints = body.geometry.getAttribute("skinIndex");
		const positions = body.geometry.getAttribute("position");
		const sole = Array.from({ length: positions.count }, (_, i) => i).filter(
			(i) =>
				(joints.getX(i) === 1 || joints.getX(i) === 2) &&
				positions.getY(i) < 0.005,
		);
		for (const ms of [0, 42, 85, 127, 170, 212, 255, 297, 340]) {
			models.setTravelPose(piece, ms, 0.5, true);
			group.updateMatrixWorld(true);
			const floor = Math.min(
				...sole.map((i) => body.getVertexPosition(i, new Vector3()).y),
			);
			expect(floor).toBeCloseTo(SOLE_HEIGHT, 5);
		}
	},
);
