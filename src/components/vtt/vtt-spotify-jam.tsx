import { ArrowUpRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	parseSpotifyJamLink,
	readCampaignSpotifyJam,
	saveCampaignSpotifyJam,
} from "@/lib/vtt/spotify-jam";

const refreshIntervalMs = 10_000;

export function VTTSpotifyJam({
	campaignId,
	canEdit,
}: {
	campaignId: string;
	canEdit: boolean;
}) {
	const [invite, setInvite] = useState<string | null | undefined>(undefined);
	const [draft, setDraft] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [loadFailed, setLoadFailed] = useState(false);
	const refresh = useRef<(() => void) | null>(null);
	const reading = useRef<AbortController | null>(null);
	const [busy, setBusy] = useState(false);
	const writing = useRef(false);
	const inputId = useId();

	useEffect(() => {
		function read() {
			if (
				document.visibilityState === "hidden" ||
				writing.current ||
				reading.current
			)
				return;
			const controller = new AbortController();
			const { signal } = controller;
			reading.current = controller;
			void readCampaignSpotifyJam(campaignId, signal)
				.then(
					(link) => {
						if (signal.aborted) return;
						setInvite(link);
						setLoadFailed(false);
					},
					() => {
						if (!signal.aborted) setLoadFailed(true);
					},
				)
				.finally(() => {
					if (reading.current === controller) reading.current = null;
				});
		}
		refresh.current = read;
		read();
		const interval = window.setInterval(read, refreshIntervalMs);
		document.addEventListener("visibilitychange", read);
		return () => {
			window.clearInterval(interval);
			document.removeEventListener("visibilitychange", read);
			reading.current?.abort();
			reading.current = null;
			refresh.current = null;
		};
	}, [campaignId]);

	async function save(link: string | null) {
		if (!canEdit || writing.current || invite === undefined) return;
		if (link !== null && !parseSpotifyJamLink(link)) {
			setError("Cole um link de convite do Spotify.");
			return;
		}
		writing.current = true;
		reading.current?.abort();
		reading.current = null;
		setBusy(true);
		setError("");
		try {
			const saved = await saveCampaignSpotifyJam(campaignId, link);
			setInvite(saved);
			setLoadFailed(false);
			setDraft(null);
		} catch {
			setError("Não foi possível atualizar o convite. Tente novamente.");
		} finally {
			writing.current = false;
			setBusy(false);
		}
	}

	return (
		<div className="grid gap-3">
			{invite ? (
				<a
					className={buttonVariants({
						variant: "secondary",
						size: "touch",
						className: "w-full",
					})}
					href={invite}
					target="_blank"
					rel="noopener noreferrer"
				>
					Participar no Spotify <ArrowUpRight aria-hidden />
				</a>
			) : invite === null ? (
				<p className="text-sm text-muted-foreground">
					Ainda não há convite nesta campanha.
				</p>
			) : (
				!loadFailed && (
					<output className="text-sm text-muted-foreground">
						Carregando convite…
					</output>
				)
			)}
			{canEdit &&
				invite !== undefined &&
				(draft !== null ? (
					<form
						className="grid gap-2"
						onSubmit={(event) => {
							event.preventDefault();
							void save(draft);
						}}
					>
						<label htmlFor={inputId} className="text-sm font-medium">
							Link da Jam
						</label>
						<Input
							id={inputId}
							type="url"
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							placeholder="https://spotify.link/…"
							className="h-11 text-base"
							autoComplete="off"
							disabled={busy}
							required
						/>
						<p className="text-xs text-muted-foreground">
							No Spotify, inicie uma Jam e copie o link de convite.
						</p>
						<div className="flex flex-wrap items-center gap-2">
							<Button type="submit" size="touch" disabled={busy}>
								Compartilhar
							</Button>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => {
									setDraft(null);
									setError("");
								}}
							>
								Cancelar
							</Button>
						</div>
					</form>
				) : (
					<div className="flex flex-wrap items-center gap-1">
						<Button
							type="button"
							size="touch"
							variant="outline"
							disabled={busy}
							onClick={() => {
								setError("");
								setDraft(invite ?? "");
							}}
						>
							{invite ? "Trocar convite" : "Adicionar convite"}
						</Button>
						{invite && (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => void save(null)}
							>
								Retirar convite
							</Button>
						)}
					</div>
				))}
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			{loadFailed && (
				<output className="text-sm text-muted-foreground">
					Não foi possível atualizar o convite da campanha.
				</output>
			)}
			{loadFailed && (
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={() => refresh.current?.()}
				>
					Atualizar convite
				</Button>
			)}
		</div>
	);
}
