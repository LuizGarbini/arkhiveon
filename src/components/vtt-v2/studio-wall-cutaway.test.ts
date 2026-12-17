import { Object3D, OrthographicCamera, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import {
	createStudioWallCutaway,
	type StudioCutawayWall,
	studioActorTargets,
	studioCutawayTargets,
	studioDuelTargets,
} from "./studio-wall-cutaway";

function wall(z: number, height = 2, x = 0) {
	const applyHeight = vi.fn();
	const panel: StudioCutawayWall = {
		center: new Vector3(x, 0, z),
		angle: 0,
		width: 4,
		height,
		depth: 0.3,
		applyHeight,
	};
	return { panel, applyHeight };
}

const camera = new Vector3(0, 1, 2).normalize();
const pawn = new Vector3(0, 0.2, 0);

it("recorta a quina que cobre só o ombro de quem age", () => {
	const actor = new Object3D();
	const corner = wall(1, 2, 2.3);
	const cutaway = createStudioWallCutaway([corner.panel]);
	const toCamera = new Vector3(0, 0, 1);
	cutaway.aim(toCamera, [new Vector3(0, 0.15, 0)]);
	cutaway.tick(100, true);
	expect(corner.applyHeight).not.toHaveBeenCalled();
	cutaway.aim(toCamera, studioActorTargets(actor, toCamera));
	cutaway.tick(200, true);
	expect(corner.applyHeight).toHaveBeenLastCalledWith(0.22);
});

it("só recorta para miniaturas visíveis no enquadramento e fora da névoa", () => {
	const view = new OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
	view.position.z = 5;
	view.updateMatrixWorld();
	const visible = new Object3D();
	const offscreen = new Object3D();
	offscreen.position.x = 4;
	const obscured = new Object3D();
	obscured.position.x = 1;
	const hidden = new Object3D();
	hidden.visible = false;
	const near = wall(1);
	const cutaway = createStudioWallCutaway([near.panel]);
	const candidates = [visible, offscreen, obscured, hidden];
	const covered = vi.fn((point: Vector3) => point.x === 1);
	const targets = studioCutawayTargets(view, candidates, covered);
	expect(targets).toEqual([new Vector3(0, 0.15, 0)]);
	expect(covered).toHaveBeenCalledTimes(2);
	cutaway.aim(new Vector3(0, 0, 1), targets);
	cutaway.tick(100, true);
	expect(near.applyHeight).toHaveBeenLastCalledWith(0.22);

	const underFog = studioCutawayTargets(view, candidates, () => true);
	cutaway.aim(new Vector3(0, 0, 1), underFog);
	cutaway.tick(200, true);
	expect(near.applyHeight).toHaveBeenLastCalledWith(1);
});

describe("corte de paredes com a câmera em perspectiva ortográfica", () => {
	it("baixa apenas paredes que encobrem a miniatura e restaura ao girar", () => {
		const near = wall(1);
		const far = wall(-1);
		const side = wall(1, 2, 5);
		const short = wall(1, 0.3);
		const cutaway = createStudioWallCutaway([
			near.panel,
			far.panel,
			side.panel,
			short.panel,
		]);

		cutaway.aim(camera, [pawn]);
		cutaway.tick(100, true);
		expect(near.applyHeight).toHaveBeenLastCalledWith(0.22);
		expect(far.applyHeight).not.toHaveBeenCalled();
		expect(side.applyHeight).not.toHaveBeenCalled();
		expect(short.applyHeight).not.toHaveBeenCalled();

		cutaway.aim(camera.clone().setZ(-camera.z), [pawn]);
		cutaway.tick(200, true);
		expect(near.applyHeight).toHaveBeenLastCalledWith(1);
		expect(far.applyHeight).toHaveBeenLastCalledWith(0.22);
	});

	it("respeita paredes giradas e restaura quando o alvo some", () => {
		const { panel, applyHeight } = wall(3, 1.7);
		panel.angle = Math.PI / 2;
		const cutaway = createStudioWallCutaway([panel]);

		cutaway.aim(camera, [pawn]);
		cutaway.tick(100, true);
		expect(applyHeight).toHaveBeenLastCalledWith(0.22);
		cutaway.aim(camera, []);
		cutaway.tick(200, true);
		expect(applyHeight).toHaveBeenLastCalledWith(1);
	});

	it("abre a vista do interior sem tokens e mantém as portas no tamanho normal", () => {
		const near = wall(1);
		const far = wall(-1);
		const door = wall(1, 2, 4);
		door.panel.kind = "door";
		const cutaway = createStudioWallCutaway([
			near.panel,
			far.panel,
			door.panel,
		]);

		cutaway.aim(camera, [], true);
		cutaway.tick(100, true);
		expect(near.applyHeight).toHaveBeenLastCalledWith(0.22);
		expect(far.applyHeight).toHaveBeenLastCalledWith(0.22);
		expect(door.applyHeight).not.toHaveBeenCalled();

		cutaway.aim(camera, [pawn]);
		cutaway.tick(200, true);
		expect(near.applyHeight).toHaveBeenCalledTimes(1);
		expect(far.applyHeight).toHaveBeenLastCalledWith(1);
	});

	it("atualiza a altura do suporte na parede mais próxima e ignora portas", () => {
		const near = wall(1);
		const far = wall(1.4, 3);
		const door = wall(1.1, 4);
		door.panel.kind = "door";
		const cutaway = createStudioWallCutaway([
			far.panel,
			near.panel,
			door.panel,
		]);
		const height = cutaway.wallMount(new Vector3(0, 0, 1.1), 0.6);
		expect(height?.()).toBe(2);
		expect(cutaway.wallMount(new Vector3(3, 0, 1.1), 0.6)).toBeUndefined();
		cutaway.aim(camera, [], true);
		cutaway.tick(100, true);
		expect(height?.()).toBeCloseTo(0.44);
	});

	it("termina a transição em até 180 ms e fica estável", () => {
		const { panel, applyHeight } = wall(1);
		const cutaway = createStudioWallCutaway([panel]);

		cutaway.aim(camera, [pawn]);
		cutaway.tick(100, false);
		expect(cutaway.animating).toBe(true);
		cutaway.tick(190, false);
		const halfway = applyHeight.mock.lastCall?.[0];
		expect(halfway).toBeGreaterThan(0.22);
		expect(halfway).toBeLessThan(1);
		cutaway.tick(280, false);
		expect(applyHeight).toHaveBeenLastCalledWith(0.22);
		expect(cutaway.animating).toBe(false);
	});
});

it("abre a linha de ataque pelo batente, mesmo com paredes baixas, e restaura a porta", () => {
	const hero = new Object3D(),
		guard = new Object3D();
	hero.position.x = -3;
	guard.position.x = 3;
	const door = wall(1);
	door.panel.kind = "door";
	const jamb = wall(1, 2, -5.19);
	const far = wall(-2);
	const cutaway = createStudioWallCutaway([door.panel, jamb.panel, far.panel]);
	const duel = studioDuelTargets(hero, guard, camera);
	cutaway.aim(camera, [], false, duel);
	cutaway.tick(0, true);
	expect(door.applyHeight).toHaveBeenLastCalledWith(0.05);
	expect(jamb.applyHeight).toHaveBeenLastCalledWith(0.05);
	expect(far.applyHeight).not.toHaveBeenCalled();
	cutaway.aim(camera, [], true, duel);
	cutaway.tick(200, true);
	expect(door.applyHeight).toHaveBeenLastCalledWith(0.05);
	cutaway.aim(camera, [], true);
	cutaway.tick(400, true);
	expect(door.applyHeight).toHaveBeenLastCalledWith(1);
	expect(jamb.applyHeight).toHaveBeenLastCalledWith(0.22);
});
