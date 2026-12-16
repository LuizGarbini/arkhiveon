import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { deathState, useDeathRollInAir } from "@/lib/vtt/death-save";
import {
	type FallenKind,
	fallenLabel,
	tokenDeathSaves,
} from "@/lib/vtt/fallen";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { DeathSaveMarks } from "./death-save-marks";

/**
 * Como está quem tem 0 PV, com as marcas da ficha que este aparelho já lê. Uma
 * ficha privada continua só "Caído". O texto muda depois que o dado para.
 */
export function FallenNote({
	token,
	kind,
	marks = false,
	className,
}: {
	token: VTTToken;
	kind: FallenKind;
	/** Mostra também a contagem, para quem conduz a mesa. */
	marks?: boolean;
	className?: string;
}) {
	// As duas fontes da ficha: a da campanha e a cópia da peça.
	useRPGStore((state) => state.characters);
	useVTTStore((state) => state.tokenSheets?.[token.id]);
	const rolling = useDeathRollInAir(token.characterId ?? null);
	const saves =
		kind === "down" && !rolling ? tokenDeathSaves(token.id) : undefined;
	return (
		<span
			className={cn(
				"text-xs font-medium",
				kind === "down" && deathState(saves) !== "stable"
					? "text-destructive"
					: kind === "down"
						? "text-emerald-400"
						: "text-muted-foreground",
				className,
			)}
		>
			{fallenLabel(kind, saves)}
			{marks && saves && deathState(saves) === "dying" && (
				<DeathSaveMarks saves={saves} />
			)}
		</span>
	);
}
