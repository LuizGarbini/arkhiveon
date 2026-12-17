import { OrthographicCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { studioMarqueeHits } from "./studio-token-marquee";

it("seleciona apenas centros visíveis na câmera inclinada e aceita arrasto invertido", () => {
	const camera = new OrthographicCamera(-5, 5, 3, -3, 0.1, 100);
	camera.position.set(5, 9, 6);
	camera.lookAt(0, 0, 0);
	const hit = new Vector3(0, 0.5, 0);
	const result = studioMarqueeHits(
		camera,
		[
			{ id: "batedora", center: hit },
			{ id: "borda", center: new Vector3(3, 0, 0) },
			{ id: "fora", center: new Vector3(40, 0, 0) },
			{ id: "atrás", center: new Vector3(10, 18, 12) },
		],
		{
			x0: 110,
			y0: 70,
			x1: 90,
			y1: 50,
			width: 200,
			height: 120,
		},
	);
	expect(result).toEqual(["batedora"]);
	expect(hit).toEqual(new Vector3(0, 0.5, 0));
});
