import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
	createAmbiencePlayer,
	readAmbiencePreset,
	VTT_AMBIENCES,
	type VTTAmbience,
} from "@/lib/vtt/ambience-audio";

export function StudioAmbienceSelect({
	value,
	onChange,
	withPreview = false,
}: {
	value?: VTTAmbience;
	onChange: (ambience: VTTAmbience | undefined) => void;
	withPreview?: boolean;
}) {
	const id = useId();
	return (
		<div className="flex flex-wrap items-end gap-2 py-2">
			{/* Na barra do editor o seletor é compacto. Com a prévia, o botão
			    desce de linha antes de cortar o nome do som. */}
			<div
				className={`grid gap-1 px-1 ${withPreview ? "min-w-48 flex-1 sm:max-w-64" : "min-w-0 max-w-40"}`}
			>
				<label htmlFor={id} className="text-xs text-muted-foreground">
					Som da cena
				</label>
				<Select
					id={id}
					value={value ?? ""}
					onChange={(event) =>
						onChange(readAmbiencePreset(event.target.value) ?? undefined)
					}
				>
					<option value="">Sem som</option>
					{VTT_AMBIENCES.map(({ id, label }) => (
						<option key={id} value={id}>
							{label}
						</option>
					))}
				</Select>
			</div>
			{withPreview && <AmbiencePreview key={value} preset={value} />}
		</div>
	);
}

function AmbiencePreview({ preset }: { preset?: VTTAmbience }) {
	const player = useRef<ReturnType<typeof createAmbiencePlayer> | null>(null);
	const [playing, setPlaying] = useState(false);
	const [error, setError] = useState(false);

	useEffect(
		() => () => {
			player.current?.dispose();
			player.current = null;
		},
		[],
	);

	async function toggle() {
		if (player.current) {
			player.current.dispose();
			player.current = null;
			setPlaying(false);
			return;
		}
		if (!preset) return;
		setError(false);
		try {
			player.current = createAmbiencePlayer(new AudioContext());
		} catch {
			setError(true);
			return;
		}
		const audio = player.current;
		audio.setVolume(45);
		setPlaying(true);
		try {
			await audio.play(preset);
		} catch {
			if (player.current !== audio) return;
			audio.dispose();
			player.current = null;
			setPlaying(false);
			setError(true);
		}
	}

	return (
		<>
			<Button
				type="button"
				size="touch"
				variant="outline"
				disabled={!preset}
				onClick={() => void toggle()}
			>
				{playing ? "Parar prévia sonora" : "Ouvir prévia"}
			</Button>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					Não foi possível iniciar o som. Tente novamente.
				</p>
			)}
		</>
	);
}
