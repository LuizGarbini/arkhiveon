import { Hourglass } from "lucide-react";
import { useId, useRef, useState } from "react";
import {
	useCombatStats,
	useCombatSummary,
} from "@/components/character-sheet/use-linked-items";
import {
	NumberDetail,
	useIsPhone,
} from "@/components/character-sheet/view/number-detail";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type {
	StudioAttackFeedback,
	StudioAttackOutcome,
} from "@/components/vtt-v2/studio-attack-aim";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import {
	DAMAGE_TYPE_LABELS,
	formatDamageFormula,
	formatModifier,
} from "@/core/rules";
import type { Character } from "@/lib/store/types";
import { SYSTEM_CONFIG } from "@/lib/systems";
import { type AttackDistance, weaponRangeStatus } from "@/lib/vtt/attack-range";
import {
	canonicalDiceFormula,
	D20_ROLL_MODES,
	type D20RollMode,
	rollDiceLocally,
	tryParseDiceFormula,
} from "@/lib/vtt/dice";
import { postChat, rollOnTable } from "@/lib/vtt/feed-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { offerNextStep, useRollNextStep } from "@/lib/vtt/roll-next-step";
import { rollStopped } from "@/lib/vtt/roll-reveal";
import { useRollStore } from "@/lib/vtt/roll-store";
import { formatDistance } from "@/lib/vtt/ruler-path";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useSheetWeaponAttacks } from "./sheet/use-sheet-weapon-attacks";
import { useOffTurn } from "./use-off-turn";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";
import { attackSheet, type BattleView, VTTAttackDock } from "./vtt-attack-dock";
import { VTTSpellDamage } from "./vtt-spell-damage";
import { VTTTargetedDamage } from "./vtt-targeted-damage";

type CriticalSource =
	| { kind: "manual" | "spell" }
	| { kind: "weapon"; weaponId: string };

function revealResult(node: HTMLDivElement | null) {
	if (!node || typeof ResizeObserver === "undefined") return;
	// No celular a folha rola por inteiro. No desktop, só o corpo do painel.
	// A revisão muda de altura quando abre a prévia de PV.
	const viewport =
		node.closest<HTMLElement>('[data-slot="dialog-content"]') ??
		node.parentElement;
	if (!viewport) return;
	const observer = new ResizeObserver(() => {
		const panel = viewport.getBoundingClientRect();
		const card = node.getBoundingClientRect();
		if (card.bottom > panel.bottom && card.top > panel.top)
			viewport.scrollTop += Math.min(
				card.bottom - panel.bottom + 8,
				card.top - panel.top,
			);
	});
	observer.observe(node);
	observer.observe(viewport);
	return () => observer.disconnect();
}

type BoardWeapon = ReturnType<typeof useSheetWeaponAttacks>[number]["attack"];

function weaponDamage(attack: BoardWeapon, critical: boolean) {
	return {
		label: critical
			? `${attack.name} (crítico) · Dano`
			: `${attack.name} · Dano`,
		formula: critical
			? formatDamageFormula(
					attack.byType.flatMap(({ dice }) =>
						dice.map(({ count, sides }) => ({ count: count * 2, sides })),
					),
					attack.byType.reduce((total, part) => total + part.flat, 0),
				)
			: attack.formula,
		kind: critical ? ("critical" as const) : ("damage" as const),
	};
}

const reportedOutcomes = {
	hit: "Acerto",
	miss: "Erro",
	critical: "Crítico",
} satisfies Record<StudioAttackOutcome, string>;

const coverOptions = [
	{ bonus: 0, label: "Sem cobertura" },
	{ bonus: 2, label: "Meia (+2)" },
	{ bonus: 5, label: "¾ (+5)" },
];
const unconfirmedRoll =
	"A mesa não confirmou a rolagem. Confira o histórico antes de rolar de novo.";

function publicAttackLabel(label: string, target?: string) {
	const suffix =
		[" (crítico) · Dano", " · Dano", " · Ataque"].find((item) =>
			label.endsWith(item),
		) ?? "";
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
	manualSystem?: "dnd5e" | "dnd2024";
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
	targeting?: {
		open: boolean;
		targetId: string | null;
		candidates: readonly StudioToken[];
		targetDistance?: AttackDistance;
		obstructed?: boolean;
		sightWarning?: string;
		onOpenChange: (open: boolean) => void;
		onPickOnBoard: () => void;
		onTargetChange: (id: string | null) => void;
		approaches?: ReadonlyMap<string, { cost: number }> | null;
		onApproach?: (itemId: string) => void;
		onReviewTarget?: (id: string) => void;
		onFrameTarget?: (id: string) => void;
		onResolved?: (
			targetId: string,
			outcome: StudioAttackFeedback["outcome"],
			projectile?: StudioAttackFeedback["projectile"],
		) => void;
	};
};

