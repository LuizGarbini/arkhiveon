import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
	ORDEM_WEAPON_MODES,
	ordemAttacks,
	ordemWeaponsWithoutDamage,
} from "@/lib/ordem/attacks";
import { formatSpaces, ordemLoad } from "@/lib/ordem/carry";
import {
	ORDEM_CRISIS_TURNS,
	type OrdemCrisisKind,
	ordemCrises,
	ordemCrisisPatch,
	ordemCrisisTurns,
} from "@/lib/ordem/crisis";
import {
	ordemCategoryUsage,
	ordemPatenteInfo,
	ordemRitualStats,
} from "@/lib/ordem/patente";
import { ordemResourcePatch, ordemResources } from "@/lib/ordem/resources";
import {
	ORDEM_SKILLS,
	ordemSkillBonuses,
	withOrdemSkillBonus,
} from "@/lib/ordem/skills";
import type { Character } from "@/lib/store/types";
import type { KeepPool } from "@/lib/vtt/keep-roll";
import { signed } from "../character";
import { useDice } from "../dice";
import { color, font, radius, text } from "../theme";
import { Button, Card, Empty, Stepper, Touchable, tap } from "../ui";

interface Props {
	character: Character;
	canEdit: boolean;
	save: (patch: Partial<Character>) => void;
}

/** O dado do app conta o atributo: zero ou menos rola dois e fica com o menor. */
const scoreOf = (pool: KeepPool) =>
	pool.keep === "lowest" ? 2 - pool.count : pool.count;
const poolText = (pool: KeepPool, bonus: number) =>
	`${pool.count}d20${bonus ? signed(bonus) : ""}${pool.keep === "lowest" ? " (menor)" : ""}`;

// ── Resumo ───────────────────────────────────────────────────────────

const pools = [
	{ kind: "sanity", label: "Sanidade", tint: color.info },
	{ kind: "effort", label: "Pontos de Esforço", tint: color.primary },
] as const;

export function OrdemPools({ character, canEdit, save }: Props) {
	const values = ordemResources(character);
	return pools.map(({ kind, label, tint }) => {
		const { current, max } = values[kind];
		const step = (delta: number) => () =>
			save(ordemResourcePatch(character, kind, current + delta));
		return (
			<View key={kind} style={styles.points}>
				<Stepper
					disabled={!canEdit}
					label={label}
					onMinus={current > 0 ? step(-1) : undefined}
					onPlus={max <= 0 || current < max ? step(1) : undefined}
					value={max > 0 ? `${current}/${max}` : String(current)}
				/>
				{max > 0 ? (
					<View accessible={false} style={[styles.track, styles.pointsTrack]}>
						<View
							style={[
								styles.fill,
								{
									width: `${Math.min(100, (current / max) * 100)}%`,
									backgroundColor: tint,
								},
							]}
						/>
					</View>
				) : null}
			</View>
		);
	});
}

const crises: Record<
	OrdemCrisisKind,
	{ label: string; final: string; help: string }
> = {
	dying: {
		label: "Morrendo",
		final: "Morto",
		help: "Medicina DT 20 ou cura encerra. No 3º turno na cena, morre.",
	},
	insane: {
		label: "Enlouquecendo",
		final: "Insano",
		help: "Diplomacia DT 20 ou recuperar Sanidade encerra. No 3º turno na cena, fica insano.",
	},
};

/** Com 0 de vida ou de Sanidade, conta os turnos que o agente já passou assim. */
export function OrdemCrises({ character, canEdit, save }: Props) {
	// Ficha sem vida máxima ainda não foi preenchida.
	const hp = character.healthMax > 0 ? Math.max(0, character.health) : null;
	return ordemCrises(character, hp).map((kind) => {
		const { label, final, help } = crises[kind];
		const turns = ordemCrisisTurns(character, kind);
		return (
			<Card key={kind} style={styles.crisis}>
				<View style={styles.crisisTop}>
					<Text style={[text.heading, styles.flex, styles.danger]}>
						{turns >= ORDEM_CRISIS_TURNS ? final : label}
					</Text>
					{[1, 2, 3].map((turn) => (
						<Touchable
							key={turn}
							accessibilityLabel={`${label}: turno ${turn}`}
							accessibilityState={{ checked: turn <= turns }}
							disabled={!canEdit}
							haptic
							onPress={() =>
								save(
									ordemCrisisPatch(
										character,
										kind,
										turn === turns ? turn - 1 : turn,
									),
								)
							}
							style={styles.turn}
						>
							<View style={[styles.turnDot, turn <= turns && styles.turnOn]}>
								<Text allowFontScaling={false} style={styles.turnText}>
									{turn}
								</Text>
							</View>
						</Touchable>
					))}
				</View>
				<Text style={text.small}>{help}</Text>
			</Card>
		);
	});
}

