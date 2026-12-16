import { Hexagon } from "lucide-react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { useIsPhone } from "@/components/character-sheet/view/number-detail";
import { Button } from "@/components/ui/button";
import { formatModifier } from "@/core/rules";
import { frameCaster } from "@/lib/vtt/phone-sheet";
import { aimSpellArea, spellRollLabel } from "@/lib/vtt/spell-follow";
import type { SpellPlan } from "@/lib/vtt/spell-plan";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { SheetRolls } from "./sheet-types";

/** Vai ao mapa marcar a área. No celular a ficha cobre tudo e sai da frente. */
export function markSpellArea(
	plan: SpellPlan,
	characterId: string | null,
	casterTokenId: string | undefined,
	phone: boolean,
) {
	aimSpellArea(
		plan,
		plan.damage && { formula: plan.damage.formula, characterId },
	);
	if (!phone) return;
	useVTTStore.getState().setShowCharacterSheetId(null);
	frameCaster(casterTokenId);
}

/**
 * O que falta depois de lançar, com os números da ficha já escritos em cada
 * botão. Nada acontece sozinho: cada toque é uma confirmação.
 */
export function SpellNextPanel({
	plan,
	rolls,
	characterId,
	casterTokenId,
	onClose,
}: {
	plan: SpellPlan;
	/** Ficha da campanha que assina as rolagens. Cópia de ficha não assina. */
	characterId: string | null;
	casterTokenId?: string;
	rolls: SheetRolls;
	onClose: () => void;
}) {
	const isMobile = useIsPhone();
	const { area, save, attack, damage, heal } = plan;
	const ability = SAVING_THROWS_LIST.find(
		({ key }) => key === save?.ability,
	)?.label;
	return (
		<section
			aria-label={`Continuar ${plan.name}`}
			className="mb-3 flex flex-col gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.05] p-3"
		>
			<p className="text-xs text-foreground/90">
				<strong className="font-semibold">{plan.name} foi lançada.</strong>{" "}
				{save
					? `O mestre pede o teste de ${ability}, CD ${save.dc}.`
					: heal
						? "Role a cura e o mestre confirma os PV."
						: "Continue quando quiser."}
			</p>
			<div className="flex flex-wrap gap-2">
				{area && (
					<Button
						type="button"
						size="touch"
						className="grow"
						onClick={() =>
							markSpellArea(plan, characterId, casterTokenId, isMobile)
						}
					>
						<Hexagon aria-hidden="true" />
						Marcar a área no mapa
					</Button>
				)}
				{attack !== undefined && (
					<Button
						type="button"
						size="touch"
						className="grow tabular-nums"
						disabled={rolls.rolling}
						onClick={() => rolls.check(`${plan.name} · Ataque`, attack)}
					>
						Rolar ataque {formatModifier(attack)}
					</Button>
				)}
				{damage && (
					<Button
						type="button"
						size="touch"
						variant="secondary"
						className="grow tabular-nums"
						disabled={rolls.rolling}
						onClick={() =>
							rolls.formula(spellRollLabel(plan.name, "Dano"), damage.formula)
						}
					>
						Rolar dano {damage.formula}
					</Button>
				)}
				{heal && (
					<Button
						type="button"
						size="touch"
						className="grow tabular-nums"
						disabled={rolls.rolling}
						onClick={() =>
							rolls.formula(spellRollLabel(plan.name, "Cura"), heal)
						}
					>
						Rolar cura {heal}
					</Button>
				)}
				<Button type="button" size="touch" variant="ghost" onClick={onClose}>
					Concluir
				</Button>
			</div>
		</section>
	);
}
