import { Pencil } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ABILITY_LABELS, WEAPON_ABILITIES } from "@/core/rules/weapon-damage";
import { toFailure } from "@/lib/character-resources";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";

type Bonuses = NonNullable<Character["savingThrowBonuses"]>;

export function SavingThrowBonusEditor({
	character,
	onSave,
}: {
	character: Character;
	onSave?: (changes: Bonuses) => Promise<void>;
}) {
	const [open, setOpen] = useState(false);
	const [saving, setSaving] = useState(false);

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!saving) setOpen(next);
			}}
		>
			<DialogTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						className="h-11 shrink-0 px-2.5 text-xs"
					/>
				}
			>
				<Pencil className="size-3.5" />
				Ajustar bônus
			</DialogTrigger>
			{open && (
				<SavingThrowBonusForm
					character={character}
					onSave={onSave}
					saving={saving}
					setSaving={setSaving}
					close={() => setOpen(false)}
				/>
			)}
		</Dialog>
	);
}

function SavingThrowBonusForm({
	character,
	onSave,
	saving,
	setSaving,
	close,
}: {
	character: Character;
	onSave?: (changes: Bonuses) => Promise<void>;
	saving: boolean;
	setSaving: (value: boolean) => void;
	close: () => void;
}) {
	const id = useId();
	const [baseline] = useState(character.savingThrowBonuses);
	const [error, setError] = useState<string | null>(null);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (saving) return;

		const data = new FormData(event.currentTarget);
		const changes: Bonuses = {};
		for (const key of WEAPON_ABILITIES) {
			const value = Number(data.get(key));
			if (!Number.isInteger(value) || Math.abs(value) > 999) {
				setError("Use números inteiros entre −999 e 999.");
				return;
			}
			if (value !== (baseline?.[key] ?? 0)) changes[key] = value;
		}

		if (Object.keys(changes).length === 0) {
			close();
			return;
		}
		if (onSave) {
			setError(null);
			setSaving(true);
			try {
				await onSave(changes);
				close();
			} catch (cause) {
				setError(
					cause instanceof Error
						? cause.message
						: "Não foi possível salvar os bônus.",
				);
			} finally {
				setSaving(false);
			}
			return;
		}
		const client = getSupabase();
		if (!client) {
			setError("Sem conexão: o bônus não foi salvo.");
			return;
		}
		setError(null);
		setSaving(true);
		try {
			const { error: saveError } = await client.rpc(
				"patch_character_saving_throw_bonuses",
				{
					p_character_id: character.id,
					p_changes: changes,
				},
			);
			if (saveError) throw saveError;
			useRPGStore.setState((state) => ({
				characters: state.characters.map((item) =>
					item.id === character.id
						? {
								...item,
								savingThrowBonuses: { ...item.savingThrowBonuses, ...changes },
							}
						: item,
				),
			}));
			close();
		} catch (cause) {
			setError(toFailure(cause).message);
		} finally {
			setSaving(false);
		}
	}

	return (
		<DialogContent className="vtt-dialog max-h-[90dvh] max-w-sm overflow-y-auto">
			<DialogHeader>
				<DialogTitle>Bônus de resistência</DialogTitle>
				<DialogDescription>
					Some um bônus ou uma penalidade ao teste de cada atributo.
				</DialogDescription>
			</DialogHeader>
			<form onSubmit={save} className="space-y-3">
				<fieldset className="divide-y divide-border/50" disabled={saving}>
					{WEAPON_ABILITIES.map((key) => (
						<label
							key={key}
							htmlFor={`${id}-${key}`}
							className="flex items-center justify-between gap-3 py-1.5 text-sm"
						>
							{ABILITY_LABELS[key]}
							<Input
								id={`${id}-${key}`}
								name={key}
								type="number"
								min={-999}
								max={999}
								step={1}
								defaultValue={baseline?.[key] ?? 0}
								className="h-11 w-20 text-center text-base tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
							/>
						</label>
					))}
				</fieldset>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<div className="flex justify-end gap-2">
					<Button
						type="button"
						variant="ghost"
						disabled={saving}
						onClick={close}
					>
						Cancelar
					</Button>
					<Button type="submit" disabled={saving}>
						{saving ? "Salvando…" : "Salvar bônus"}
					</Button>
				</div>
			</form>
		</DialogContent>
	);
}
