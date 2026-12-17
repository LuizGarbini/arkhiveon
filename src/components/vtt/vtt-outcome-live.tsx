import { useOutcomeAnnouncer } from "@/lib/vtt/outcome-announcer";

/** Região única e sempre montada: o leitor de tela só fala o que muda dentro dela. */
export function VTTOutcomeLive() {
	const text = useOutcomeAnnouncer((state) => state.text);
	return (
		<output
			aria-live="polite"
			aria-atomic="true"
			data-vtt-outcome-live=""
			className="sr-only"
		>
			{text}
		</output>
	);
}
