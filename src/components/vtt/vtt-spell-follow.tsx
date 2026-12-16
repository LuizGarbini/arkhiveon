import { Sparkles, X } from "lucide-react";
import { useRef, useState } from "react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { Button } from "@/components/ui/button";
import { useRPGStore } from "@/lib/store";
import {
	getTokenVitals,
	selectLinkedSheetHpStamp,
} from "@/lib/vtt/character-hp";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import { planHpDelta } from "@/lib/vtt/hp-delta";
import { requestVttSaves } from "@/lib/vtt/request-saves";
import { useRollStore } from "@/lib/vtt/roll-store";
import {
	aimSpellArea,
	finishFollow,
	type SpellFollow,
	selectSpellRoll,
	spellRollLabel,
	templateOfSpell,
	useSpellFollow,
} from "@/lib/vtt/spell-follow";
import { planHasNext } from "@/lib/vtt/spell-plan";
import { listedSpellTemplates } from "@/lib/vtt/template-math";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { saveVTTTokenTempHp } from "./save-vtt-token-temp-hp";
import { useTemplateTargets } from "./use-template-targets";

type WriteToken = (id: string, patch: Partial<VTTToken>) => Promise<boolean>;

/** A última magia lançada que ainda espera o mestre, com o próximo passo pronto. */
export function VTTSpellFollow({
	onUpdateToken,
	onRefreshSaves,
}: {
	onUpdateToken: WriteToken;
	onRefreshSaves: () => Promise<void>;
}) {
	const isGM = useVTTStore((state) => state.isGM);
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const aiming = useVTTStore((state) => state.showTemplateControls);
	const cast = useSpellFollow((state) =>
		state.casts
			.filter(
				(item) =>
					!item.done && item.sceneId === sceneId && planHasNext(item.plan),
			)
			.at(-1),
	);
	if (!isGM || !cast || aiming) return null;
	return (
		<FollowCard
			key={cast.id}
			cast={cast}
			onUpdateToken={onUpdateToken}
			onRefreshSaves={onRefreshSaves}
		/>
	);
}

