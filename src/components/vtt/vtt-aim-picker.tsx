import { useMemo } from "react";
import { useCampaignItems } from "@/components/character-sheet/use-linked-items";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
	aimStatusLabels,
	type StudioAimStatus,
} from "@/components/vtt-v2/studio-aim-status";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { computeEffectiveStats } from "@/core/rules";
import { cn } from "@/lib/utils";
import {
	measureAttackDistance,
	parseAttackRange,
	weaponRangeStatus,
} from "@/lib/vtt/attack-range";
import { hasLineOfSight } from "@/lib/vtt/line-of-sight";
import { formatDistance } from "@/lib/vtt/ruler-path";
import type { VTTDiagonalRule, VTTScene } from "@/lib/vtt/types";
import type { VTTWallsStatus } from "@/lib/vtt/vtt-store";
import { blocksSight, type VTTWall } from "@/lib/vtt/walls";
import { sheetWeaponAttacks } from "./sheet/use-sheet-weapon-attacks";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";

export function useBoardAim({
	attacker,
	candidates,
	scene,
	diagonalRule,
	walls,
	wallsStatus,
	weaponId,
}: {
	attacker?: StudioToken;
	candidates: readonly StudioToken[];
	scene: VTTScene;
	diagonalRule: VTTDiagonalRule;
	walls?: readonly VTTWall[];
	wallsStatus: VTTWallsStatus;
	weaponId?: string;
}) {
	const { character } = useVTTSheetTarget(attacker?.id ?? null);
	const { byId } = useCampaignItems();
	const weapons = useMemo(() => {
		if (
			!character ||
			(character.system !== "dnd5e" && character.system !== "dnd2024")
		)
			return [];
		const stats = computeEffectiveStats(character, byId);
		return sheetWeaponAttacks(character, stats, byId).flatMap(
			({ attack, range }) =>
				range && parseAttackRange(range)
					? [{ id: attack.itemId, name: attack.name, range }]
					: [],
		);
	}, [character, byId]);
	const weapon =
		weaponId === undefined
			? weapons[0]
			: weapons.find(({ id }) => id === weaponId);
	return useMemo(() => {
		if (!attacker) return null;
		const blockers = walls?.filter(blocksSight);
		const markers = new Map<string, StudioAimStatus>();
		const choices = candidates.map((candidate) => {
			const distance = measureAttackDistance(
				attacker,
				candidate,
				scene,
				diagonalRule,
			);
			const blocked =
				blockers && !hasLineOfSight(attacker.point, candidate.point, blockers);
			const status: StudioAimStatus = blocked
				? "blocked"
				: blockers && weapon && distance
					? (weaponRangeStatus(weapon.range, distance) ?? "unknown")
					: "unknown";
			markers.set(candidate.id, status);
			return {
				id: candidate.id,
				name: candidate.name,
				status,
				label: blockers
					? aimStatusLabels[status]
					: wallsStatus === "error" || wallsStatus === "missing"
						? "Mira não conferida"
						: "Aguardando paredes",
				distance: distance
					? formatDistance(distance.distance, distance.unit)
					: "",
			};
		});
		return { choices, markers, weapons, weapon };
	}, [
		attacker,
		candidates,
		scene,
		diagonalRule,
		walls,
		wallsStatus,
		weapons,
		weapon,
	]);
}

export function VTTAimPicker({
	aim,
	onWeapon,
	onPick,
	onPreview,
	onBack,
}: {
	aim: NonNullable<ReturnType<typeof useBoardAim>>;
	onWeapon: (id: string) => void;
	onPick: (id: string) => void;
	onPreview: (id: string | null) => void;
	onBack: () => void;
}) {
	return (
		<section
			aria-label="Escolha de alvo"
			className="grid w-[31rem] min-w-0 max-w-full gap-1.5"
		>
			<div className="flex min-w-0 items-center gap-1.5">
				{aim.weapons.length ? (
					<Select
						aria-label="Alcance na mira"
						value={aim.weapon?.id ?? ""}
						onChange={(event) => onWeapon(event.target.value)}
					>
						{aim.weapons.map(({ id, name, range }) => (
							<option key={id} value={id}>
								{name} · {range}
							</option>
						))}
						<option value="">Mira livre</option>
					</Select>
				) : (
					<p className="min-w-0 flex-1 px-1.5 text-sm font-medium">
						Escolha um alvo
					</p>
				)}
				<Button
					size="touch"
					type="button"
					variant="ghost"
					aria-label="Voltar aos ataques"
					data-vtt-back=""
					onClick={onBack}
				>
					Voltar
				</Button>
			</div>
			{aim.choices.length ? (
				<div className="flex min-w-0 snap-x gap-1.5 overflow-x-auto overscroll-x-contain p-0.5">
					{aim.choices.map(({ id, name, label, status, distance }) => (
						<Button
							key={id}
							type="button"
							size="touch"
							variant="outline"
							aria-label={[`Mirar em ${name}`, distance, label]
								.filter(Boolean)
								.join(", ")}
							className="h-auto min-h-[44px] min-w-36 max-w-full grow snap-start flex-col items-start gap-0 px-2.5 py-1 text-left focus-visible:ring-inset"
							onFocus={() => onPreview(id)}
							onBlur={() => onPreview(null)}
							onPointerEnter={(event) => {
								if (event.pointerType === "mouse") onPreview(id);
							}}
							onPointerLeave={(event) => {
								if (event.pointerType === "mouse") onPreview(null);
							}}
							onKeyDown={(event) => {
								const { currentTarget: button, key } = event;
								if (key !== "ArrowLeft" && key !== "ArrowRight") return;
								event.preventDefault();
								event.stopPropagation();
								const next =
									key === "ArrowLeft"
										? button.previousElementSibling
										: button.nextElementSibling;
								if (next instanceof HTMLButtonElement) next.focus();
							}}
							onClick={() => onPick(id)}
						>
							<span className="block max-w-full truncate text-sm font-semibold">
								{name}
							</span>
							<span
								className={cn(
									"max-w-full whitespace-normal text-xs font-normal leading-tight tabular-nums text-muted-foreground",
									status === "normal" && "text-foreground",
									status === "long" && "text-primary",
									status === "blocked" && "text-destructive",
								)}
							>
								{distance && `${distance} · `}
								{label}
							</span>
						</Button>
					))}
				</div>
			) : (
				<output className="px-1.5 pb-1 text-xs text-muted-foreground">
					Nenhum alvo visível.
				</output>
			)}
		</section>
	);
}
