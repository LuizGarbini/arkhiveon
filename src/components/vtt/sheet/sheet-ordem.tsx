import { Brain, Skull } from "lucide-react";
import { useMemo } from "react";
import { useCanEditSheet } from "@/components/character-sheet/use-can-edit-sheet";
import { SpellRow } from "@/components/character-sheet/view/ui-primitives";
import { useToast } from "@/components/ui/toast";
import { formatModifier } from "@/core/rules";
import {
	ORDEM_WEAPON_MODES,
	ordemAttacks,
	ordemWeaponsWithoutDamage,
} from "@/lib/ordem/attacks";
import {
	ORDEM_CRISIS_TURNS,
	type OrdemCrisisKind,
	ordemCrises,
	ordemCrisisPatch,
	ordemCrisisTurns,
} from "@/lib/ordem/crisis";
import { ordemRitualStats } from "@/lib/ordem/patente";
import {
	type OrdemResources,
	ordemResourcePatch,
	ordemResources,
} from "@/lib/ordem/resources";
import { useRPGStore } from "@/lib/store";
import type { Character, Spell } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { BowTargetGlyph, CrossedBladesGlyph } from "./sheet-icons";
import { ResourceCount } from "./sheet-resources";
import type { SheetRolls } from "./sheet-types";

const CARD =
	"divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.07] bg-linear-to-b from-white/[0.025] to-black/25 shadow-[inset_0_1px_0_oklch(1_0_0/0.05)]";

const POOLS = [
	{ kind: "sanity", label: "Sanidade", point: "ponto de Sanidade" },
	{ kind: "effort", label: "Pontos de Esforço", point: "PE" },
] as const;

/** Grava na ficha a partir da versão mais nova: dois toques contam os dois. */
function useOrdemSave(character: Character) {
	const toast = useToast();
	return (patch: (current: Character) => Partial<Character>) => {
		const store = useRPGStore.getState();
		const current =
			store.characters.find((c) => c.id === character.id) ?? character;
		store
			.updateCharacter(character.id, patch(current), { quiet: true })
			.catch(() => toast.error({ title: "Não foi possível salvar." }));
	};
}

/** Sanidade e PE no Resumo. Quem edita a ficha gasta e recupera aqui. */
export function OrdemResourcesSection({ character }: { character: Character }) {
	const canEdit = useCanEditSheet(character);
	const save = useOrdemSave(character);
	const pools = ordemResources(character);
	const change = (kind: keyof OrdemResources, delta: number) =>
		save((current) =>
			ordemResourcePatch(
				current,
				kind,
				ordemResources(current)[kind].current + delta,
			),
		);

	return (
		<section aria-label="Sanidade e esforço" className={CARD}>
			{POOLS.map(({ kind, label, point }) => {
				const { current, max } = pools[kind];
				return (
					<ResourceCount
						key={kind}
						label={label}
						value={current}
						detail={max > 0 ? `de ${max}` : undefined}
						canEdit={canEdit}
						canSpend={current > 0}
						canAdd={max <= 0 || current < max}
						spendLabel={`Gastar 1 ${point}`}
						addLabel={`Recuperar 1 ${point}`}
						onSpend={() => change(kind, -1)}
						onAdd={() => change(kind, 1)}
					/>
				);
			})}
		</section>
	);
}

/** Custo básico em PE de um ritual, por círculo. */
const CIRCLE_COST: Record<number, number> = { 1: 1, 2: 3, 3: 6, 4: 10 };

const NOTES = [
	{ key: "rituais", label: "Anotações de rituais" },
	{ key: "poderes", label: "Poderes paranormais" },
] as const;