// ── Combate ──────────────────────────────────────────────────────────

export function OrdemAttacks({ character }: { character: Character }) {
	const dice = useDice();
	const attacks = ordemAttacks(character);
	const missing = ordemWeaponsWithoutDamage(character);
	return (
		<>
			{attacks.length > 0 ? (
				<View>
					{attacks.map((attack) => (
						<Touchable
							key={attack.id}
							accessibilityLabel={`${attack.name}, ${poolText(attack.pool, attack.bonus)}, dano ${attack.damage}. Rolar ataque`}
							onPress={() =>
								dice({
									label: attack.name,
									modifier: attack.bonus,
									pool: scoreOf(attack.pool),
									damage: attack.damage,
									critDamage: attack.critDamage ?? undefined,
									critFrom: Number.parseInt(attack.critLabel, 10) || 20,
								})
							}
							style={styles.row}
						>
							<View style={styles.flex}>
								<Text numberOfLines={1} style={text.strong}>
									{attack.name}
								</Text>
								<Text numberOfLines={1} style={text.small}>
									{ORDEM_WEAPON_MODES[attack.mode].label} · {attack.damage} ·
									crítico {attack.critLabel}
								</Text>
							</View>
							<Text style={styles.pool}>
								{poolText(attack.pool, attack.bonus)}
							</Text>
							<Ionicons
								color={color.mutedForeground}
								name="dice-outline"
								size={20}
							/>
						</Touchable>
					))}
				</View>
			) : missing.length > 0 ? null : (
				<Empty
					icon="flash-outline"
					title="Nenhuma arma no corpo"
					message="Na Mochila, equipe uma arma e anote o dano. O ataque aparece aqui, já calculado."
				/>
			)}
			{missing.length > 0 ? (
				<Text style={text.small}>
					Falta anotar o dano na Mochila: {missing.join(", ")}.
				</Text>
			) : null}
		</>
	);
}

// ── Perícias ─────────────────────────────────────────────────────────

/** O toque passa pelos graus de treinamento; outro bônus volta para zero. */
const nextDegree = (bonus: number) =>
	bonus === 0 ? 5 : bonus === 5 ? 10 : bonus === 10 ? 15 : 0;
const degreeName: Record<number, string> = {
	0: "destreinado",
	5: "treinado",
	10: "veterano",
	15: "expert",
};

export function OrdemSkills({
	character,
	canEdit,
	save,
	scores,
}: Props & { scores: ReadonlyMap<string, number> }) {
	const dice = useDice();
	/** Nulo fora da edição: as mudanças só vão para a ficha no Pronto. */
	const [draft, setDraft] = useState<Record<string, number> | null>(null);
	const bonuses = {
		...ordemSkillBonuses(character.customFields),
		...draft,
	};
	const half = Math.ceil(ORDEM_SKILLS.length / 2);

	function finish() {
		if (draft && Object.keys(draft).length > 0)
			save({
				customFields: Object.entries(draft).reduce<Record<string, unknown>>(
					(fields, [id, bonus]) => withOrdemSkillBonus(fields, id, bonus),
					character.customFields ?? {},
				),
			});
		setDraft(null);
	}

	return (
		<>
			{canEdit ? (
				<View style={styles.edit}>
					<Text style={[text.small, styles.flex]}>
						{draft
							? "Toque para passar por treinado +5, veterano +10 e expert +15."
							: "Toque numa perícia para rolar."}
					</Text>
					<Button
						icon={draft ? "checkmark" : "create-outline"}
						label={draft ? "Pronto" : "Treinar"}
						onPress={() => (draft ? finish() : setDraft({}))}
						variant={draft ? "primary" : "soft"}
					/>
				</View>
			) : null}
			<View style={styles.columns}>
				{[ORDEM_SKILLS.slice(0, half), ORDEM_SKILLS.slice(half)].map(
					(column) => (
						<View key={column[0]?.id} style={styles.flex}>
							{column.map((skill) => {
								const bonus = bonuses[skill.id] ?? 0;
								return (
									<Touchable
										key={skill.id}
										accessibilityLabel={`${skill.name}, ${skill.attributeShort}, ${degreeName[bonus] ?? signed(bonus)}. ${draft ? "Mudar o treino" : "Rolar"}`}
										onPress={() => {
											if (draft) {
												tap();
												setDraft({ ...draft, [skill.id]: nextDegree(bonus) });
											} else
												dice({
													label: skill.name,
													modifier: bonus,
													pool: scores.get(skill.attributeKey) ?? 0,
												});
										}}
										style={styles.skill}
									>
										<Text
											maxFontSizeMultiplier={1.15}
											numberOfLines={1}
											style={[styles.skillName, bonus === 0 && styles.off]}
										>
											{skill.name}
										</Text>
										<Text
											maxFontSizeMultiplier={1.15}
											style={[styles.skillValue, bonus === 0 && styles.off]}
										>
											{bonus === 0 ? skill.attributeShort : signed(bonus)}
										</Text>
									</Touchable>
								);
							})}
						</View>
					),
				)}
			</View>
		</>
	);
}

