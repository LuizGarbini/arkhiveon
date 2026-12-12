import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LightLevel } from "@/lib/vtt/vision";
import { prepareStudioMapTable } from "./studio-map-table";
import type { StudioMap } from "./studio-model";
import StudioTable3D from "./studio-table-3d";
import type { StudioTableScene } from "./studio-table-model";

export default function StudioGeneratedMapPreview({
	map,
	ambientLight,
	onReturnToPlan,
}: {
	map: StudioMap;
	ambientLight?: LightLevel;
	onReturnToPlan: () => void;
}) {
	const [result, setResult] = useState<{
		map: StudioMap;
		scene: StudioTableScene | null;
	}>();

	useEffect(() => {
		let cancelled = false;
		void prepareStudioMapTable(map).then(
			(scene) => {
				if (!cancelled) setResult({ map, scene });
			},
			() => {
				if (!cancelled) setResult({ map, scene: null });
			},
		);
		return () => {
			cancelled = true;
		};
	}, [map]);

	if (result?.map !== map) {
		return (
			<output className="grid min-h-60 place-items-center text-sm text-muted-foreground">
				Montando a prévia 3D…
			</output>
		);
	}

	if (!result.scene) {
		return (
			<div className="grid min-h-60 place-content-center justify-items-center gap-3 p-4 text-center">
				<p role="alert" className="text-sm text-muted-foreground">
					Não foi possível montar a prévia 3D deste mapa.
				</p>
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={onReturnToPlan}
				>
					Voltar à planta
				</Button>
			</div>
		);
	}

	const scene = result.scene;
	return (
		<StudioTable3D
			className="h-[clamp(15rem,45dvh,26rem)] w-full"
			scene={scene}
			cue={null}
			selected=""
			lights={scene.lights}
			ambientLight={ambientLight ?? scene.ambientLight}
			showCameraControls
			onReturnToPlan={onReturnToPlan}
		/>
	);
}