/** Rituais por círculo; tocar em um abre a descrição. */
export function RitualsTab({ character }: { character: Character }) {
	const circles = useMemo(() => {
		const byCircle = new Map<number, Spell[]>();
		for (const ritual of (character.spellsList ?? []) as Spell[]) {
			const circle = ritual.level || 1;
			byCircle.set(circle, [...(byCircle.get(circle) ?? []), ritual]);
		}
		return [...byCircle].sort(([a], [b]) => a - b);
	}, [character.spellsList]);
	const notes = NOTES.map((note) => ({
		...note,
		text: String(character.systemFields?.[note.key] ?? "").trim(),
	})).filter((note) => note.text);

	const stats = ordemRitualStats(character);
	if (circles.length === 0 && notes.length === 0) {
		return (
			<p className="rounded-xl border border-dashed border-white/[0.1] bg-black/25 px-5 py-8 text-center text-sm text-muted-foreground">
				Nenhum ritual na ficha.
			</p>
		);
	}
	return (
		<div className="space-y-4">
			<p
				className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums"
				title={stats.dtParts}
			>
				<span>
					DT <strong className="text-foreground">{stats.dt}</strong>
				</span>
				<span>
					Limite <strong className="text-foreground">{stats.peTurn} PE</strong>
					/turno
				</span>
				<span>Até o {stats.maxCircle}º círculo</span>
			</p>
			{circles.map(([circle, rituals]) => (
				<section key={circle} aria-label={`${circle}º círculo`}>
					<h3 className="mb-2 flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
						{circle}º círculo
						{CIRCLE_COST[circle] ? (
							<span className="font-mono tabular-nums">
								{CIRCLE_COST[circle]} PE
							</span>
						) : null}
					</h3>
					<div className={CARD}>
						{rituals.map((ritual) => (
							<SpellRow key={ritual.id} spell={ritual} />
						))}
					</div>
				</section>
			))}
			{notes.map((note) => (
				<section key={note.key} aria-label={note.label}>
					<h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
						{note.label}
					</h3>
					<p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90">
						{note.text}
					</p>
				</section>
			))}
		</div>
	);
}

const CRISIS: Record<
	OrdemCrisisKind,
	{ label: string; final: string; help: string; Icon: typeof Skull }
> = {
	dying: {
		label: "Morrendo",
		final: "Morto",
		help: "Medicina DT 20 ou cura encerra. No 3º turno na cena, morre.",
		Icon: Skull,
	},
	insane: {
		label: "Enlouquecendo",
		final: "Insano",
		help: "Diplomacia DT 20 ou recuperar Sanidade encerra. No 3º turno na cena, fica insano.",
		Icon: Brain,
	},
};

/** Com 0 PV ou 0 de Sanidade: conta os turnos que o agente já passou assim. */
export function OrdemCrisisSection({
	character,
	hpCurrent,
}: {
	character: Character;
	hpCurrent: number | null;
}) {
	const canEdit = useCanEditSheet(character);
	const save = useOrdemSave(character);
	return ordemCrises(character, hpCurrent).map((kind) => {
		const { label, final, help, Icon } = CRISIS[kind];
		const turns = ordemCrisisTurns(character, kind);
		const over = turns >= ORDEM_CRISIS_TURNS;
		return (
			<section
				key={kind}
				aria-label={label}
				className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2.5"
			>
				<div className="flex items-center justify-between gap-3">
					<span className="flex items-center gap-2 text-xs font-semibold text-destructive">
						<Icon className="size-3.5" aria-hidden />
						{over ? final : label}
					</span>
					<fieldset className="m-0 flex min-w-0 border-0 p-1">
						<legend className="sr-only">Turnos: {label}</legend>
						{[1, 2, 3].map((turn) => (
							<button
								key={turn}
								type="button"
								disabled={!canEdit}
								aria-label={`${label}: turno ${turn}`}
								aria-pressed={turn <= turns}
								// Tocar no último turno marcado desmarca só ele.
								onClick={() =>
									save((current) =>
										ordemCrisisPatch(
											current,
											kind,
											ordemCrisisTurns(current, kind) === turn
												? turn - 1
												: turn,
										),
									)
								}
								className="group -my-2 inline-flex size-11 cursor-pointer select-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default"
							>
								<span
									aria-hidden
									className={cn(
										"flex size-6 items-center justify-center rounded-full border-[1.5px] border-destructive/60 font-mono text-[11px] font-semibold transition-[background-color,transform] duration-150 group-active:scale-[0.92]",
										turn <= turns
											? "bg-destructive/35 text-foreground"
											: "text-muted-foreground",
									)}
								>
									{turn}
								</span>
							</button>
						))}
					</fieldset>
				</div>
				<p className="mt-1 text-[11px] leading-snug text-muted-foreground">
					{help}
				</p>
				{canEdit && turns > 0 ? (
					<button
						type="button"
						onClick={() =>
							save((current) => ordemCrisisPatch(current, kind, 0))
						}
						className="min-h-9 cursor-pointer text-[11px] font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [@media(pointer:coarse)]:min-h-11"
					>
						Zerar (nova cena)
					</button>
				) : null}
			</section>
		);
	});
}

