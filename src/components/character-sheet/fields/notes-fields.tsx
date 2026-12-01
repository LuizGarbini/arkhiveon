import { MentionFormTextarea } from "@/components/entity-mentions";
import { Field, FormSection } from "@/components/ui/form-tabs";
import type { SystemConfig } from "@/lib/systems";
import type { CharacterControl, CharacterRegister } from "../types";
import { CustomFieldsRenderer } from "./custom-fields-renderer";

export function NotesFields({
	register,
	control,
	config,
}: {
	register: CharacterRegister;
	control: CharacterControl;
	config: SystemConfig;
}) {
	return (
		<FormSection title="Notas Livres">
			<CustomFieldsRenderer
				register={register}
				config={config}
				section="notes"
			/>
			<Field label="Anotações do jogador">
				<MentionFormTextarea
					rows={8}
					placeholder="Pistas, planos, segredos, lembretes..."
					control={control}
					name="notes"
				/>
			</Field>
		</FormSection>
	);
}
