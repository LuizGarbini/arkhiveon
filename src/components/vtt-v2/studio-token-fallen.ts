import * as THREE from "three";
import type { FallenKind } from "@/lib/vtt/fallen";
import { traceFallen } from "@/lib/vtt/fallen-shape";

const PIXELS = 128;

/** O símbolo de quem está com 0 PV, flutuando sobre a miniatura caída. */
export function mountStudioFallenMarks(host: HTMLElement) {
	const materials = new Map<FallenKind, THREE.SpriteMaterial>();
	const marks = new Map<string, { kind: FallenKind; sprite: THREE.Sprite }>();

	function materialFor(kind: FallenKind) {
		const ready = materials.get(kind);
		if (ready) return ready;
		const canvas = document.createElement("canvas");
		canvas.width = PIXELS;
		canvas.height = PIXELS;
		const pen = canvas.getContext("2d");
		if (!pen) return null;
		const palette = getComputedStyle(host);
		const color = (name: string, fallback: string) =>
			palette.getPropertyValue(name).trim() || fallback;
		const background = color("--background", "black");
		pen.translate(PIXELS / 2, PIXELS / 2);
		pen.beginPath();
		pen.arc(0, 0, PIXELS / 2 - 3, 0, Math.PI * 2);
		pen.globalAlpha = 0.88;
		pen.fillStyle = background;
		pen.fill();
		pen.globalAlpha = 1;
		pen.lineWidth = 4;
		pen.strokeStyle = color("--destructive", "hsl(357, 91%, 65%)");
		pen.stroke();
		pen.beginPath();
		traceFallen(pen, PIXELS * 0.24, kind);
		pen.lineWidth = 11;
		pen.lineCap = "round";
		pen.lineJoin = "round";
		pen.stroke();
		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		const material = new THREE.SpriteMaterial({
			map: texture,
			depthWrite: false,
			toneMapped: false,
		});
		materials.set(kind, material);
		return material;
	}

	function remove(id: string) {
		marks.get(id)?.sprite.removeFromParent();
		marks.delete(id);
	}

	return {
		set(id: string, group: THREE.Group, kind: FallenKind | undefined) {
			const mark = marks.get(id);
			if (mark?.kind === kind && mark?.sprite.parent === group) return;
			remove(id);
			const material = kind && materialFor(kind);
			if (!kind || !material) return;
			const sprite = new THREE.Sprite(material);
			sprite.name = `fallen-${kind}`;
			sprite.raycast = () => undefined;
			sprite.position.y = 0.52;
			sprite.scale.setScalar(0.46);
			group.add(sprite);
			marks.set(id, { kind, sprite });
		},
		remove,
		dispose() {
			for (const id of [...marks.keys()]) remove(id);
			for (const material of materials.values()) {
				material.map?.dispose();
				material.dispose();
			}
			materials.clear();
		},
	};
}
