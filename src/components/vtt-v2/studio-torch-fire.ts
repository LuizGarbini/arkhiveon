import * as THREE from "three";
import {
	paintTorchFlameSheet,
	torchFlameFrameAt,
	torchFlameSheet,
} from "@/lib/vtt/torch-flame-art";

export function mountStudioTorchFire() {
	let sheet: ReturnType<typeof paintTorchFlameSheet> | undefined;
	let atlas: THREE.CanvasTexture | undefined;

	function mount(parent: THREE.Group, height: number, phase: number) {
		if (sheet === undefined) sheet = paintTorchFlameSheet();
		if (!sheet) return undefined;
		const { canvas, poses } = sheet;
		const {
			width,
			height: frameHeight,
			columns,
			rows,
			anchorY,
		} = torchFlameSheet;
		if (!atlas) {
			atlas = new THREE.CanvasTexture(canvas);
			atlas.colorSpace = THREE.SRGBColorSpace;
			atlas.generateMipmaps = false;
			atlas.minFilter = THREE.LinearFilter;
			atlas.magFilter = THREE.LinearFilter;
		}
		// UVs independentes, com a mesma imagem de origem na GPU.
		const frameTexture = atlas.clone();
		frameTexture.repeat.set(
			(width - 1) / canvas.width,
			(frameHeight - 1) / canvas.height,
		);
		const material = new THREE.SpriteMaterial({
			map: frameTexture,
			depthWrite: false,
			transparent: true,
			toneMapped: false,
		});
		const sprite = new THREE.Sprite(material);
		sprite.center.set(0.5, 1 - anchorY);
		sprite.scale.set((height * width) / frameHeight, height, 1);
		parent.add(sprite);
		let previous = -1;

		function update(seconds: number) {
			const frame = torchFlameFrameAt(seconds, phase);
			if (frame !== previous) {
				frameTexture.offset.set(
					((frame % columns) + 0.5 / width) / columns,
					(rows - 1 - Math.floor(frame / columns) + 0.5 / frameHeight) / rows,
				);
				previous = frame;
			}
			return poses[frame];
		}
		update(0);
		return {
			update,
			dispose() {
				sprite.removeFromParent();
				frameTexture.dispose();
				material.dispose();
			},
		};
	}

	return { mount, dispose: () => atlas?.dispose() };
}

export type StudioTorchFire = ReturnType<typeof mountStudioTorchFire>;
