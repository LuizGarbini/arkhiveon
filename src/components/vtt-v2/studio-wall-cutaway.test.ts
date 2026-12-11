import { Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import {
	createStudioWallCutaway,
	type StudioCutawayWall,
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
