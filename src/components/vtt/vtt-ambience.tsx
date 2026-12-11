import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import {
	createAmbiencePlayer,
	VTT_AMBIENCES,
	type VTTAmbience,
} from "@/lib/vtt/ambience-audio";

import { VTTSpotifyJam } from "./vtt-spotify-jam";

export function VTTAmbienceControl({
	campaignId,
	canEditJam = false,
}: {
	campaignId?: string;
	canEditJam?: boolean;
}) {
	const [source, setSource] = useState<"ambience" | "jam">("ambience");
	const [preset, setPreset] = useState<VTTAmbience | null>(null);
	const [volume, setVolume] = useState(45);
	const [error, setError] = useState("");
	const player = useRef<ReturnType<typeof createAmbiencePlayer> | null>(null);
	const choice = useRef(0);
	useEffect(
		() => () => {
			choice.current++;
			player.current?.dispose();
			player.current = null;
		},
		[],
	);

	async function choose(next: VTTAmbience | null) {
		const request = ++choice.current;
		setError("");
		if (next === null) {
			player.current?.stop();
			setPreset(null);
			return;
		}
		try {
			player.current ??= createAmbiencePlayer(new AudioContext());
			const audio = player.current;
			audio.setVolume(volume);
			if ((await audio.play(next)) && request === choice.current)
				setPreset(next);
		} catch {
			if (choice.current === request)
				setError("O navegador não iniciou o som. Toque para tentar de novo.");
		}
	}

	return (
		<Popover>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant={preset && volume > 0 ? "secondary" : "outline"}
						size="icon-touch"
						className="rounded-xl"
						aria-label="Som ambiente"
						title="Som ambiente"
					/>
				}
			>
				{preset && volume > 0 ? (
					<Volume2 aria-hidden />
				) : (
					<VolumeX aria-hidden />
				)}
			</PopoverTrigger>
			<PopoverContent
				align="end"
				sideOffset={8}
				className="w-72 max-w-[calc(100vw-1.5rem)]"
			>
				<PopoverHeader>
					<PopoverTitle>Som ambiente</PopoverTitle>
					<PopoverDescription>
						{source === "ambience"
							? "Escolha o que toca no seu dispositivo."
							: "Trilha compartilhada pelo Spotify."}
					</PopoverDescription>
				</PopoverHeader>
				{campaignId && (
					<fieldset
						className="grid grid-cols-2 gap-1 rounded-lg bg-muted/40 p-1"
						aria-label="Fonte de áudio"
					>
						<Button
							type="button"
							size="touch"
							className="px-1 text-xs"
							variant={source === "ambience" ? "secondary" : "ghost"}
							aria-pressed={source === "ambience"}
							onClick={() => setSource("ambience")}
						>
							Ambiente
						</Button>
						<Button
							type="button"
							size="touch"
							className="px-1 text-xs"
							variant={source === "jam" ? "secondary" : "ghost"}
							aria-pressed={source === "jam"}
							onClick={() => setSource("jam")}
						>
							Spotify Jam
						</Button>
					</fieldset>
				)}
				{source === "jam" && campaignId ? (
					<VTTSpotifyJam
						key={campaignId}
						campaignId={campaignId}
						canEdit={canEditJam}
					/>
				) : (
					<>
						<div className="grid gap-1.5">
							{VTT_AMBIENCES.map(({ id, label, description }) => (
								<Button
									key={id}
									type="button"
									variant={preset === id ? "secondary" : "ghost"}
									size="touch"
									aria-pressed={preset === id}
									className="h-auto min-h-11 items-start justify-center whitespace-normal flex-col gap-0 px-2.5 py-2 text-left"
									onClick={() => void choose(id)}
								>
									<span>{label}</span>
									<span className="text-xs font-normal text-muted-foreground">
										{description}
									</span>
								</Button>
							))}
						</div>
						<div className="border-t border-border/70 pt-2">
							<div className="flex items-center justify-between gap-2">
								<span className="text-sm font-medium">Volume</span>
								<output className="text-xs tabular-nums text-muted-foreground">
									{volume}%
								</output>
							</div>
							<Slider
								thumbLabel="Volume do som ambiente"
								value={volume}
								onValueChange={(level) => {
									setVolume(level);
									player.current?.setVolume(level);
								}}
							/>
							<Button
								type="button"
								variant="outline"
								size="touch"
								onClick={() => void choose(null)}
							>
								Desligar som ambiente
							</Button>
						</div>
						{error && (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
					</>
				)}
			</PopoverContent>
		</Popover>
	);
}
