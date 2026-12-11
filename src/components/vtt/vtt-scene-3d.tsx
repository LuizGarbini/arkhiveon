import { lazy, Suspense, useMemo, useState } from "react";
import {
	campaign3DBoard,
	campaign3DTokens,
	planCampaign3DMove,
} from "@/lib/vtt/campaign-3d";
import type { DragMove } from "@/lib/vtt/drag-broadcast";
import { recordMove } from "@/lib/vtt/move-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { toggleDoor } from "@/lib/vtt/wall-sync";
import {
	doorIconRadius,
	doorWithinReach,
	hitTestDoorIcon,
	type WallPoint,
} from "@/lib/vtt/walls";

const Board = lazy(() => import("@/components/vtt-v2/studio-table-3d"));

export function VTTScene3D({
	scene,
	userId,
	authorName,
	characterOwners,
	avatars,
	onUpdateToken,
	onBroadcastMove,
}: {
	scene: VTTScene;
	userId?: string;
	authorName: string | null;
	characterOwners: readonly VTTCharacterOwner[];
	avatars: ReadonlyMap<string, string | null>;
	onUpdateToken: (id: string, values: Partial<VTTToken>) => Promise<boolean>;
	onBroadcastMove: (moves: DragMove[]) => void;
}) {
	const walls = useVTTStore((state) => state.walls);
	const tokens = useVTTStore((state) => state.tokens);
	const isGM = useVTTStore((state) => state.isGM);
	const selected = useVTTStore((state) => state.selectedTokenIds[0] ?? "");
	const [message, setMessage] = useState("");
	const layout = useMemo(
		() => campaign3DBoard(scene, walls, isGM),
		[scene, walls, isGM],
	);
	const displayTokens = useMemo(
		() => campaign3DTokens(scene, tokens, isGM, avatars),
		[scene, tokens, isGM, avatars],
	);
	const active = displayTokens.find((token) => token.id === selected);
	if (!layout) return null;

	function choosePoint(point: WallPoint) {
		const view = useVTTStore.getState();
		if (view.activeSceneId !== scene.id || view.activeTool !== "select") return;
		const localWalls = view.walls.filter((wall) => wall.sceneId === scene.id);
		const door = hitTestDoorIcon(
			localWalls,
			point,
			doorIconRadius(scene.gridSize) * 1.35,
		);
		const staff = view.isGM || view.isCoGM;
		const canControl = (token: VTTToken) =>
			token.sceneId === scene.id &&
			(view.isGM || (!token.isHidden && token.layer !== "gm")) &&
			canControlVTTToken(token, userId, staff, characterOwners);
		if (door) {
			const mine = view.tokens.filter(
				(token) => token.layer === "token" && canControl(token),
			);
			if (!staff && !doorWithinReach(door, mine, scene.gridSize)) {
				setMessage("Chegue mais perto com o seu personagem para abrir.");
				return;
			}
			setMessage("");
			void toggleDoor(door.id, door.isOpen !== true);
			return;
		}
		const token = view.tokens.find(({ id }) => id === view.selectedTokenIds[0]);
		if (!token) {
			setMessage("Selecione um token para movê-lo.");
			return;
		}
		const plan = planCampaign3DMove({
			scene,
			token,
			point,
			walls: localWalls,
			wallsReady: view.wallsStatus === "ready",
			userId,
			isGM: view.isGM,
			isCoGM: view.isCoGM,
			characterOwners,
		});
		if (typeof plan === "string") {
			setMessage(plan);
			return;
		}
		const { position, rotation } = plan;
		if (token.x === position.x && token.y === position.y) return;
		setMessage("");
		const patch = { ...position, rotation };
		view.updateToken(token.id, {
			...patch,
			targetX: undefined,
			targetY: undefined,
		});
		const saved = onUpdateToken(token.id, patch);
		if (userId) {
			recordMove(
				{
					sceneId: scene.id,
					tokenId: token.id,
					tokenName: token.name,
					from: { x: token.x, y: token.y },
					to: position,
					authorId: userId,
					authorName,
				},
				saved,
			);
		}
		onBroadcastMove([{ tokenId: token.id, ...position }]);
	}

	return (
		<>
			<Suspense
				fallback={
					<output className="absolute inset-0 grid place-items-center text-muted-foreground">
						Carregando vista 3D…
					</output>
				}
			>
				<Board
					scene={{ ...layout, tokens: displayTokens }}
					selected={selected}
					cue={null}
					onPoint={choosePoint}
					onToken={(id) => {
						if (useVTTStore.getState().activeTool !== "select") return;
						useVTTStore.getState().setSelectedTokenIds([id]);
						setMessage("");
					}}
					className="absolute inset-0 h-full w-full rounded-none border-0"
				/>
			</Suspense>
			<output className="pointer-events-none absolute inset-x-12 bottom-[4.25rem] z-10 mx-auto w-fit max-w-[calc(100%-6rem)] rounded-lg bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground">
				{message ||
					(active
						? `${active.name} · Toque no destino para mover`
						: "Arraste para girar a câmera. Toque num token para selecionar.")}
			</output>
		</>
	);
}
