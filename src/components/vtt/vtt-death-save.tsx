import { HeartCrack } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { saveCharacterResources } from "@/lib/character-resources";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import {
	saveLinkedCharacterHp,
	selectLinkedSheetHpStamp,
} from "@/lib/vtt/character-hp";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { deathState, usesDeathSaves } from "@/lib/vtt/death-save";
import { fallenKind } from "@/lib/vtt/fallen";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { DeathSaveMarks } from "./death-save-marks";
import { useDeathRoll } from "./use-death-roll";
import { ownsPlayableToken } from "./use-player-turn";

const NO_SAVES = { successes: 0, failures: 0 };

/** Convite para testar contra a morte, só para quem joga com o personagem caído. */
export function VTTDeathSave({
	characterOwners,
}: {
	characterOwners: readonly VTTCharacterOwner[];
}) {
	const { user } = useAuth();
	const staff = useVTTStore((state) => state.isGM || state.isCoGM);
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const tokens = useVTTStore((state) => state.tokens);
	const characters = useRPGStore((state) => state.characters);
	if (staff || !sceneId || !characters?.length) return null;
	for (const token of tokens) {
		if (
			!token.characterId ||
			token.hasIndependentSheet ||
			!ownsPlayableToken(token, sceneId, user?.id, characterOwners)
		)
			continue;
		const character = characters.find(({ id }) => id === token.characterId);
		if (!character || !usesDeathSaves(character.system)) continue;
		const stamp = selectLinkedSheetHpStamp(characters, character.id);
		if (!fallenKind(token, stamp)) continue;
		return (
			<DeathSaveCard
				key={`${sceneId}:${token.id}`}
				tokenId={token.id}
				sceneId={sceneId}
				character={character}
			/>
		);
	}
	return null;
}

function DeathSaveCard({
	tokenId,
	sceneId,
	character,
}: {
	tokenId: string;
	sceneId: string;
	character: Character;
}) {
	const campaignId = useRPGStore((state) => state.activeCampaignId);
	const round = useCombatStore((state) =>
		state.sceneId === sceneId ? state.round : null,
	);
	const onTurn = useCombatStore((state) =>
		state.combatants.some(
			(row) => row.id === state.turnId && row.tokenId === tokenId,
		),
	);
	const saves = character.deathSaves ?? NO_SAVES;
	const death = useDeathRoll({
		campaignId,
		sceneId,
		characterId: character.id,
		saves,
		mark: (deathSaves) =>
			saveCharacterResources({
				characterId: character.id,
				changes: { deathSaves },
				isStaff: false,
			}).then((result) => result.ok),
		revive: () =>
			saveLinkedCharacterHp({
				characterId: character.id,
				current: 1,
				canEditMax: false,
			}),
	});
	const state = deathState(death.shown);
	const turn = `${round}`;
	const rolledNow = round !== null && death.last?.turn === turn;
	const waiting = round !== null && !onTurn;
	const name = character.characterName;
	const text =
		state === "dead"
			? `Combine com o mestre o que acontece com ${name}.`
			: state === "stable"
				? "Estável. Sem novos testes até levar dano ou receber cura."
				: rolledNow && death.last
					? `${death.last.text} (${death.last.natural}).`
					: waiting
						? "Na sua vez, role um d20: 10 ou mais é sucesso."
						: "Role um d20: 10 ou mais é sucesso.";
	return (
		<section
			aria-label={`${name} está caído`}
			data-vtt-death-save=""
			className="pointer-events-auto absolute inset-x-3 bottom-[max(9.25rem,var(--vtt-saves-clearance,0px))] z-[25] mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-destructive/55 bg-card/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md sm:max-w-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200"
		>
			<div className="flex min-w-0 flex-1 basis-44 items-start gap-2.5">
				<HeartCrack
					aria-hidden="true"
					className="mt-0.5 size-5 shrink-0 text-destructive"
				/>
				<div className="min-w-0 space-y-1">
					<p className="font-display text-base leading-5 font-semibold text-foreground">
						{state === "dead"
							? "Três falhas"
							: state === "stable"
								? `${name} está estável`
								: "Você está caído"}
					</p>
					<p
						aria-live="polite"
						className="text-xs leading-4 text-muted-foreground"
					>
						{death.rolling ? "O dado está rolando…" : text}
					</p>
					<DeathSaveMarks saves={death.shown} />
					{death.error && (
						<p role="alert" className="text-xs text-destructive">
							{death.error}
						</p>
					)}
				</div>
			</div>
			{state === "dying" && !waiting && !rolledNow && (
				<Button
					type="button"
					size="touch"
					className="grow px-4 sm:grow-0"
					disabled={death.rolling}
					onClick={() => death.roll(turn)}
				>
					{death.rolling ? "Rolando…" : "Rolar contra a morte"}
				</Button>
			)}
		</section>
	);
}
