import * as THREE from "three";

import { tokenClearance } from "./studio-token-clearance";

export const studioTurnGlow = "hsl(43, 96%, 73%)";

/** Camada desenhada por cima da névoa, sem passar pela máscara. */
export const STUDIO_OVER_FOG_LAYER = 2;

const labelHeight = 25;
const maxWidth = 184;
const pixelRatio = 2;

export function mountStudioTurnLabel(host: HTMLElement, scene: THREE.Scene) {
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	if (!context) return null;

	const material = new THREE.SpriteMaterial({
		// A visibilidade da peça e a névoa controlam a identificação em paint.
		// O relevo pode cobrir parte da placa mesmo com a peça à vista.
		depthTest: false,
		depthWrite: false,
		alphaTest: 0.55,
		toneMapped: false,
	});
	const label = new THREE.Sprite(material);
	label.name = "studio-active-turn-label";
	label.renderOrder = 4;
	// Só aparece com a peça à vista. Não pode ser cortada pela névoa atrás dela.
	label.layers.set(STUDIO_OVER_FOG_LAYER);
	label.center.set(0.5, 0);
	label.visible = false;
	label.raycast = () => undefined;
	scene.add(label);

	const palette = getComputedStyle(host);
	const current = {
		name: "",
		group: null as THREE.Group | null,
		width: 0,
	};

	function draw(name: string) {
		if (!context) return;
		const font = "600 12px system-ui, sans-serif";
		context.font = font;
		let text = Array.from(name.trim()).slice(0, 60).join("");
		let textWidth = context.measureText(text).width;
		if (textWidth > maxWidth - 33) {
			const letters = Array.from(text);
			while (letters.length && textWidth > maxWidth - 33) {
				letters.pop();
				text = `${letters.join("")}…`;
				textWidth = context.measureText(text).width;
			}
		}
		current.width = Math.ceil(textWidth) + 33;
		canvas.width = current.width * pixelRatio;
		canvas.height = (labelHeight + 5) * pixelRatio;
		context.scale(pixelRatio, pixelRatio);
		const middle = current.width / 2;
		context.fillStyle =
			palette.getPropertyValue("--card").trim() || "hsl(225, 19%, 10%)";
		context.strokeStyle = studioTurnGlow;
		context.beginPath();
		context.roundRect(0.5, 0.5, current.width - 1, labelHeight - 1, 8);
		context.fill();
		context.stroke();

		context.fillStyle = studioTurnGlow;
		context.beginPath();
		context.moveTo(middle - 4, labelHeight - 1);
		context.lineTo(middle + 4, labelHeight - 1);
		context.lineTo(middle, labelHeight + 4);
		context.closePath();
		context.fill();
		context.beginPath();
		context.arc(12, labelHeight / 2, 2.7, 0, Math.PI * 2);
		context.fill();
		context.font = font;
		context.textBaseline = "middle";
		context.fillStyle =
			palette.getPropertyValue("--foreground").trim() || "white";
		context.fillText(text, 21, labelHeight / 2);
		// O próximo nome pode ter outra largura. A textura anterior tem tamanho fixo na GPU.
		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.minFilter = THREE.LinearFilter;
		texture.generateMipmaps = false;
		material.map?.dispose();
		material.map = texture;
		material.needsUpdate = true;
	}

	return {
		setActor(name: string | undefined, group: THREE.Group | undefined) {
			current.group = name && group ? group : null;
			if (!name || !group || name === current.name) return;
			current.name = name;
			draw(name);
		},
		paint(
			worldPerPixel: number,
			covered: (point: THREE.Vector3) => boolean,
			camera?: THREE.OrthographicCamera,
		) {
			const group = current.group;
			label.visible = Boolean(group?.visible && !covered(group.position));
			if (!label.visible || !group) return;
			label.position.copy(group.position);
			label.position.y += group.scale.y * 1.04;
			if (camera) {
				const up = Math.abs(camera.matrixWorld.elements[5]);
				const top = tokenClearance(group, camera) + 0.2;
				label.center.y =
					((1.04 * up - top) * group.scale.y) /
					((labelHeight + 5) * worldPerPixel);
			}
			label.scale.set(
				current.width * worldPerPixel,
				(labelHeight + 5) * worldPerPixel,
				1,
			);
		},
		dispose() {
			label.removeFromParent();
			material.map?.dispose();
			material.dispose();
		},
	};
}