export function VTTBoardAttacks(props: BoardAttackProps) {
	const { character } = useVTTSheetTarget(props.token.id);
	if (character) return <EquippedAttacks {...props} character={character} />;
	const { token, manualSystem } = props;
	if (
		!manualSystem ||
		token.characterId ||
		token.hasIndependentSheet ||
		token.layer === "map"
	)
		return null;
	return <BoardAttackPanel {...props} system={manualSystem} attacks={[]} />;
}

function EquippedAttacks({
	character,
	...props
}: BoardAttackProps & { character: Character }) {
	const stats = useCombatStats(character);
	const attacks = useSheetWeaponAttacks(character, stats, stats.itemsById);
	const { spellAttack } = stats;
	return (
		<BoardAttackPanel
			{...props}
			system={character.system}
			attacks={attacks}
			spellBonus={
				spellAttack.total !== 0 || spellAttack.parts.length
					? spellAttack.total
					: undefined
			}
		/>
	);
}

function BoardAttackPanel({
	scene,
	token,
	userId,
	characterOwners,
	system,
	attacks,
	spellBonus,
	targeting,
}: BoardAttackProps & {
	system: Character["system"];
	attacks: ReturnType<typeof useSheetWeaponAttacks>;
	spellBonus?: number;
}) {
	const faces = Number((SYSTEM_CONFIG[system]?.defaultDice ?? "d20").slice(1));
	const clearSight = !targeting?.obstructed && !targeting?.sightWarning;
	const loading = useRollStore((state) => state.status === "loading");
	const [rolling, setRolling] = useState(false);
	const [attackMode, setAttackMode] = useState<D20RollMode>("normal");
	const pending = useRef(false);
	const nextDamage = useRef<(() => void) | null>(null);
	const mobile = useIsPhone();
	const [view, setView] = useState<BattleView>("attacks");
	const dismissal = useRef(0);

	const [nextCritical, setNextCritical] = useState<
		({ target: string } & CriticalSource) | null
	>(null);
	const [spellFormula, setSpellFormula] = useState("");
	const [lastResult, setResult] = useState<{
		targetId?: string;
		text: string;
		total: number;
		damage: boolean;
		scope: string;
		rollId?: string;
		attack?: {
			source: { kind: "weapon"; weaponId: string } | { kind: "spell" };
			targetId: string;
			missed: boolean;
		};
		natural?: number;
		reportedOutcome?: StudioAttackOutcome;
		defense?: { targetId: string; outcome: string; armorClass: number };
	} | null>(null);
	const [error, setError] = useState<string | null>(null);
	const staff = useVTTStore((state) => state.isGM || state.isCoGM);
	const [cover, setCover] = useState<{
		targetId: string;
		bonus: number;
	} | null>(null);
	const offTurn = useOffTurn(scene.id, token.id);
	const privateToken = token.layer === "gm" || token.isHidden;
	const targetControlId = useId();
	const manualModifierId = useId();
	const physicalTotalId = useId();
	const physicalOutcomeId = useId();
	const [physicalOpen, setPhysicalOpen] = useState(false);
	const [physicalTotal, setPhysicalTotal] = useState("");
	const [reportedOutcome, setReportedOutcome] = useState<{
		targetId?: string | null;
		outcome: StudioAttackOutcome;
	}>();
	const reportedTotal = /^[+-]?\d{1,4}$/.test(physicalTotal.trim())
		? Number(physicalTotal)
		: null;
	const [manualModifier, setManualModifier] = useState("0");
	const targetId = targeting?.targetId;
	const physicalOutcome =
		reportedOutcome?.targetId === targetId
			? reportedOutcome?.outcome
			: undefined;
	const target = targeting?.candidates.find(
		(candidate) => candidate.id === targetId,
	);
	const targetUnavailable = Boolean(targetId && !target);
	const result = lastResult?.targetId === target?.id ? lastResult : null;
	const usesD20Crits = system === "dnd2024" || system === "dnd5e";
	const { character: defender } = useVTTSheetTarget(
		staff && usesD20Crits ? (target?.id ?? null) : null,
	);
	const defense = useCombatSummary(
		defender?.system === "dnd2024" || defender?.system === "dnd5e"
			? defender
			: undefined,
	);
	const baseArmorClass = defense?.armorClass ?? 0;
	const coverBonus = cover && cover.targetId === target?.id ? cover.bonus : 0;
	const canRollCritical =
		usesD20Crits &&
		(attacks.length > 0 || (spellBonus !== undefined && !!targetId));
	const criticalScope = targetId ?? "";
	const critical =
		canRollCritical && nextCritical?.target === criticalScope
			? nextCritical
			: null;
	const weaponIsCritical = (id: string) =>
		critical?.kind === "manual" ||
		(critical?.kind === "weapon" && critical.weaponId === id);
	const needsManualAttack = attacks.length === 0 && spellBonus === undefined;
	if (needsManualAttack && !usesD20Crits) return null;
	const modifier = manualModifier.trim();
	const manualFormula = /^[+-]?\d{1,6}$/.test(modifier)
		? canonicalDiceFormula(1, 20, Number(modifier))
		: null;

	async function roll(
		label: string,
		formula: string,
		kind: "attack" | "damage" | "critical" = "attack",
		{
			weaponId,
			reported,
			spell,
		}: {
			weaponId?: string;
			reported?: { total: number; outcome?: StudioAttackOutcome };
			spell?: "direct" | "ranged";
		} = {},
	) {
		if (pending.current || useRollStore.getState().status === "loading") return;
		const damage = kind !== "attack";
		const rangedWeapon =
			weaponId &&
			attacks.some(
				({ attack, ranged }) => attack.itemId === weaponId && ranged,
			);
		const projectile: StudioAttackFeedback["projectile"] = damage
			? undefined
			: spell === "ranged"
				? "spell"
				: rangedWeapon
					? true
					: undefined;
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
		const keep =
			kind === "attack" && usesD20Crits && attackMode !== "normal"
				? attackMode
				: null;
		const parsed = tryParseDiceFormula(
			keep ? formula.replace(/^1d20/, `2d20${keep}`) : formula,
		);
		if (!parsed) {
			setError(
				kind === "critical"
					? "O dano crítico ultrapassa os limites de rolagem da mesa."
					: "A fórmula desta ação precisa ser revisada na ficha.",
			);
			return;
		}

		setError(null);
		const version = dismissal.current;
		const watch = targeting?.open && liveTarget && target;
		if (watch) {
			// No computador só o resultado fica, numa faixa baixa no rodapé.
			setView(mobile ? "map" : "details");
			// No celular a folha cobria a luta; no computador a cena já está à vista.
			if (mobile && !damage) targeting.onFrameTarget?.(watch.id);
		}
		function failed(message: string) {
			if (version !== dismissal.current) return;
			setError(message);
			setView("attacks");
		}
		if (!damage || result?.attack?.source.kind !== "spell") setResult(null);
		const show = (
			total: number,
			scope: string,
			rollId?: string,
			sharedAttack = false,
			sharedProjectile = false,
		) => {
			if (version !== dismissal.current) return;
			const natural =
				reported === undefined &&
				kind === "attack" &&
				usesD20Crits &&
				(parsed.count === 1 || parsed.keep) &&
				parsed.faces === 20
					? total - parsed.modifier
					: undefined;
			if (kind === "critical") {
				setNextCritical(null);
			} else if (kind === "attack") {
				setAttackMode("normal");
				setSpellFormula("");
				setNextCritical((prepared) => {
					if (natural === 20 && liveTarget && spell && clearSight)
						return { target: criticalScope, kind: "spell" };
					if (natural === 20 && weaponId)
						return { target: criticalScope, kind: "weapon", weaponId };
					return prepared?.kind === "manual" ? prepared : null;
				});
			}
			const armorClass = baseArmorClass + coverBonus;
			const assessed =
				target && natural !== undefined && baseArmorClass > 0 && clearSight
					? {
							targetId: target.id,
							armorClass,
							outcome:
								natural === 20
									? "Acerto crítico"
									: natural === 1
										? "Falha automática"
										: total < armorClass
											? "Errou pela CA"
											: "Acertou pela CA",
						}
					: undefined;
			if (liveTarget && reported?.outcome && clearSight)
				targeting?.onResolved?.(liveTarget.id, reported.outcome);
			if (liveTarget && natural !== undefined && clearSight) {
				const outcome =
					natural === 20
						? "critical"
						: natural === 1 || (assessed && total < armorClass)
							? "miss"
							: assessed
								? "hit"
								: undefined;
				if (
					!sharedProjectile &&
					(!sharedAttack || (natural !== 1 && natural !== 20))
				) {
					const feedback = outcome ?? (projectile ? "targeted" : undefined);
					if (feedback)
						targeting?.onResolved?.(liveTarget.id, feedback, projectile);
				}
			}
			setResult({
				targetId: liveTarget?.id,
				total,
				damage,
				defense: assessed,
				attack:
					kind === "attack" && (weaponId || spell) && liveTarget && clearSight
						? {
								source: weaponId
									? { kind: "weapon", weaponId }
									: { kind: "spell" },
								targetId: liveTarget.id,
								missed:
									natural === 1 ||
									(assessed !== undefined &&
										natural !== 20 &&
										total < armorClass),
							}
						: undefined,
				natural: natural === 1 || natural === 20 ? natural : undefined,
				reportedOutcome: reported?.outcome,
				text: `${label}: ${total}`,
				rollId,
				scope:
					target && liveTarget ? `${scope} · Alvo: ${liveTarget.name}` : scope,
			});
		};
		if (reported !== undefined) {
			const privateContext =
				live.isHidden ||
				live.layer === "gm" ||
				liveTarget?.isHidden ||
				liveTarget?.layer === "gm" ||
				board.scenes.some((item) => item.id === scene.id && !item.isActive);
			if (privateContext) {
				show(reported.total, "Só nesta tela");
				setPhysicalTotal("");
				setReportedOutcome(undefined);
				return;
			}
			pending.current = true;
			setRolling(true);
			try {
				const entry = await postChat({
					campaignId: scene.campaignId,
					sceneId: scene.id,
					characterId: live.hasIndependentSheet
						? null
						: (live.characterId ?? null),
					message: `Dado físico · ${live.name.slice(0, 60)}${liveTarget ? ` → ${liveTarget.name.slice(0, 60)}` : ""} · Ataque informado ${reported.total}${reported.outcome ? ` · ${reportedOutcomes[reported.outcome]}` : ""}`,
				});
				if (entry.ok) {
					show(reported.total, "No histórico da mesa");
					setPhysicalTotal("");
					setReportedOutcome(undefined);
				} else failed("O total informado não foi registrado no histórico.");
			} catch {
				failed("Confira o histórico antes de enviar esse total novamente.");
			} finally {
				pending.current = false;
				setRolling(false);
			}
			return;
		}

		if (useRollStore.getState().status !== "ready") {
			const local = rollDiceLocally(parsed.formula);
			if (local) show(local.total, "Só nesta tela");
			else failed("Confira a fórmula antes de rolar de novo.");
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
				...(!damage &&
				usesD20Crits &&
				!secret &&
				clearSight &&
				liveTarget &&
				parsed.faces === 20 &&
				(parsed.count === 1 || parsed.keep)
					? {
							targetedAttack: {
								sceneId: scene.id,
								attackerId: live.id,
								targetId: liveTarget.id,
								...(projectile && {
									projectile,
									resolveLocalOutcome: (total: number) =>
										baseArmorClass > 0
											? total < baseArmorClass + coverBonus
												? ("miss" as const)
												: ("hit" as const)
											: undefined,
								}),
							},
						}
					: {}),
				// A entrada pública ainda tem rótulo, mesmo quando a jogada é secreta.
				label: secret
					? undefined
					: publicAttackLabel(
							characterId ? label : `${live.name} · ${label}`,
							liveTarget?.name,
						),
			});
			if (rolled.ok) {
				// O dado decide na mesa: nada aparece aqui antes de ele parar.
				await rollStopped(rolled.rollId);
				show(
					rolled.total,
					rolled.secret ? "Segredo do mestre" : "No histórico da mesa",
					damage && liveTarget ? rolled.rollId : undefined,
					rolled.sharedAttack,
					rolled.sharedProjectile,
				);
				const missed =
					staff && baseArmorClass > 0
						? rolled.total < baseArmorClass + coverBonus
						: false;
				const natural = usesD20Crits ? rolled.total - parsed.modifier : 0;
				if (
					!damage &&
					weaponId &&
					liveTarget &&
					clearSight &&
					version === dismissal.current &&
					natural !== 1 &&
					(natural === 20 || !missed)
				)
					offerNextStep({
						rollId: rolled.rollId,
						label:
							natural === 20 || critical?.kind === "manual"
								? "Rolar dano crítico"
								: "Rolar dano",
						run: () => nextDamage.current?.(),
					});
			} else failed(unconfirmedRoll);
		} catch {
			failed(unconfirmedRoll);
		} finally {
			pending.current = false;
			setRolling(false);
		}
	}

	const busy = loading || rolling;
	const source =
		result?.attack &&
		result.attack.targetId === target?.id &&
		!result.attack.missed &&
		clearSight
			? result.attack.source
			: undefined;
	const followUp =
		source?.kind === "weapon"
			? attacks.find(({ attack }) => attack.itemId === source.weaponId)?.attack
			: undefined;
	const followUpCritical = Boolean(
		followUp && weaponIsCritical(followUp.itemId),
	);
	const spellCritical =
		critical?.kind === "manual" || critical?.kind === "spell";
	function rollDamage(attack: BoardWeapon, isCritical: boolean) {
		const { label, formula, kind } = weaponDamage(attack, isCritical);
		void roll(label, formula, kind);
	}
	nextDamage.current =
		followUp && !busy && !targetUnavailable
			? () => rollDamage(followUp, followUpCritical)
			: null;
	function changeOpen(open: boolean) {
		if (!open) {
			dismissal.current++;
			// Sem o painel, a bandeja não tem mais dano para rolar.
			useRollNextStep.setState({ step: null });
			setNextCritical(null);
			setCover(null);
			setResult(null);
			setView("attacks");
		}
		targeting?.onOpenChange(open);
	}
	const resultCard = result && (
		<div
			ref={revealResult}
			className="min-w-0 rounded-lg border border-border bg-card px-3 py-2 [overflow-wrap:anywhere] sm:px-1.5"
		>
			<output className="block">
				<span className="block text-sm font-semibold tabular-nums">
					{result.text}
				</span>
				{result.natural && (
					<span className="block text-xs font-semibold text-foreground">
						{result.natural} natural
					</span>
				)}
				{result.reportedOutcome && (
					<span className="block text-xs font-semibold text-foreground">
						{reportedOutcomes[result.reportedOutcome]}
					</span>
				)}
				{staff && result.defense?.targetId === target?.id && result.defense && (
					<span className="block text-xs font-semibold text-primary tabular-nums">
						{result.defense.outcome} · CA {result.defense.armorClass}
					</span>
				)}
				<span className="block text-xs text-muted-foreground">
					{result.scope}
				</span>
			</output>
			{(followUp || source?.kind === "spell") && (
				<div className="mt-2 space-y-1">
					{!result.defense && result.natural !== 20 && (
						<p className="text-xs text-muted-foreground">
							Role o dano depois de confirmar o acerto com a mesa.
						</p>
					)}
					{followUp ? (
						<Button
							type="button"
							size="touch"
							className="w-full"
							disabled={busy || targetUnavailable}
							onClick={() => rollDamage(followUp, followUpCritical)}
						>
							{followUpCritical
								? "Rolar dano crítico do ataque"
								: "Rolar dano do ataque"}
						</Button>
					) : (
						<VTTSpellDamage
							value={spellFormula}
							onChange={setSpellFormula}
							critical={spellCritical}
							busy={busy || targetUnavailable}
							onRoll={(formula) =>
								void roll(
									spellCritical ? "Magia (crítico) · Dano" : "Magia · Dano",
									formula,
									spellCritical ? "critical" : "damage",
								)
							}
						/>
					)}
				</div>
			)}
			{result.rollId && (
				<VTTTargetedDamage
					key={result.rollId}
					rollId={result.rollId}
					showReviewHint
					sceneId={scene.id}
					onReviewTarget={targeting?.onReviewTarget}
				/>
			)}
		</div>
	);
	if (targeting?.open && view !== "attacks") {
		const outcome = result?.reportedOutcome
			? reportedOutcomes[result.reportedOutcome]
			: result?.natural === 20
				? "Crítico"
				: result?.natural === 1
					? "Erro"
					: staff && result?.defense
						? result.total < result.defense.armorClass
							? "Erro"
							: "Acerto"
						: undefined;
		const status = result
			? `${result.damage ? "Dano" : (outcome ?? "Ataque")} ${result.total}`
			: "Na mira";
		return (
			<VTTAttackDock
				name={target?.name}
				busy={busy}
				status={status}
				rollDamage={
					followUp && {
						label: followUpCritical ? "Dano crítico" : "Rolar dano",
						run: () => rollDamage(followUp, followUpCritical),
					}
				}
				damageRollId={result?.rollId}
				canPrepare={Boolean(followUp || source?.kind === "spell")}
				details={view === "details"}
				inline={!mobile}
				onView={setView}
				onClose={() => changeOpen(false)}
			>
				{resultCard}
			</VTTAttackDock>
		);
	}
	return (
		<NumberDetail
			mobileSheetProps={attackSheet}
			besideMap
			triggerText="Ataques"
			triggerLabel={`Ataques de ${token.name}`}
			triggerClassName={buttonVariants({
				variant: "outline",
				size: "touch",
				className: "rounded-xl px-2.5 text-xs",
			})}
			open={targeting?.open}
			onOpenChange={changeOpen}
			title="Ataques"
			subtitle={
				privateToken || target?.viewerHidden
					? `${token.name} · Rolagens secretas`
					: token.name
			}
		>
			<div
				className="min-w-0 space-y-2 sm:max-h-[min(72dvh,calc(100dvh-8rem))] sm:overflow-y-auto sm:overscroll-contain sm:px-0.5"
				data-vtt-focus-scope="board-attacks"
				data-vtt-attack-body=""
				aria-busy={busy}
			>
				{offTurn && (
					<output className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/55 px-2.5 py-2 text-xs text-foreground">
						<Hourglass
							aria-hidden="true"
							className="size-4 shrink-0 text-primary"
						/>
						<span>
							<strong className="font-semibold">
								{staff
									? `Não é a vez de ${token.name}.`
									: "Ainda não é a sua vez."}
							</strong>{" "}
							Siga se for uma reação.
						</span>
					</output>
				)}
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
								setNextCritical(null);
								setCover(null);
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
						{staff && target && baseArmorClass > 0 && clearSight && (
							<fieldset className="min-w-0 space-y-1">
								<legend className="text-xs font-medium">
									Cobertura do alvo
								</legend>
								<div className="flex flex-wrap gap-1">
									{coverOptions.map(({ bonus, label }) => (
										<Button
											key={bonus}
											type="button"
											size="touch"
											variant={coverBonus === bonus ? "secondary" : "ghost"}
											aria-pressed={coverBonus === bonus}
											disabled={busy}
											className="px-2 text-xs"
											onClick={() => setCover({ targetId: target.id, bonus })}
										>
											{label}
										</Button>
									))}
								</div>
							</fieldset>
						)}
						{target && targeting.targetDistance && (
							<output className="block text-xs tabular-nums text-muted-foreground">
								{formatDistance(
									targeting.targetDistance.distance,
									targeting.targetDistance.unit,
								)}
								{targeting.targetDistance.elevated
									? " com desnível"
									: " no plano"}
							</output>
						)}
						{target && targeting.sightWarning && (
							<output className="block text-xs text-muted-foreground">
								{targeting.sightWarning}
							</output>
						)}
						{target && targeting.obstructed && (
							<output className="block text-xs text-destructive">
								Uma barreira fechada cruza a mira no plano.
							</output>
						)}
						<div className="flex flex-wrap gap-1 empty:hidden">
							{target && targeting.onFrameTarget && (
								<Button
									type="button"
									variant="ghost"
									size="touch"
									className="grow px-2 text-xs"
									onClick={() => {
										targeting.onFrameTarget?.(target.id);
										if (mobile) setView("map");
									}}
								>
									Enquadrar combate
								</Button>
							)}
							{targetUnavailable && (
								<Button
									type="button"
									variant="outline"
									size="touch"
									onClick={() => {
										setNextCritical(null);
										setResult(null);
										targeting.onTargetChange(null);
									}}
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
									className="grow px-2 text-xs"
									onClick={() => {
										setError(null);
										setResult(null);
										setNextCritical(null);
										setCover(null);
										targeting.onPickOnBoard();
									}}
								>
									Escolher no mapa
								</Button>
							)}
						</div>
					</div>
				)}
				<div className="flex flex-wrap items-end gap-2 empty:hidden">
					{usesD20Crits && (
						<fieldset className="min-w-0 space-y-1">
							<legend className="text-xs font-medium">Próximo ataque</legend>
							<div className="flex flex-wrap gap-1">
								{D20_ROLL_MODES.map(({ value, label }) => (
									<Button
										key={value}
										type="button"
										size="touch"
										variant={attackMode === value ? "secondary" : "ghost"}
										aria-pressed={attackMode === value}
										disabled={busy}
										className="px-2 text-xs"
										onClick={() => setAttackMode(value)}
									>
										{label}
									</Button>
								))}
							</div>
						</fieldset>
					)}

					{canRollCritical && (
						<div className="flex flex-wrap items-center gap-x-2">
							<Button
								type="button"
								size="touch"
								variant={critical ? "secondary" : "outline"}
								aria-pressed={Boolean(critical)}
								disabled={busy || targetUnavailable}
								className="px-2.5 text-xs"
								onClick={() =>
									setNextCritical(
										critical ? null : { target: criticalScope, kind: "manual" },
									)
								}
							>
								Próximo dano crítico
							</Button>
							{critical && (
								<span className="text-xs text-muted-foreground">Dados ×2</span>
							)}
						</div>
					)}
				</div>
				{needsManualAttack && (
					<form
						className="flex flex-wrap items-end gap-2"
						onSubmit={(event) => {
							event.preventDefault();
							if (manualFormula && !busy && !targetUnavailable)
								void roll("Ataque manual", manualFormula);
						}}
					>
						<div className="min-w-24 flex-1 space-y-1">
							<label
								className="block text-xs font-medium"
								htmlFor={manualModifierId}
							>
								Bônus de ataque
							</label>
							<Input
								id={manualModifierId}
								value={manualModifier}
								maxLength={7}
								disabled={busy}
								className="min-h-11 tabular-nums"
								onChange={(event) => setManualModifier(event.target.value)}
							/>
						</div>
						<Button
							type="submit"
							size="touch"
							disabled={!manualFormula || busy || targetUnavailable}
						>
							Rolar ataque manual
						</Button>
					</form>
				)}

				<ul className="max-h-[min(285px,45dvh)] divide-y divide-border overflow-y-auto overscroll-contain">
					{attacks.map(({ attack, ranged, range, reach }) => {
						const rangeStatus =
							range && target && targeting?.targetDistance && usesD20Crits
								? weaponRangeStatus(range, targeting.targetDistance)
								: null;
						const approach = targeting?.approaches?.get(attack.itemId);
						const weaponCritical = weaponIsCritical(attack.itemId);
						const { formula } = weaponDamage(attack, Boolean(weaponCritical));
						const action = weaponCritical
							? `${attack.name} (crítico)`
							: attack.name;
						return (
							<li key={attack.itemId} className="py-2 first:pt-0">
								<p className="break-words text-sm font-semibold">
									{attack.name}
								</p>
								<p className="text-xs text-muted-foreground">
									{[
										...attack.types.map((kind) =>
											DAMAGE_TYPE_LABELS[kind].toLowerCase(),
										),
										...(ranged ? ["usa munição"] : []),
										...(range ? [`Alcance ${range}`] : []),
									].join(" · ")}
								</p>
								{reach &&
									usesD20Crits &&
									target &&
									targeting?.targetDistance &&
									weaponRangeStatus(reach, targeting.targetDistance) ===
										"outside" && (
										<p className="mt-1 text-xs font-medium text-destructive">
											Alvo fora do corpo a corpo ({reach})
										</p>
									)}
								{rangeStatus === "outside" && (
									<p className="mt-1 text-xs font-medium text-destructive">
										Alvo fora do alcance cadastrado
									</p>
								)}
								{rangeStatus === "long" && (
									<div className="mt-1 flex flex-wrap items-center gap-x-2">
										<p className="text-xs font-medium text-muted-foreground">
											Alvo a longo alcance
										</p>
										{attackMode !== "kl1" && (
											<Button
												type="button"
												size="touch"
												variant="ghost"
												className="px-2 text-xs text-primary"
												disabled={busy}
												onClick={() => setAttackMode("kl1")}
											>
												Usar desvantagem
											</Button>
										)}
									</div>
								)}
								{targeting?.approaches &&
									!approach &&
									rangeStatus &&
									(rangeStatus !== "normal" || targeting.obstructed) && (
										<p className="mt-1 text-xs text-muted-foreground">
											Sem caminho visível até o alcance normal neste turno.
										</p>
									)}
								{approach &&
									targeting?.onApproach &&
									targeting.targetDistance && (
										<Button
											type="button"
											size="touch"
											variant="secondary"
											className="mt-2 w-full justify-between px-2.5 text-xs tabular-nums"
											disabled={busy || targetUnavailable}
											aria-label={`Ver caminho para ${attack.name}`}
											aria-description={`Entrar em alcance normal custa ${formatDistance(approach.cost, targeting.targetDistance.unit)} de movimento.`}
											onClick={() => targeting.onApproach?.(attack.itemId)}
										>
											Ver caminho
											<span className="text-muted-foreground">
												{formatDistance(
													approach.cost,
													targeting.targetDistance.unit,
												)}
											</span>
										</Button>
									)}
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
												"attack",
												{ weaponId: attack.itemId },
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
										title={formula}
										aria-label={`Rolar dano de ${action}`}
										onClick={() => rollDamage(attack, Boolean(weaponCritical))}
									>
										<span className="truncate">Dano {formula}</span>
									</Button>
								</div>
							</li>
						);
					})}
					{spellBonus !== undefined && (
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
										canonicalDiceFormula(1, faces, spellBonus),
										"attack",
										{ spell: "direct" },
									)
								}
							>
								Ataque de magia {formatModifier(spellBonus)}
							</Button>
							{targetId && (
								<Button
									type="button"
									size="touch"
									variant="outline"
									className="mt-2 w-full text-xs tabular-nums"
									disabled={busy || targetUnavailable}
									onClick={() =>
										void roll(
											"Ataque de magia à distância",
											canonicalDiceFormula(1, faces, spellBonus),
											"attack",
											{ spell: "ranged" },
										)
									}
								>
									Ataque de magia à distância {formatModifier(spellBonus)}
								</Button>
							)}
						</li>
					)}
				</ul>
				{usesD20Crits && (
					<div className="border-t border-border/70 pt-1">
						<Button
							type="button"
							variant="ghost"
							size="touch"
							aria-expanded={physicalOpen}
							onClick={() => setPhysicalOpen(!physicalOpen)}
						>
							Usar dado físico
						</Button>
						{physicalOpen && (
							<form
								className="flex flex-wrap items-end gap-2"
								onSubmit={(event) => {
									event.preventDefault();
									if (reportedTotal !== null && !busy && !targetUnavailable)
										void roll("Ataque informado", "1d20", "attack", {
											reported: {
												total: reportedTotal,
												outcome: physicalOutcome,
											},
										});
								}}
							>
								<div className="min-w-28 flex-1 space-y-1">
									<label
										htmlFor={physicalTotalId}
										className="block text-xs font-medium"
									>
										Total com bônus
									</label>
									<Input
										id={physicalTotalId}
										value={physicalTotal}
										inputMode="numeric"
										enterKeyHint="done"
										maxLength={5}
										className="min-h-11 tabular-nums"
										disabled={busy}
										onChange={(event) => setPhysicalTotal(event.target.value)}
									/>
								</div>
								<div className="min-w-36 flex-1 space-y-1">
									<label
										htmlFor={physicalOutcomeId}
										className="block text-xs font-medium"
									>
										Desfecho (opcional)
									</label>
									<Select
										id={physicalOutcomeId}
										value={physicalOutcome ?? ""}
										disabled={busy}
										onChange={(event) => {
											const value = event.target.value;
											setReportedOutcome(
												Object.hasOwn(reportedOutcomes, value)
													? { targetId, outcome: value as StudioAttackOutcome }
													: undefined,
											);
										}}
									>
										<option value="">Só o total</option>
										{Object.entries(reportedOutcomes).map(([value, label]) => (
											<option key={value} value={value}>
												{label}
											</option>
										))}
									</Select>
								</div>
								<Button
									type="submit"
									size="touch"
									variant="secondary"
									disabled={reportedTotal === null || busy || targetUnavailable}
								>
									Registrar total
								</Button>
							</form>
						)}
					</div>
				)}

				{error && (
					<p role="alert" className="text-xs text-destructive">
						{error}
					</p>
				)}
				{resultCard}
				{busy && (
					<output className="text-xs text-muted-foreground">
						{rolling ? "Rolando…" : "Sincronizando histórico…"}
					</output>
				)}
			</div>
		</NumberDetail>
	);
}
