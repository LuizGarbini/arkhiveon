import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	hitDiceTotal,
	longRestHeals,
	longRestHitDiceUsed,
	slotsRemaining,
	spellSlotsOf,
} from "@/core/rules";
import type { Character } from "@/lib/store/types";
import { CrescentMoonGlyph } from "./sheet-icons";
import type { SheetResourceApi } from "./use-sheet-resources";

type Change = { label: string; before: string; after: string };
type Preview = { changes: Change[]; hitDiceRecovered: number; note?: string };

function previewLongRest(
	character: Character,
	hp: ReturnType<NonNullable<SheetResourceApi["readHp"]>> | undefined,
): Preview {
	const changes: Change[] = [];
	const heals = longRestHeals(character.system);
	if (hp && hp.max > 0 && heals) {
		if (hp.current < hp.max)
			changes.push({
				label: "PV",
				before: `${hp.current}`,
				after: `${hp.max}`,
			});
		if (hp.temp > 0)
			changes.push({
				label: "PV temporário",
				before: `${hp.temp}`,
				after: "0",
			});
	}
	const slots = spellSlotsOf(character);
	const entries = [
		...Object.values(slots.slots),
		...(slots.pact ? [slots.pact] : []),
	];
	const left = entries.reduce((sum, entry) => sum + slotsRemaining(entry), 0);
	const total = entries.reduce((sum, entry) => sum + entry.total, 0);
	if (left < total)
		changes.push({
			label: "Espaços de magia",
			before: `${left}`,
			after: `${total}`,
		});
	const dice = hitDiceTotal(character.hitDice);
	const used = Math.min(character.hitDiceUsed ?? 0, dice);
	const usedAfter = longRestHitDiceUsed(used, dice, character.system);
	if (usedAfter < used)
		changes.push({
			label: "Dados de vida",
			before: `${dice - used}`,
			after: `${dice - usedAfter}`,
		});
	const saves = character.deathSaves;
	if (saves && saves.successes + saves.failures > 0)
		changes.push({
			label: "Salvaguardas contra a morte",
			before: `${saves.successes + saves.failures}`,
			after: "0",
		});
	return {
		changes,
		hitDiceRecovered: used - usedAfter,
		note: !heals
			? "Neste sistema o PV não muda sozinho. Ajuste pela barra de PV."
			: hp && hp.max > 0 && hp.current <= 0
				? "Pela regra, é preciso ter ao menos 1 PV para começar o descanso."
				: undefined,
	};
}

/** Descanso longo: mostra o que vai mudar antes de aplicar. */
export function LongRestButton({
	character,
	resources,
	className,
}: {
	character: Character;
	resources: SheetResourceApi;
	className?: string;
}) {
	const trigger = useRef<HTMLButtonElement>(null);
	// Congela a prévia: ela não muda embaixo do dedo enquanto o pedido sai.
	const [preview, setPreview] = useState<Preview | null>(null);
	const [open, setOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const nothing = preview?.changes.length === 0;
	const name = character.characterName || "Personagem";

	const apply = async () => {
		if (!preview || saving) return;
		setSaving(true);
		const done = await resources.longRest(preview.hitDiceRecovered);
		setSaving(false);
		if (done) setOpen(false);
	};

	return (
		<>
			<button
				ref={trigger}
				type="button"
				aria-haspopup="dialog"
				className={className}
				onClick={() => {
					setPreview(previewLongRest(character, resources.readHp?.()));
					setOpen(true);
				}}
			>
				<CrescentMoonGlyph className="t-icon-spring size-3.5 text-primary/85" />
				Descanso longo
			</button>
			<AlertDialog
				open={open}
				onOpenChange={(next) => {
					if (!saving) setOpen(next);
				}}
			>
				<AlertDialogContent
					finalFocus={trigger}
					className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere]"
				>
					<AlertDialogHeader>
						<AlertDialogTitle>Descanso longo de {name}</AlertDialogTitle>
						<AlertDialogDescription>
							{nothing
								? "Tudo já está completo. Não há o que recuperar."
								: "Veja o que muda na ficha. Dá para desfazer logo depois."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{preview && !nothing ? (
						<dl className="divide-y divide-border/70 rounded-xl border border-border/70 bg-background/40">
							{preview.changes.map((change) => (
								<div
									key={change.label}
									className="flex min-h-11 items-center justify-between gap-4 px-3 py-2"
								>
									<dt className="text-sm text-muted-foreground">
										{change.label}
									</dt>
									<dd className="flex shrink-0 items-center gap-2 font-mono text-sm tabular-nums">
										<span className="text-muted-foreground">
											{change.before}
										</span>
										<ArrowRight
											aria-label="passa para"
											className="size-3.5 text-muted-foreground/70"
										/>
										<span className="font-semibold text-foreground">
											{change.after}
										</span>
									</dd>
								</div>
							))}
						</dl>
					) : null}
					{preview?.note ? (
						<p className="text-xs leading-relaxed text-muted-foreground">
							{preview.note}
						</p>
					) : null}
					<AlertDialogFooter>
						<AlertDialogCancel disabled={saving}>
							{nothing ? "Fechar" : "Cancelar"}
						</AlertDialogCancel>
						{nothing ? null : (
							<Button
								type="button"
								size="touch"
								loading={saving}
								loadingText="Descansando…"
								onClick={() => void apply()}
							>
								Descansar
							</Button>
						)}
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
