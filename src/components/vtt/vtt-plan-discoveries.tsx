import {
	type ReactNode,
	type RefObject,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cameraCenteredOn } from "@/lib/vtt/camera-pull";
import { sendPassageRequest } from "@/lib/vtt/send-passage-request";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import type { VisionSource } from "@/lib/vtt/vision";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";
import { useVTTSceneDiscoveries } from "./use-vtt-scene-discoveries";
import { useVTTScenePassages } from "./use-vtt-scene-passages";
import type { PassageActivate } from "./vtt-passage-arrival";
import { VTTSceneCommands } from "./vtt-scene-commands";

export type VTTPlanCommands = {
	target: HTMLElement;
	tools: ReactNode;
};

export function VTTPlanDiscoveries({
	planCommands,
	scene,
	placeRef,
	token,
	visionSource,
	onActivateScene,
	onPassagePing,
}: {
	planCommands?: VTTPlanCommands;
	scene: VTTScene;
	/** Peça que examina e pede passagem: a escolhida ou a única da pessoa. */
	token?: VTTToken;
	visionSource?: VisionSource;
	onActivateScene?: PassageActivate;
	/** Aviso ao mestre nas mesas cujo banco ainda não guarda pedidos. */
	onPassagePing?: (point: WallPoint, passageId: string) => void;
	placeRef: RefObject<((point: WallPoint) => boolean) | null>;
}) {
	const isGM = useVTTStore((view) => view.isGM);
	const isCoGM = useVTTStore((view) => view.isCoGM);
	const viewport = useVTTStore((view) => view.viewport);
	const walls = useVTTStore((view) => view.walls);
	const fogPaths = useVTTStore((view) => view.fogPaths);
	const selectTool = useVTTStore((view) => view.activeTool === "select");
	const discovery = useVTTSceneDiscoveries({
		enabled: true,
		scene,
		staff: isGM || isCoGM,
		token,
		walls,
		fogPaths,
		visionSource,
		selectTool,
		onRequestPassage:
			!isGM && !isCoGM && token
				? (point, passageId) =>
						void sendPassageRequest({
							sceneId: scene.id,
							tokenId: token.id,
							passageId,
							onUnavailable: onPassagePing
								? () => onPassagePing(point, passageId)
								: undefined,
						})
				: undefined,
	});
	const markerLayer = useRef<HTMLDivElement>(null);
	const [bounds, setBounds] = useState({ width: 0, height: 0 });
	const passage = useVTTScenePassages(
		scene,
		isGM ? onActivateScene : undefined,
		selectTool,
		(point) => {
			const layer = markerLayer.current;
			if (!layer || !layer.clientWidth || !layer.clientHeight) return;
			const { viewport, setViewport } = useVTTStore.getState();
			setViewport(
				cameraCenteredOn(point, viewport.scale, {
					width: layer.clientWidth,
					height: layer.clientHeight,
				}),
			);
		},
	);
	const place = passage.isPlacing ? passage.place : discovery.place;
	const isPlacing = passage.isPlacing || discovery.isPlacing;

	useLayoutEffect(() => {
		if (!isPlacing) return;
		placeRef.current = place;
		return () => {
			placeRef.current = null;
		};
	}, [isPlacing, place, placeRef]);

	useLayoutEffect(() => {
		const element = markerLayer.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) => {
			if (!entry) return;
			const { width, height } = entry.contentRect;
			setBounds({ width, height });
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	// Só os comandos migram para a barra. Os diálogos e a marcação sobrevivem
	// ao fechamento do menu e à rotação do celular.
	const compact =
		(isGM || isCoGM) &&
		selectTool &&
		!isPlacing &&
		(passage.controls || discovery.controls)
			? planCommands
			: undefined;

	return (
		<>
			<div
				ref={markerLayer}
				className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
			>
				{(isPlacing ? [] : [...passage.markers, ...discovery.markers]).map(
					({ id, point, label, onInspect }) => {
						const x = point.x * viewport.scale + viewport.x;
						const y = point.y * viewport.scale + viewport.y;
						if (x < 0 || y < 0 || x > bounds.width || y > bounds.height)
							return null;
						return (
							<Button
								key={id}
								type="button"
								size="touch"
								variant="secondary"
								className="absolute pointer-events-auto max-w-64 -translate-x-1/2 border-primary/50 bg-card/95 shadow-lg"
								title={label}
								style={{
									left: `clamp(5.5rem, ${x}px, calc(100% - 5.5rem))`,
									top: y,
									translate: y < 48 ? "0 0" : "0 -100%",
								}}
								onClick={onInspect}
							>
								<span className="truncate">{label}</span>
							</Button>
						);
					},
				)}
			</div>
			{compact ? (
				createPortal(
					<VTTSceneCommands requests={passage.requestCount}>
						{compact.tools}
						{passage.controls}
						{discovery.controls}
					</VTTSceneCommands>,
					compact.target,
				)
			) : (
				<>
					{!isPlacing && planCommands?.tools}
					{!discovery.isPlacing && passage.controls}
					{!passage.isPlacing && discovery.controls}
				</>
			)}
			{passage.dialog}
			{!passage.isPlacing && discovery.dialogs}
		</>
	);
}
