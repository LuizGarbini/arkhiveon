import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ORDEM_WEAPON_MODES } from "@/lib/ordem/attacks";
import type { OrdemWeaponMode, OrdemWeaponStats } from "@/lib/store/types";

/** Dados de ataque de uma arma de Ordem, no formulário do inventário. */
export function OrdemWeaponFields({
	value,
	onChange,
	damageInvalid,
}: {
	value: OrdemWeaponStats;
	onChange: (value: OrdemWeaponStats) => void;
	damageInvalid: boolean;
}) {
	const set = (patch: Partial<OrdemWeaponStats>) =>
		onChange({ ...value, ...patch });
	return (
		<fieldset className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-3">
			<legend className="px-1 text-xs font-semibold text-muted-foreground">
				Ataque da arma
			</legend>
			<div className="grid grid-cols-1 gap-3 @min-[28rem]:grid-cols-2">
				<Field>
					<FieldLabel>Dano</FieldLabel>
					<Input
						aria-label="Dano da arma"
						placeholder="Ex: 1d8"
						value={value.damage}
						onChange={(e) => set({ damage: e.target.value })}
						aria-invalid={damageInvalid || undefined}
					/>
				</Field>
				<Field>
					<FieldLabel>Tipo de ataque</FieldLabel>
					<Select
						aria-label="Tipo de ataque"
						value={value.mode}
						onChange={(e) => set({ mode: e.target.value as OrdemWeaponMode })}
					>
						{Object.entries(ORDEM_WEAPON_MODES).map(([mode, rule]) => (
							<option key={mode} value={mode}>
								{rule.label}
							</option>
						))}
					</Select>
				</Field>
			</div>
			<div className="grid grid-cols-1 gap-3 @min-[28rem]:grid-cols-3">
				<Field>
					<FieldLabel>Crítico a partir de</FieldLabel>
					<Input
						aria-label="Crítico a partir de"
						type="number"
						min={2}
						max={20}
						value={value.critRange ?? 20}
						onChange={(e) => set({ critRange: Number(e.target.value) })}
					/>
				</Field>
				<Field>
					<FieldLabel>Multiplicador</FieldLabel>
					<Input
						aria-label="Multiplicador do crítico"
						type="number"
						min={2}
						max={10}
						value={value.critMultiplier ?? 2}
						onChange={(e) => set({ critMultiplier: Number(e.target.value) })}
					/>
				</Field>
				<Field>
					<FieldLabel>Bônus no ataque</FieldLabel>
					<Input
						aria-label="Bônus no ataque"
						type="number"
						value={value.attackBonus ?? 0}
						onChange={(e) => set({ attackBonus: Number(e.target.value) })}
					/>
				</Field>
			</div>
			<p
				className={
					damageInvalid
						? "text-xs text-destructive"
						: "text-xs text-muted-foreground"
				}
			>
				{damageInvalid
					? "Use dados, por exemplo 1d8 ou 2d6+2."
					: "Escreva só o dano da arma. Força ou Agilidade entram sozinhas no corpo a corpo e no arremesso."}
			</p>
		</fieldset>
	);
}
