import { lazy, Suspense, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
	createStudioAdventure,
	STUDIO_ADVENTURE_GUIDE,
	STUDIO_ADVENTURE_HOOK,
	STUDIO_ADVENTURE_NAME,
} from "./studio-adventure";
import { sendStudioAdventure } from "./studio-campaign-export";

const StudioTable = lazy(() => import("./studio-table"));

export default function StudioAdventureDialog({
	campaign,
}: {
	campaign?: string;
}) {
	const [[tavern, crypt]] = useState(createStudioAdventure);
	const [testing, setTesting] = useState(false);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState("");
	const sendingRef = useRef(false);

	async function send() {
		if (!campaign || sendingRef.current) return;
		sendingRef.current = true;
		setSending(true);
		setError("");
		try {
			await sendStudioAdventure(campaign);
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Não foi possível preparar a aventura.",
			);
			sendingRef.current = false;
			setSending(false);
		}
	}

	return (
		<>
			<header className="space-y-1 pr-12">
				<DialogTitle className="font-display text-2xl">
					{STUDIO_ADVENTURE_NAME}
				</DialogTitle>
				<DialogDescription>{STUDIO_ADVENTURE_HOOK}</DialogDescription>
			</header>
			{testing ? (
				<Suspense
					fallback={
						<output className="p-4 text-muted-foreground">
							Preparando a mesa…
						</output>
					}
				>
					<StudioTable
						initialScene={tavern}
						showSamples={false}
						loadPassage={async (from, id) => {
							const source =
								from === tavern.studioMapId
									? tavern
									: from === crypt.studioMapId
										? crypt
										: null;
							if (!source?.passages.some((entry) => entry.id === id))
								return null;
							const scene = source === tavern ? crypt : tavern;
							return { scene, point: scene.passages[0].point };
						}}
					/>
				</Suspense>
			) : (
				<ol className="grid gap-3 sm:grid-cols-2">
					{[tavern, crypt].map((scene) => (
						<li
							key={scene.studioMapId}
							className="overflow-hidden rounded-xl border border-border/70 bg-card"
						>
							<img
								src={scene.image}
								alt=""
								className="aspect-video w-full bg-background object-contain"
							/>
							<div className="space-y-1 p-3">
								<h3 className="font-medium">{scene.title}</h3>
								<p className="text-sm text-muted-foreground">
									{scene.description}
								</p>
							</div>
						</li>
					))}
				</ol>
			)}
			{!testing && (
				<details className="rounded-xl border border-border/70 bg-card px-4">
					<summary className="min-h-[44px] cursor-pointer select-none py-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary">
						Ler roteiro do mestre
					</summary>
					<div className="grid gap-4 pb-4 sm:grid-cols-2">
						{STUDIO_ADVENTURE_GUIDE.map(({ title, text }) => (
							<section key={title} className="space-y-1">
								<h3 className="text-sm font-medium">{title}</h3>
								<p className="text-sm leading-relaxed text-muted-foreground">
									{text}
								</p>
							</section>
						))}
					</div>
				</details>
			)}
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			<div className="flex flex-wrap justify-end gap-2">
				<Button
					type="button"
					size="touch"
					variant="outline"
					disabled={sending}
					onClick={() => setTesting(!testing)}
				>
					{testing ? "Voltar ao resumo" : "Experimentar aventura"}
				</Button>
				{campaign && (
					<Button
						type="button"
						size="touch"
						disabled={sending}
						onClick={() => void send()}
					>
						{sending ? "Preparando aventura…" : "Importar aventura"}
					</Button>
				)}
			</div>
		</>
	);
}
