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
	cameraScope,
	onReturnToPlan,
}: {
	map: StudioMap;
	ambientLight?: LightLevel;
	cameraScope: string;
	onReturnToPlan: () => void;
}) {
	const [result, setResult] = useState<{
		map: StudioMap;
		cameraScope: string;
		scene: StudioTableScene | null;
	}>();

	useEffect(() => {
		let cancelled = false;
		void prepareStudioMapTable(map).then(
			(scene) => {
				if (!cancelled) setResult({ map, cameraScope, scene });
			},
			() => {
				if (!cancelled) setResult({ map, cameraScope, scene: null });
			},
		);
		return () => {
			cancelled = true;
		};
	}, [map, cameraScope]);

	if (
		result?.cameraScope !== cameraScope ||
		(result.map !== map && !result.scene)
	) {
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
		<div className="relative w-full min-w-0">
			<StudioTable3D
				cameraScope={cameraScope}
				className="h-[clamp(15rem,45dvh,26rem)] w-full"
				scene={scene}
				cue={null}
				selected=""
				lights={scene.lights}
				ambientLight={ambientLight ?? scene.ambientLight}
				showCameraControls
				onReturnToPlan={onReturnToPlan}
			/>
			{result.map !== map && (
				<output className="pointer-events-none absolute top-2 left-2 rounded-md border border-border/70 bg-card/95 px-2 py-1 text-xs text-muted-foreground">
					Atualizando a prévia…
				</output>
			)}
		</div>
	);
}
