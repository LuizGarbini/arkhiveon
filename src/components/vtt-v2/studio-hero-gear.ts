import * as THREE from "three";
import { LEFT_ELBOW, RIGHT_ELBOW } from "./studio-figure-rig";
import type { HeroFigure, HeroPaint } from "./studio-hero-sculpt";
import type { SculptTools } from "./studio-sculpt";

export function equipHero(
	figure: HeroFigure,
	{ part, gem, limb }: SculptTools,
	{ trim, leather, cloth, folds, steel, accent, shade }: HeroPaint,
) {
	const pale = "hsl(43, 64%, 80%)";
	if (figure === "guard") {
		const crest = new THREE.Shape();
		crest.moveTo(0, 0.139);
		crest.lineTo(0.111, 0.104);
		crest.lineTo(0.105, 0.017);
		crest.quadraticCurveTo(0.094, -0.084, 0, -0.159);
		crest.quadraticCurveTo(-0.094, -0.084, -0.105, 0.017);
		crest.lineTo(-0.111, 0.104);
		crest.closePath();
		for (const [k, c] of [
			[1, trim],
			[0.905, folds],
			[0.824, accent],
		] as const) {
			const face = new THREE.ExtrudeGeometry(crest, {
				depth: 0.019,
				bevelEnabled: false,
				curveSegments: 4,
			});
			const vertices = face.getAttribute("position");
			for (let v = 0; v < vertices.count; v++)
				vertices.setZ(v, vertices.getZ(v) - Math.abs(vertices.getX(v)) * 0.37);
			face.computeVertexNormals();
			part(
				face,
				c,
				[-0.162, 0.339, 0.166 + (1 - k) * 0.111],
				[k, k, 1],
				[0, -0.19, -0.09],
				LEFT_ELBOW,
			);
		}
		gem(
			trim,
			[-0.168, 0.347, 0.213],
			[0.022, 0.104, 0.017],
			[0, -0.21, -0.09],
			LEFT_ELBOW,
		);
		gem(
			pale,
			[-0.168, 0.354, 0.216],
			[0.065, 0.019, 0.014],
			[0, -0.21, -0.09],
			LEFT_ELBOW,
		);
		gem(
			steel,
			[-0.169, 0.354, 0.225],
			[0.027, 0.036, 0.02],
			[0, -0.21, -0.09],
			LEFT_ELBOW,
		);
		gem(
			steel,
			[0.213, 0.517, 0.119],
			[0.029, 0.193, 0.019],
			[0.11, 0, -0.176],
			RIGHT_ELBOW,
		);
		gem(
			pale,
			[0.214, 0.517, 0.129],
			[0.007, 0.19, 0.011],
			[0.11, 0, -0.176],
			RIGHT_ELBOW,
		);
		gem(
			trim,
			[0.184, 0.365, 0.1],
			[0.087, 0.021, 0.031],
			[0, 0, -0.176],
			RIGHT_ELBOW,
		);
		gem(
			trim,
			[0.165, 0.269, 0.087],
			[0.023, 0.03, 0.024],
			undefined,
			RIGHT_ELBOW,
		);
	} else if (figure === "scout") {
		const arch = new THREE.CatmullRomCurve3([
			new THREE.Vector3(-0.146, 0.112, 0.093),
			new THREE.Vector3(-0.185, 0.167, 0.171),
			new THREE.Vector3(-0.176, 0.334, 0.124),
			new THREE.Vector3(-0.231, 0.49, 0.16),
			new THREE.Vector3(-0.21, 0.57, 0.074),
		]);
		part(
			new THREE.TubeGeometry(arch, 16, 0.012, 6, false),
			leather,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			LEFT_ELBOW,
		);
		limb(
			pale,
			[-0.146, 0.112, 0.093],
			[-0.21, 0.57, 0.074],
			0.002,
			0.002,
			LEFT_ELBOW,
			4,
		);
		for (const t of [0.12, 0.34, 0.66, 0.87]) {
			limb(
				trim,
				arch.getPoint(t - 0.026).toArray(),
				arch.getPoint(t + 0.026).toArray(),
				0.013,
				0.013,
				LEFT_ELBOW,
				6,
			);
		}
		limb(
			leather,
			[-0.02, 0.285, -0.304],
			[0.156, 0.529, -0.151],
			0.046,
			0.055,
			0,
			9,
		);
		limb(
			trim,
			[-0.017, 0.29, -0.3],
			[-0.01, 0.301, -0.294],
			0.048,
			0.048,
			0,
			9,
		);
		limb(trim, [0.15, 0.52, -0.154], [0.159, 0.535, -0.149], 0.06, 0.06, 0, 9);
		for (let j = 0; j < 3; j++) {
			const x = 0.181 + j * 0.021,
				y = 0.61 - j * 0.015;
			limb(
				pale,
				[0.128 + j * 0.022, 0.507, -0.149],
				[x, y, -0.113],
				0.004,
				0.004,
				0,
				5,
			);
			gem(accent, [x, y, -0.113], [0.013, 0.046, 0.014], [0.29, 0, -0.63]);
		}
	} else if (figure === "mystic") {
		limb(
			leather,
			[-0.224, 0.012, 0.103],
			[-0.148, 0.706, 0.091],
			0.013,
			0.02,
			LEFT_ELBOW,
			8,
		);
		for (const h of [0.034, 0.275, 0.393, 0.649, 0.691]) {
			limb(
				trim,
				[-0.224 + h * 0.11, h, 0.098],
				[-0.222 + h * 0.11, h + 0.015, 0.098],
				0.023,
				0.021,
				LEFT_ELBOW,
			);
		}
		for (const side of [-1, 1]) {
			limb(
				trim,
				[-0.15, 0.664, 0.093],
				[-0.144 + side * 0.055, 0.741, 0.096],
				0.016,
				0.012,
				LEFT_ELBOW,
			);
			gem(
				pale,
				[-0.141 + side * 0.055, 0.764, 0.096],
				[0.013, 0.045, 0.013],
				[0, 0, side * 0.32],
				LEFT_ELBOW,
			);
		}
		gem(
			accent,
			[-0.139, 0.754, 0.098],
			[0.04, 0.066, 0.042],
			[0, 0.31, 0.13],
			LEFT_ELBOW,
		);
		gem(
			pale,
			[-0.132, 0.757, 0.13],
			[0.011, 0.031, 0.012],
			[0, 0.3, 0.12],
			LEFT_ELBOW,
		);
		const rot: [number, number, number] = [-0.33, 0.29, -0.27];
		part(
			new THREE.BoxGeometry(),
			pale,
			[0.165, 0.362, 0.135],
			[0.141, 0.162, 0.049],
			rot,
			RIGHT_ELBOW,
		);
		part(
			new THREE.BoxGeometry(),
			trim,
			[0.173, 0.371, 0.161],
			[0.154, 0.178, 0.013],
			rot,
			RIGHT_ELBOW,
		);
		part(
			new THREE.BoxGeometry(),
			folds,
			[0.176, 0.374, 0.17],
			[0.134, 0.157, 0.014],
			rot,
			RIGHT_ELBOW,
		);
		gem(trim, [0.18, 0.378, 0.181], [0.047, 0.065, 0.014], rot, RIGHT_ELBOW);
		gem(accent, [0.182, 0.381, 0.19], [0.025, 0.039, 0.013], rot, RIGHT_ELBOW);
	} else {
		part(
			new THREE.BoxGeometry(),
			leather,
			[-0.107, 0.288, 0.09],
			[0.106, 0.117, 0.082],
			[0, -0.45, 0.085],
		);
		part(
			new THREE.BoxGeometry(),
			"hsl(26, 51%, 37%)",
			[-0.122, 0.312, 0.129],
			[0.112, 0.063, 0.024],
			[0, -0.45, 0.085],
		);
		gem(trim, [-0.13, 0.294, 0.145], [0.018, 0.023, 0.014]);
		part(
			new THREE.BoxGeometry(),
			leather,
			[-0.011, 0.39, -0.217],
			[0.19, 0.17, 0.106],
			[0.32, 0.1, -0.04],
		);
		limb(
			cloth,
			[-0.152, 0.464, -0.177],
			[0.132, 0.466, -0.21],
			0.05,
			0.05,
			0,
			10,
		);
		for (const side of [-1, 1]) {
			const x = 0.068 * side;
			limb(
				shade,
				[x - 0.019, 0.465, -0.193 - x * 0.12],
				[x + 0.01, 0.465, -0.195 - x * 0.12],
				0.054,
				0.054,
				0,
				9,
			);
			part(
				new THREE.BoxGeometry(),
				shade,
				[x - 0.009, 0.368, -0.282 - x * 0.1],
				[0.026, 0.129, 0.009],
				[0.32, 0.1, -0.04],
			);
			gem(
				trim,
				[x - 0.009, 0.375, -0.291 - x * 0.1],
				[0.018, 0.025, 0.012],
				[0.32, 0.1, 0],
			);
		}
	}
}
