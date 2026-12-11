import { useId, useRef, useState } from "react";
import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { NumberDetail } from "@/components/character-sheet/view/number-detail";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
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
import { VTTTargetedDamage } from "./vtt-targeted-damage";

const unconfirmedRoll =
	"A mesa não confirmou a rolagem. Confira o histórico antes de rolar de novo.";

function publicAttackLabel(label: string, target?: string) {
	const suffix =
		[" · Dano", " · Ataque"].find((item) => label.endsWith(item)) ?? "";
	const action = suffix ? label.slice(0, -suffix.length) : label;
	const shortTarget =
		target && target.length > 32 ? `${target.slice(0, 31).trimEnd()}…` : target;
	const targetLabel = shortTarget ? ` → ${shortTarget}` : "";
	return (
		action.slice(0, 80 - suffix.length - targetLabel.length).trimEnd() +
		targetLabel +
		suffix
	);
}

type BoardAttackProps = {
	scene: Pick<VTTScene, "campaignId" | "id">;
	token: VTTToken;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
	targeting?: {
		open: boolean;
		targetId: string | null;
		candidates: readonly StudioToken[];
		onOpenChange: (open: boolean) => void;
		onPickOnBoard: () => void;
		onTargetChange: (id: string | null) => void;
	};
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
	targeting,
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
	const [result, setResult] = useState<{
		text: string;
		scope: string;
		rollId?: string;
	} | null>(null);
	const [error, setError] = useState<string | null>(null);
	const privateToken = token.layer === "gm" || token.isHidden;
	const targetControlId = useId();
	const targetId = targeting?.targetId;
	const target = targeting?.candidates.find(
		(candidate) => candidate.id === targetId,
	);
	const targetUnavailable = Boolean(targetId && !target);
	if (attacks.length === 0 && !hasSpellAttack) return null;

	async function roll(label: string, formula: string, damage = false) {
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
		const liveTarget = targetId
			? board.tokens.find(
					(item) =>
						item.id === targetId &&
						item.sceneId === scene.id &&
						item.layer !== "map",
				)
			: null;
		if (
			targetId &&
			(!target ||
				!liveTarget ||
				(!board.isGM && (liveTarget.isHidden || liveTarget.layer === "gm")))
		) {
			setError("O alvo saiu da sua visão. Escolha um alvo visível.");
			return;
		}
		const parsed = tryParseDiceFormula(formula);
		if (!parsed) {
			setError("A fórmula desta ação precisa ser revisada na ficha.");
			return;
		}

		setError(null);
		setResult(null);
		const show = (total: number, scope: string, rollId?: string) =>
			setResult({
				text: `${label}: ${total}`,
				rollId,
				scope:
					target && liveTarget ? `${scope} · Alvo: ${liveTarget.name}` : scope,
			});
		if (useRollStore.getState().status !== "ready") {
			const local = rollDiceLocally(parsed.formula);
			if (local) show(local.total, "Só nesta tela");
			return;
		}
		pending.current = true;
		setRolling(true);
		const secret =
			live.isHidden ||
			live.layer === "gm" ||
			liveTarget?.isHidden === true ||
			liveTarget?.layer === "gm";
		const characterId =
			live.hasIndependentSheet || secret ? null : (live.characterId ?? null);
		try {
			const rolled = await rollOnTable({
				campaignId: scene.campaignId,
				sceneId: scene.id,
				formula: parsed.formula,
				secret,
				characterId,
				...(damage &&
					liveTarget && {
						targetedDamage: {
							sceneId: scene.id,
							attackerId: live.id,
							targetId: liveTarget.id,
						},
					}),
				// A entrada pública ainda tem rótulo, mesmo quando a jogada é secreta.
				label: secret
					? undefined
					: publicAttackLabel(
							characterId ? label : `${live.name} · ${label}`,
							liveTarget?.name,
						),
			});
			if (rolled.ok)
				show(
					rolled.total,
					rolled.secret ? "Segredo do mestre" : "No histórico da mesa",
					damage && liveTarget ? rolled.rollId : undefined,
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
			open={targeting?.open}
			onOpenChange={targeting?.onOpenChange}
			title="Ataques"
			subtitle={
				privateToken || target?.viewerHidden
					? `${token.name} · Rolagens secretas`
					: token.name
			}
		>
			<div
				className="min-w-0 space-y-2"
				data-vtt-focus-scope="board-attacks"
				aria-busy={busy}
			>
				{targeting && (
					<div className="space-y-2 rounded-lg bg-background/55 p-2">
						<label
							htmlFor={targetControlId}
							className="block text-xs font-medium"
						>
							Alvo
						</label>
						<Select
							id={targetControlId}
							value={target?.id ?? ""}
							disabled={busy}
							onChange={(event) => {
								setResult(null);
								setError(null);
								targeting.onTargetChange(event.target.value || null);
							}}
						>
							<option value="">
								{targetUnavailable ? "Alvo fora da visão" : "Sem alvo"}
							</option>
							{targeting.candidates.map((candidate) => (
								<option key={candidate.id} value={candidate.id}>
									{candidate.name}
								</option>
							))}
						</Select>
						{targetUnavailable && (
							<Button
								type="button"
								variant="outline"
								size="touch"
								onClick={() => targeting.onTargetChange(null)}
							>
								Limpar alvo
							</Button>
						)}
						{targeting.candidates.length > 0 && (
							<Button
								type="button"
								variant="ghost"
								size="touch"
								disabled={busy}
								className="w-full"
								onClick={() => {
									setError(null);
									setResult(null);
									targeting.onPickOnBoard();
								}}
							>
								Escolher no mapa
							</Button>
						)}
					</div>
				)}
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
									disabled={busy || targetUnavailable}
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
									disabled={busy || targetUnavailable}
									title={attack.formula}
									aria-label={`Rolar dano de ${attack.name}`}
									onClick={() =>
										void roll(`${attack.name} · Dano`, attack.formula, true)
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
								disabled={busy || targetUnavailable}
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
					<div className="rounded-lg border border-border bg-card px-3 py-2">
						<output className="block">
							<span className="block text-sm font-semibold tabular-nums">
								{result.text}
							</span>
							<span className="block text-xs text-muted-foreground">
								{result.scope}
							</span>
						</output>
						{result.rollId && (
							<VTTTargetedDamage
								key={result.rollId}
								rollId={result.rollId}
								sceneId={scene.id}
							/>
						)}
					</div>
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
