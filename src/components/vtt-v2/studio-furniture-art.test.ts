import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import {
	isStudioStructure,
	STUDIO_FURNITURE,
} from "@/lib/vtt/studio-furniture";

test("todo móvel que vai para a planta tem desenho", () => {
	const missing = STUDIO_FURNITURE.filter(
		(kind) =>
			!isStudioStructure(kind) &&
			!existsSync(resolve(`src/components/vtt-v2/object-art/${kind}.webp`)),
	);
	expect(missing).toEqual([]);
});