const ROLL =
	"min-h-9 cursor-pointer select-none rounded-lg border px-2.5 font-mono text-xs font-semibold tabular-nums transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:min-h-11";
const ROLL_DAMAGE =
	"border-white/[0.08] bg-white/[0.03] text-foreground [@media(hover:hover)]:hover:bg-white/[0.07]";

/** Ataques das armas "No corpo": teste, dano e dano crítico vão para o chat. */
export function OrdemAttacksTab({
	character,
	rolls,
}: {
	character: Character;
	rolls: SheetRolls;
}) {
	const attacks = useMemo(() => ordemAttacks(character), [character]);
	const missing = useMemo(
		() => ordemWeaponsWithoutDamage(character),
		[character],
	);
	return (
		<section aria-label="Armas" className="space-y-3">
			{attacks.length === 0 ? (
				<div className="rounded-xl border border-dashed border-white/[0.1] bg-black/25 px-5 py-7 text-center">
					<p className="text-sm font-semibold">Nenhum ataque na ficha</p>
					<p className="mx-auto mt-1 max-w-[20rem] text-xs text-muted-foreground">
						No inventário da ficha, deixe a arma em “No corpo”, com a categoria
						Arma e o dano preenchido.
					</p>
				</div>
			) : (
				<ul className={CARD}>
					{attacks.map((attack) => {
						const { count, keep } = attack.pool;
						const Glyph =
							attack.mode === "ranged" ? BowTargetGlyph : CrossedBladesGlyph;
						return (
							<li key={attack.id} className="space-y-2 px-3 py-2.5">
								<div className="flex items-center gap-2.5">
									<Glyph className="size-4 shrink-0 text-primary/85" />
									<div className="min-w-0">
										<h4 className="truncate text-[13px] font-semibold">
											{attack.name}
										</h4>
										<p className="text-xs text-muted-foreground">
											{ORDEM_WEAPON_MODES[attack.mode].label} · crítico{" "}
											{attack.critLabel}
										</p>
									</div>
								</div>
								<div className="flex flex-wrap gap-2">
									<button
										type="button"
										disabled={rolls.rolling}
										aria-label={`Rolar ataque com ${attack.name}`}
										onClick={() =>
											rolls.check(
												`${attack.name} · Ataque`,
												attack.bonus,
												undefined,
												attack.pool,
											)
										}
										className={cn(
											ROLL,
											"border-primary/35 bg-primary/12 text-primary [@media(hover:hover)]:hover:bg-primary/20",
										)}
									>
										{count}d20
										{attack.bonus !== 0 ? formatModifier(attack.bonus) : ""}
										{keep === "lowest" ? " (menor)" : ""}
									</button>
									<button
										type="button"
										disabled={rolls.rolling}
										aria-label={`Rolar dano de ${attack.name}`}
										onClick={() =>
											rolls.formula(`${attack.name} · Dano`, attack.damage)
										}
										className={cn(ROLL, ROLL_DAMAGE)}
									>
										{attack.damage}
									</button>
									{attack.critDamage ? (
										<button
											type="button"
											disabled={rolls.rolling}
											aria-label={`Rolar dano crítico de ${attack.name}`}
											onClick={() =>
												rolls.formula(
													`${attack.name} · Crítico`,
													attack.critDamage ?? attack.damage,
												)
											}
											className={cn(ROLL, ROLL_DAMAGE)}
										>
											<span className="font-sans font-medium text-muted-foreground">
												Crítico{" "}
											</span>
											{attack.critDamage}
										</button>
									) : null}
								</div>
							</li>
						);
					})}
				</ul>
			)}
			{missing.length > 0 ? (
				<p className="text-xs text-muted-foreground">
					Falta o dano no inventário: {missing.join(", ")}.
				</p>
			) : null}
		</section>
	);
}