function FollowCard({
	cast,
	onUpdateToken,
	onRefreshSaves,
}: {
	cast: SpellFollow;
	onUpdateToken: WriteToken;
	onRefreshSaves: () => Promise<void>;
}) {
	const { plan, sceneId } = cast;
	const tokens = useVTTStore((state) => state.tokens);
	const selection = useVTTStore((state) => state.selectedTokenIds);
	const placed = useVTTStore((state) => state.placedTemplates);
	const remote = useVTTStore((state) => state.remoteTemplates);
	const campaignId = useRPGStore((state) => state.activeCampaignId);
	const amountKind = plan.heal ? "Cura" : "Dano";
	const formula = plan.heal ?? plan.damage?.formula;
	const label = spellRollLabel(plan.name, amountKind);
	const total = useRollStore(selectSpellRoll(label, cast.castAt));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const batchId = useRef(crypto.randomUUID());
	const applied = useRef(new Set<string>());

	const template = plan.area
		? templateOfSpell(
				plan.name,
				cast.olderTemplates,
				listedSpellTemplates(placed, remote),
			)
		: undefined;
	const ids = cast.targetTokenIds.length ? cast.targetTokenIds : selection;
	const area = useTemplateTargets(template);
	const picked = tokens.filter(
		(token) =>
			ids.includes(token.id) &&
			token.sceneId === sceneId &&
			token.layer !== "map",
	);
	const targets = template ? area.tokens : picked;
	const names = [
		...targets.slice(0, 4).map(({ name }) => name),
		...(targets.length > 4 ? [`mais ${targets.length - 4}`] : []),
	].join(", ");
	const ability = SAVING_THROWS_LIST.find(
		({ key }) => key === plan.save?.ability,
	)?.label;

	async function run(task: () => Promise<string | null>) {
		if (busy) return;
		setBusy(true);
		setError(null);
		const failure = await task().catch(
			() => "A mesa não confirmou. Tente de novo.",
		);
		setBusy(false);
		setError(failure);
	}
	const askSaves = () =>
		run(async () => {
			if (!plan.save) return null;
			const sent = await requestVttSaves({
				sceneId,
				batchId: batchId.current,
				tokenIds: targets.map(({ id }) => id).sort(),
				ability: plan.save.ability,
				dc: plan.save.dc,
				label: plan.name,
				footprint: template && area.footprint,
			});
			if (!sent.ok) return sent.message;
			finishFollow(cast.id);
			void onRefreshSaves().catch(() => {});
			return null;
		});
	const roll = () =>
		run(async () => {
			if (!formula || !campaignId) return null;
			const rolled = await rollOnTable({
				campaignId,
				sceneId,
				formula,
				secret: false,
				characterId: null,
				label,
			});
			return rolled.ok ? null : rolled.message;
		});
	const apply = () =>
		run(async () => {
			if (total === undefined) return null;
			for (const token of targets) {
				// Repetir depois de uma falha não aplica de novo em quem já recebeu.
				if (applied.current.has(token.id)) continue;
				const linked = token.hasIndependentSheet
					? undefined
					: (token.characterId ?? undefined);
				const stamp = linked
					? selectLinkedSheetHpStamp(
							useRPGStore.getState().characters ?? [],
							linked,
						)
					: "";
				const vitals = getTokenVitals(token, stamp);
				if (!vitals) continue;
				const next = planHpDelta(plan.heal ? total : -total, {
					current: vitals.current,
					max: vitals.max,
					temp: vitals.temporary,
					canTemp: true,
				});
				if (next.temp !== undefined)
					await saveVTTTokenTempHp(
						token.id,
						vitals.fromSheet ? linked : undefined,
						next.temp,
						onUpdateToken,
					);
				if (
					next.current !== undefined &&
					!(await onUpdateToken(token.id, { hpCurrent: next.current }))
				)
					return `Não foi possível salvar os PV de ${token.name}.`;
				applied.current.add(token.id);
			}
			finishFollow(cast.id);
			return null;
		});

	let hint: string;
	let action: { label: string; run: () => void; off?: boolean };
	if (plan.area && !template) {
		hint = "Quem lançou pode marcar a área no mapa. Você também.";
		action = {
			label: "Marcar a área",
			run: () => aimSpellArea(plan),
		};
	} else if (plan.save) {
		hint = targets.length
			? `${names}: teste de ${ability}, CD ${plan.save.dc}.`
			: template
				? "Ninguém está dentro da área marcada."
				: `Selecione no mapa quem faz o teste de ${ability}, CD ${plan.save.dc}.`;
		action = {
			label: "Pedir teste",
			run: () => void askSaves(),
			off: !targets.length || targets.length > 50,
		};
	} else if (formula && total === undefined) {
		hint = plan.heal
			? "A cura ainda não foi rolada."
			: "Role o dano depois de confirmar o acerto.";
		action = { label: `Rolar ${formula}`, run: () => void roll() };
	} else if (formula) {
		const what = plan.heal ? `${total} PV de cura` : `${total} de dano`;
		hint = targets.length
			? `${what} para ${names}.`
			: `${what}. Selecione no mapa quem recebe.`;
		action = {
			label: plan.heal ? "Aplicar cura" : "Aplicar dano",
			run: () => void apply(),
			off: !targets.length,
		};
	} else if (template) {
		hint = targets.length ? `Na área: ${names}.` : "Ninguém está na área.";
		action = { label: "Entendi", run: () => finishFollow(cast.id) };
	} else {
		hint = "O ataque segue pela ficha de quem lançou.";
		action = { label: "Entendi", run: () => finishFollow(cast.id) };
	}

	return (
		<section
			aria-label={`Continuar ${plan.name}`}
			data-vtt-spell-follow=""
			className="pointer-events-auto absolute inset-x-3 bottom-[max(9.25rem,var(--vtt-saves-clearance,0px))] z-[25] mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-primary/40 bg-card/95 py-2 pr-2 pl-3.5 shadow-2xl backdrop-blur-md sm:max-w-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-200"
		>
			<Sparkles aria-hidden="true" className="size-5 shrink-0 text-primary" />
			<div className="min-w-0 flex-1 basis-44">
				<p className="text-sm leading-5 font-semibold text-foreground [overflow-wrap:anywhere]">
					{cast.casterName} lançou {plan.name}
				</p>
				<p
					aria-live="polite"
					className="text-xs leading-4 text-muted-foreground tabular-nums [overflow-wrap:anywhere]"
				>
					{hint}
				</p>
				{error && (
					<p role="alert" className="text-xs text-destructive">
						{error}
					</p>
				)}
			</div>
			<div className="flex grow items-center gap-1 sm:grow-0">
				<Button
					type="button"
					size="touch"
					className="grow tabular-nums"
					disabled={busy || action.off}
					onClick={action.run}
				>
					{busy ? "Enviando…" : action.label}
				</Button>
				{template && plan.save && targets.length > 0 && (
					<Button
						type="button"
						size="touch"
						variant="ghost"
						className="px-3"
						title="Mudar atributo, CD ou área"
						onClick={() => {
							const board = useVTTStore.getState();
							board.setSelectedTemplateId(template.id);
							board.setShowTemplateControls(true);
						}}
					>
						Ajustar
					</Button>
				)}
				<Button
					type="button"
					size="icon-touch"
					variant="ghost"
					aria-label="Dispensar"
					title="Dispensar"
					onClick={() => finishFollow(cast.id)}
				>
					<X aria-hidden="true" />
				</Button>
			</div>
		</section>
	);
}
