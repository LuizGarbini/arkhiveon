import { useId, useRef, useState } from "react";
import { SAVING_THROWS_LIST } from "@/components/character-sheet/fields/skills-fields";
import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatModifier } from "@/core/rules";
import type { Character } from "@/lib/store/types";
import {
	D20_ROLL_MODES,
	type D20RollMode,
	d20CheckFormula,
	rollDiceLocally,
} from "@/lib/vtt/dice";
import { rollOnTable } from "@/lib/vtt/feed-sync";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { revealQuickSave } from "@/lib/vtt/reveal-outcomes";
import { useRollStore } from "@/lib/vtt/roll-store";
import { sheetSavingThrow } from "@/lib/vtt/sheet-saving-throws";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";

type QuickSavesProps = {
	campaignId: string;
	tokenId: string;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
};

export function VTTQuickSaves(props: QuickSavesProps) {
	const { character } = useVTTSheetTarget(props.tokenId);
	if (!character || !["dnd5e", "dnd2024"].includes(character.system))
		return null;
	return <QuickSavesPanel {...props} character={character} />;
}

function QuickSavesPanel({
	character,
	campaignId,
	tokenId,
	userId,
	characterOwners,
}: QuickSavesProps & { character: Character }) {
	const stats = useCombatStats(character);
	const [dcDraft, setDcDraft] = useState("");
	const [mode, setMode] = useState<D20RollMode>("normal");
	const [saving, setSaving] = useState(false);
	const [result, setResult] = useState<{
		label: string;
		total: number;
		dc?: number;
		shared: boolean;
	}>();
	const [error, setError] = useState<string>();
	const pending = useRef(false);
	const dcId = useId();
	const loading = useRollStore((state) => state.status === "loading");
	const dc = dcDraft ? Number(dcDraft) : undefined;
	const invalidDc = dc !== undefined && (!Number.isSafeInteger(dc) || dc < 1);

	async function roll(ability: string, modifier: number) {
		const feed = useRollStore.getState();
		if (pending.current || feed.status === "loading" || invalidDc) return;
		const board = useVTTStore.getState();
		const token = board.tokens.find(({ id }) => id === tokenId);
		const sceneId = board.activeSceneId;
		if (
			!token ||
			!sceneId ||
			token.sceneId !== sceneId ||
			board.activeTokenIdForMenu !== tokenId ||
			token.layer === "map" ||
			(!board.isGM && (token.isHidden || token.layer === "gm")) ||
			!canControlVTTToken(
				token,
				userId,
				board.isGM || board.isCoGM,
				characterOwners,
			)
		) {
			setError("Este token saiu da cena ou você não pode mais controlá-lo.");
			return;
		}

		const formula = d20CheckFormula(modifier, mode);
		const label = `Salvaguarda de ${ability}`;
		const show = (total: number, shared: boolean, rollId?: string) => {
			setResult({ label, total, shared, dc });
			// A CD digitada aqui não vai para a mesa: o aviso fica nesta tela.
			if (dc !== undefined)
				revealQuickSave({ sceneId, tokenId, dc, total, rollId });
			setMode("normal");
		};
		setError(undefined);
		setResult(undefined);
		if (feed.status !== "ready") {
			const local = rollDiceLocally(formula);
			if (local) show(local.total, false);
			else setError("Não foi possível rolar com o bônus desta ficha.");
			return;
		}

		const staff = board.isGM || board.isCoGM;
		const secret = token.isHidden || token.layer === "gm";
		const ownsCharacter = characterOwners.some(
			(owner) =>
				owner.id === token.characterId &&
				(owner.createdBy === userId || owner.userId === userId),
		);
		const characterId =
			!secret && !token.hasIndependentSheet && (staff || ownsCharacter)
				? (token.characterId ?? null)
				: null;
		pending.current = true;
		setSaving(true);
		try {
			const rolled = await rollOnTable({
				campaignId,
				sceneId,
				formula,
				secret,
				characterId,
				label: secret
					? undefined
					: characterId
						? label
						: `${label} · ${token.name}`,
			});
			if (rolled.ok) show(rolled.total, true, rolled.rollId);
			else setError("A mesa não confirmou a salvaguarda. Confira o histórico.");
		} catch {
			setError("A mesa não confirmou a salvaguarda. Confira o histórico.");
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}

	return (
		<details className="rounded-xl border border-border/70 bg-background/55">
			<summary className="min-h-11 cursor-pointer select-none rounded-xl px-3 py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
				Salvaguardas
			</summary>
			<div className="space-y-2 px-3 pb-3" aria-busy={saving}>
				<div className="flex items-center gap-3">
					<label className="text-xs font-medium" htmlFor={dcId}>
						CD (opcional)
					</label>
					<Input
						id={dcId}
						className="min-h-11 max-w-24 text-base tabular-nums"
						inputMode="numeric"
						pattern="[0-9]+"
						aria-describedby={invalidDc ? `${dcId}-error` : undefined}
						aria-invalid={invalidDc}
						value={dcDraft}
						onChange={(event) =>
							setDcDraft(event.target.value.replace(/\D/g, ""))
						}
					/>
				</div>
				<fieldset className="flex flex-wrap gap-1">
					<legend className="sr-only">Modo da salvaguarda</legend>
					{D20_ROLL_MODES.map(({ value, label }) => (
						<Button
							key={value}
							type="button"
							size="touch"
							className="px-2 text-xs"
							variant={mode === value ? "secondary" : "ghost"}
							aria-pressed={mode === value}
							disabled={saving}
							onClick={() => setMode(value)}
						>
							{label}
						</Button>
					))}
				</fieldset>
				<div className="grid grid-cols-3 gap-1">
					{SAVING_THROWS_LIST.map(({ key, label, short }) => {
						const modifier = sheetSavingThrow(character, stats, key);
						return (
							<Button
								key={key}
								type="button"
								variant="outline"
								size="touch"
								disabled={loading || saving || invalidDc}
								aria-label={`Rolar salvaguarda de ${label} (${formatModifier(modifier)})`}
								className="flex min-w-0 flex-wrap gap-x-1 px-1 text-xs tabular-nums"
								onClick={() => void roll(label, modifier)}
							>
								{short} {formatModifier(modifier)}
							</Button>
						);
					})}
				</div>
				{invalidDc && (
					<p id={`${dcId}-error`} className="text-xs text-destructive">
						Informe uma CD inteira e positiva.
					</p>
				)}
				{error && (
					<p className="text-xs text-destructive" role="alert">
						{error}
					</p>
				)}
				{result && (
					<output className="block text-xs text-muted-foreground">
						<strong className="font-semibold tabular-nums text-foreground">
							{result.label}: {result.total}
						</strong>
						{result.dc !== undefined &&
							` · ${result.total >= result.dc ? "Passou" : "Falhou"} (CD ${result.dc})`}
						{result.shared ? " · No histórico" : " · Só nesta tela"}
					</output>
				)}
			</div>
		</details>
	);
}