// ── Rituais ──────────────────────────────────────────────────────────

/** Custo básico em PE, por círculo. */
export const ritualCost = (circle: number) =>
	({ 1: 1, 2: 3, 3: 6, 4: 10 })[circle] ?? 0;

export function OrdemRitualNumbers({ character }: { character: Character }) {
	const { dt, peTurn, maxCircle } = ordemRitualStats(character);
	const { effort } = ordemResources(character);
	return (
		<View style={styles.numbers}>
			{[
				["DT", String(dt)],
				["PE por turno", String(peTurn)],
				["Até o círculo", `${maxCircle}º`],
				["PE", effort.max ? `${effort.current}/${effort.max}` : effort.current],
			].map(([label, value]) => (
				<View key={label} style={styles.number}>
					<Text maxFontSizeMultiplier={1.15} style={text.number}>
						{value}
					</Text>
					<Text
						maxFontSizeMultiplier={1.1}
						numberOfLines={1}
						style={text.label}
					>
						{label}
					</Text>
				</View>
			))}
		</View>
	);
}

// ── Mochila ──────────────────────────────────────────────────────────

/** Espaços ocupados e quantos itens de cada categoria a patente libera. */
export function OrdemCarry({ character }: { character: Character }) {
	const inventory = character.inventoryList ?? [];
	const load = ordemLoad(inventory, Number(character.strength) || 0);
	const rank = ordemPatenteInfo(character.systemFields?.patente);
	return (
		<Card style={styles.carry}>
			<View style={styles.crisisTop}>
				<Text style={[text.strong, styles.flex]}>
					{formatSpaces(load.used)} de {load.limit}
				</Text>
				{load.status === "normal" ? null : (
					<Text style={[text.label, styles.danger]}>
						{load.status === "overloaded"
							? "Sobrecarregado"
							: "Acima do máximo"}
					</Text>
				)}
			</View>
			<View accessible={false} style={styles.track}>
				<View
					style={[
						styles.fill,
						{
							width: `${Math.min(100, (load.used / (load.limit || 1)) * 100)}%`,
							backgroundColor:
								load.status === "normal" ? color.primary : color.destructive,
						},
					]}
				/>
			</View>
			<View style={styles.numbers}>
				{ordemCategoryUsage(inventory, rank).map((usage) => (
					<View key={usage.category} style={styles.number}>
						<Text
							maxFontSizeMultiplier={1.15}
							style={[text.strong, usage.used > usage.limit && styles.danger]}
						>
							{usage.used}/{usage.limit}
						</Text>
						<Text maxFontSizeMultiplier={1.1} style={text.label}>
							Cat. {usage.label}
						</Text>
					</View>
				))}
			</View>
		</Card>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1, minWidth: 0 },
	danger: { color: color.destructive },
	points: { paddingBottom: 10 },
	// O cartão reserva menos margem à direita, por causa do botão de somar.
	pointsTrack: { marginRight: 9 },
	track: {
		height: 5,
		overflow: "hidden",
		borderRadius: radius.pill,
		backgroundColor: color.muted,
	},
	fill: { height: "100%", borderRadius: radius.pill },
	crisis: { gap: 6, padding: 14, backgroundColor: color.destructiveMuted },
	crisisTop: { flexDirection: "row", alignItems: "center" },
	turn: {
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
	turnDot: {
		width: 28,
		height: 28,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.pill,
		borderWidth: 1.5,
		borderColor: color.destructive,
	},
	turnOn: { backgroundColor: color.destructive },
	turnText: { color: color.foreground, fontFamily: font.bold, fontSize: 13 },
	row: {
		minHeight: 62,
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	pool: { ...text.strong, color: color.primary },
	edit: { flexDirection: "row", alignItems: "center", gap: 12 },
	columns: { flexDirection: "row", gap: 18 },
	skill: {
		minHeight: 44,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: color.border,
	},
	skillName: {
		flex: 1,
		color: color.foreground,
		fontFamily: font.medium,
		fontSize: 14,
	},
	skillValue: {
		color: color.primary,
		fontFamily: font.semibold,
		fontSize: 14,
		fontVariant: ["tabular-nums"],
	},
	off: { color: color.mutedForeground, fontFamily: font.regular },
	numbers: { flexDirection: "row", gap: 8 },
	number: { flex: 1, minWidth: 0, alignItems: "center", gap: 2 },
	carry: { gap: 12, padding: 14 },
});
