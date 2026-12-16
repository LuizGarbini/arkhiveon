import { useId } from "react";
import { CrisImportDialog } from "@/components/ordem/cris-import-dialog";
import {
	SystemPicker,
	type SystemPickerSelection,
} from "@/components/system-picker";
import type { RpgSystem } from "@/lib/store";
import { READY_CHARACTERS, type ReadyCharacter } from "./ready-characters";

export function WizardStepSystem({
	system,
	selectedLayoutTemplateId,
	onSelectSystem,
	onImportSuccess,
	onPickReady,
	replacesSheet,
}: {
	system: RpgSystem;
	selectedLayoutTemplateId?: string;
	onSelectSystem: (selection: SystemPickerSelection) => void;
	onImportSuccess?: (characterId: string) => void;
	onPickReady: (ready: ReadyCharacter) => void;
	/** Já há algo preenchido, que um personagem pronto trocaria. */
	replacesSheet: boolean;
}) {
	const readyTitle = useId();

	return (
		<div className="space-y-6">
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-4">
				<div>
					<h2 className="text-lg font-bold text-foreground">
						Escolha o Sistema de RPG
					</h2>
					<p className="text-xs text-muted-foreground">
						O sistema define os atributos, perícias, magias e layout padrão da
						ficha.
					</p>
				</div>
				{system === "ordem" && (
					<CrisImportDialog onImportSuccess={onImportSuccess} />
				)}
			</div>

			{system === "dnd5e" && (
				<section
					aria-labelledby={readyTitle}
					className="space-y-3 border-b border-border/40 pb-6"
				>
					<div>
						<h3
							id={readyTitle}
							className="text-base font-semibold text-foreground"
						>
							Jogue com um personagem pronto
						</h3>
						<p className="text-sm text-muted-foreground">
							D&D 5e, nível 1, com a ficha completa. Você confere e muda o que
							quiser antes de criar.
							{replacesSheet &&
								" Escolher um deles troca o que você já preencheu."}
						</p>
					</div>
					<ul className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
						{READY_CHARACTERS.map((ready) => (
							<li key={ready.id}>
								<button
									type="button"
									onClick={() => onPickReady(ready)}
									className="flex h-full min-h-[44px] w-full flex-col gap-1 rounded-xl border border-border/70 bg-background/40 p-4 text-left transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary"
								>
									<span className="font-semibold text-foreground">
										{ready.values.characterName}
									</span>
									<span className="text-sm text-foreground/80">
										{ready.role}
									</span>
									<span className="text-sm text-muted-foreground">
										{ready.style}
									</span>
								</button>
							</li>
						))}
					</ul>
				</section>
			)}

			<SystemPicker
				value={system}
				layoutTemplateId={selectedLayoutTemplateId}
				onSelect={onSelectSystem}
			/>
		</div>
	);
}
