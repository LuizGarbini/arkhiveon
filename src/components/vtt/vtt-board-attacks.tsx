import { useRef, useState } from "react";
import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { NumberDetail } from "@/components/character-sheet/view/number-detail";
import { Button, buttonVariants } from "@/components/ui/button";
import { DAMAGE_TYPE_LABELS, formatModifier } from "@/core/rules";
import type { Character } from "@/lib/store/types";
import { SYSTEM_CONFIG } from "@/lib/systems";
import {
	canonicalDiceFormula,
	rollDiceLocally,
	tryParseDiceFormula,
} from "@/lib/vtt/dice";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useSheetWeaponAttacks } from "./sheet/use-sheet-weapon-attacks";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";

const unconfirmedRoll =
	"A mesa não confirmou a rolagem. Confira o histórico antes de rolar de novo.";

function publicAttackLabel(label: string) {
	const suffix = " · Dano";
	return label.endsWith(suffix) && label.length > 80
		? label.slice(0, 80 - suffix.length).trimEnd() + suffix
		: label;
}

type BoardAttackProps = {
	scene: Pick<VTTScene, "campaignId" | "id">;
	token: VTTToken;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
};

export function VTTBoardAttacks(props: BoardAttackProps) {
	const { character } = useVTTSheetTarget(props.token.id);
	return character ? (
		<BoardAttackPanel {...props} character={character} />
	) : null;
}

function BoardAttackPanel({
	scene,
	token,
	userId,
	characterOwners,
	character,
}: BoardAttackProps & { character: Character }) {
	const stats = useCombatStats(character);
	const attacks = useSheetWeaponAttacks(character, stats, stats.itemsById);
	const spellAttack = stats.spellAttack;
	const hasSpellAttack =
		spellAttack.total !== 0 || spellAttack.parts.length > 0;
	const faces = Number(
		(SYSTEM_CONFIG[character.system]?.defaultDice ?? "d20").slice(1),
	);
	const loading = useRollStore((state) => state.status === "loading");
	const [rolling, setRolling] = useState(false);
	const pending = useRef(false);
	const [result, setResult] = useState<{ text: string; scope: string } | null>(
		null,
	);
	const [error, setError] = useState<string | null>(null);
	const privateToken = token.layer === "gm" || token.isHidden;
	if (attacks.length === 0 && !hasSpellAttack) return null;

	async function roll(label: string, formula: string) {
		if (pending.current || useRollStore.getState().status === "loading") return;
		const board = useVTTStore.getState();
		const live = board.tokens.find((item) => item.id === token.id);
		if (
			!live ||
			board.activeSceneId !== scene.id ||
			live.sceneId !== scene.id ||
			board.activeTool !== "select" ||
			board.selectedTokenIds[0] !== live.id ||
			(!board.isGM && (live.isHidden || live.layer === "gm")) ||
			!canControlVTTToken(
				live,
				userId,
				board.isGM || board.isCoGM,
				characterOwners,
			)
		) {
			setError("Selecione um token que você controla para rolar.");
			return;
		}
		const parsed = tryParseDiceFormula(formula);
		if (!parsed) {
			setError("A fórmula desta ação precisa ser revisada na ficha.");
			return;
		}

		setError(null);
		setResult(null);
		const show = (total: number, scope: string) =>
			setResult({ text: `${label}: ${total}`, scope });
		if (useRollStore.getState().status !== "ready") {
			const local = rollDiceLocally(parsed.formula);
			if (local) show(local.total, "Só nesta tela");
			return;
		}
		pending.current = true;
		setRolling(true);
		const secret = live.isHidden || live.layer === "gm";
		const characterId =
			live.hasIndependentSheet || secret ? null : (live.characterId ?? null);
		try {
			const rolled = await rollOnTable({
				campaignId: scene.campaignId,
				sceneId: scene.id,
				formula: parsed.formula,
				secret,
				characterId,
				// A entrada pública ainda tem rótulo, mesmo quando a jogada é secreta.
				label: secret
					? undefined
					: publicAttackLabel(characterId ? label : `${live.name} · ${label}`),
			});
			if (rolled.ok)
				show(
					rolled.total,
					secret ? "Segredo do mestre" : "No histórico da mesa",
				);
			else setError(unconfirmedRoll);
		} catch {
			setError(unconfirmedRoll);
		} finally {
			pending.current = false;
			setRolling(false);
		}
	}

	const busy = loading || rolling;
	return (
		<NumberDetail
			triggerText="Ataques"
			triggerLabel={`Ataques de ${token.name}`}
			triggerClassName={buttonVariants({
				variant: "outline",
				size: "touch",
				className: "rounded-xl px-2.5 text-xs",
			})}
			title="Ataques"
			subtitle={privateToken ? `${token.name} · Rolagens secretas` : token.name}
		>
			<div
				className="min-w-0 space-y-2"
				data-vtt-focus-scope="board-attacks"
				aria-busy={busy}
			>
				<ul className="max-h-[min(285px,45dvh)] divide-y divide-border overflow-y-auto overscroll-contain">
					{attacks.map(({ attack, ranged }) => (
						<li key={attack.itemId} className="py-2 first:pt-0">
							<p className="break-words text-sm font-semibold">{attack.name}</p>
							<p className="text-xs text-muted-foreground">
								{[
									...attack.types.map((kind) =>
										DAMAGE_TYPE_LABELS[kind].toLowerCase(),
									),
									...(ranged ? ["usa munição"] : []),
								].join(" · ")}
							</p>
							<div className="mt-2 grid grid-cols-2 gap-2">
								<Button
									type="button"
									size="touch"
									variant="outline"
									className="min-w-0 px-2 text-xs tabular-nums"
									disabled={busy}
									aria-label={`Rolar acerto de ${attack.name}`}
									onClick={() =>
										void roll(
											`${attack.name} · Ataque`,
											canonicalDiceFormula(1, faces, attack.attackBonus),
										)
									}
								>
									Acerto {formatModifier(attack.attackBonus)}
								</Button>
								<Button
									type="button"
									size="touch"
									variant="secondary"
									className="min-w-0 px-2 text-xs tabular-nums"
									disabled={busy}
									title={attack.formula}
									aria-label={`Rolar dano de ${attack.name}`}
									onClick={() =>
										void roll(`${attack.name} · Dano`, attack.formula)
									}
								>
									<span className="truncate">Dano {attack.formula}</span>
								</Button>
							</div>
						</li>
					))}
					{hasSpellAttack && (
						<li className="py-2 first:pt-0">
							<Button
								type="button"
								size="touch"
								variant="outline"
								className="w-full text-xs tabular-nums"
								disabled={busy}
								onClick={() =>
									void roll(
										"Ataque de magia",
										canonicalDiceFormula(1, faces, spellAttack.total),
									)
								}
							>
								Ataque de magia {formatModifier(spellAttack.total)}
							</Button>
						</li>
					)}
				</ul>
				{error && (
					<p role="alert" className="text-xs text-destructive">
						{error}
					</p>
				)}
				{result && (
					<output className="block rounded-lg border border-border bg-card px-3 py-2">
						<span className="block text-sm font-semibold tabular-nums">
							{result.text}
						</span>
						<span className="block text-xs text-muted-foreground">
							{result.scope}
						</span>
					</output>
				)}
				{busy && (
					<output className="text-xs text-muted-foreground">
						{rolling ? "Rolando…" : "Sincronizando histórico…"}
					</output>
				)}
			</div>
		</NumberDetail>
	);
}
