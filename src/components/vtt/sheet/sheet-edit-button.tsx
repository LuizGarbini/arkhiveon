import { Pencil } from "lucide-react";
import { useState } from "react";
import {
	buildModuleSaveUpdate,
	type CharacterFormValues,
} from "@/components/character-sheet/fields";
import { useCanEditSheet } from "@/components/character-sheet/use-can-edit-sheet";
import { ModuleEditorDialog } from "@/components/character-sheet/view/module-editor-dialog";
import { Button } from "@/components/ui/button";
import { normalizeSheetLayout } from "@/lib/sheet-modules";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";

export function SheetEditButton({
	character,
	label,
	focusField,
	onSave,
}: {
	character: Character;
	/** Botão com texto, para avisos que levam à edição. */
	label?: string;
	/** Campo que a edição abre já pronto para mudar. */
	focusField?: keyof CharacterFormValues;
	onSave?: (patch: Partial<Character>) => Promise<void>;
}) {
	const canEdit = useCanEditSheet(character);
	const [open, setOpen] = useState(false);
	if (!canEdit && !onSave) return null;

	const layout = open ? normalizeSheetLayout(character) : null;
	const module =
		layout?.modules.find((item) => item.kind === "identity") ??
		layout?.modules[0] ??
		null;

	return (
		<>
			<Button
				type="button"
				variant="outline"
				size={label ? "touch" : undefined}
				aria-label={label ?? "Editar ficha"}
				aria-haspopup="dialog"
				title={label ? undefined : "Editar ficha"}
				className={
					label
						? "mt-3"
						: "size-11 shrink-0 rounded-lg border-border/70 bg-card px-0"
				}
				onClick={() => setOpen(true)}
			>
				{label ?? <Pencil className="size-4" />}
			</Button>
			{layout && (
				<ModuleEditorDialog
					character={character}
					module={module}
					layout={layout}
					open={open}
					focusField={focusField}
					onOpenChange={setOpen}
					onSave={(_patch, changes) => {
						const patch = buildModuleSaveUpdate(changes, character);
						return onSave
							? onSave(patch)
							: useRPGStore
									.getState()
									.updateCharacter(character.id, patch, { quiet: true });
					}}
				/>
			)}
		</>
	);
}
