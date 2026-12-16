import { WandSparkles } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
	SPELL_DIRECTION_IDS,
	type SpellDirectionId,
} from "@/lib/vtt/spell-fx/directions";
import { FAMILY_FX, GENERIC_FX } from "@/lib/vtt/spell-fx/families";
import { OWN_FX } from "@/lib/vtt/spell-fx/own";
import { fxDuration } from "@/lib/vtt/spell-fx/registry";
import {
	type FxPoint,
	type FxScene,
	SPELL_FAMILIES,
	SPELL_TONES,
	type SpellFamily,
	type SpellFx,
	type SpellTone,
} from "@/lib/vtt/spell-fx/types";
import { type GalleryShot, mountGalleryStage } from "./gallery-stage";

type Entry = { id: string; fx: SpellFx; own: boolean };
const ENTRIES: Entry[] = [
	...SPELL_DIRECTION_IDS.map((id: SpellDirectionId) => ({
		id: id as string,
		fx: OWN_FX[id],
		own: true,
	})),
	...SPELL_FAMILIES.map((id: SpellFamily) => ({
		id: `familia-${id}`,
		fx: FAMILY_FX[id],
		own: false,
	})),
	{ id: "generica", fx: GENERIC_FX, own: false },
];
const TONE_LABELS: Record<SpellTone, string> = {
	arcane: "Arcano",
	fire: "Fogo",
	cold: "Frio",
	lightning: "Elétrico",
	acid: "Ácido",
	poison: "Veneno",
	radiant: "Radiante",
	necrotic: "Necrótico",
	nature: "Natureza",
};
const GROUP: FxPoint[] = [
	[2.5, 0.6, -0.3],
	[3.2, 0.6, 1.5],
	[2, 0.6, -2],
	[0.8, 0.6, 1.6],
];

/** Monta a cena de exemplo: quem recebe e onde fica cada um depende da magia. */
function sceneFor(
	id: string,
	count: number,
	darts: number,
	tone: SpellTone,
): FxScene {
	const healing = /cure|heal/.test(id);
	const self = /shield|misty|teleport|ward/.test(id);
	return {
		origin: self ? [-1.2, 0.8, 0.2] : [-3, 0.8, 0.2],
		targets: /misty|teleport|ward/.test(id)
			? []
			: healing && id === "cure-wounds"
				? GROUP.slice(0, 1)
				: GROUP.slice(0, count),
		seed: 4127,
		projectiles: darts,
		destination: /misty|teleport/.test(id) ? [2.4, 0.8, -0.6] : undefined,
		tone,
	};
}

const choice = (active: boolean) =>
	cn(
		"min-h-11 cursor-pointer select-none rounded-xl border px-3 text-sm transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
		active
			? "border-primary/50 bg-primary/15 text-foreground"
			: "border-border/70 bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
	);

export function SpellFxGallery({
	initial = "fireball",
	initialTime = null,
}: {
	initial?: string;
	initialTime?: number | null;
}) {
	const [id, setId] = useState(
		ENTRIES.some((entry) => entry.id === initial) ? initial : "fireball",
	);
	const [targets, setTargets] = useState(3);
	const [darts, setDarts] = useState(3);
	const [tone, setTone] = useState<SpellTone>("arcane");
	const [reduced, setReduced] = useState(false);
	const [light, setLight] = useState(false);
	const [at, setAt] = useState<number | null>(initialTime);
	const entry = ENTRIES.find((item) => item.id === id) ?? ENTRIES[0];
	const scene = useMemo(
		() => sceneFor(id, targets, darts, tone),
		[id, targets, darts, tone],
	);
	const duration = fxDuration(entry.fx, scene, reduced);

	const shot: GalleryShot = { fx: entry.fx, scene, reduced, light, at };
	const shotRef = useRef(shot);
	shotRef.current = shot;
	const clock = useRef<HTMLOutputElement>(null);
	const plan = useRef<HTMLCanvasElement>(null);
	const stage = useRef<ReturnType<typeof mountGalleryStage> | null>(null);
	const mount = useCallback((board: HTMLCanvasElement | null) => {
		if (!board || !plan.current) return;
		const mounted = mountGalleryStage(
			board,
			plan.current,
			() => shotRef.current,
			(time, total) => {
				if (clock.current)
					clock.current.textContent = `${(time / 1000).toFixed(2)} s de ${(total / 1000).toFixed(2)} s`;
			},
		);
		stage.current = mounted;
		return () => {
			mounted.dispose();
			stage.current = null;
		};
	}, []);

	const list = (title: string, entries: Entry[]) => (
		<fieldset className="space-y-2">
			<legend className="text-xs font-medium text-muted-foreground">
				{title}
			</legend>
			<div className="flex flex-wrap gap-2">
				{entries.map((item) => (
					<button
						key={item.id}
						type="button"
						aria-pressed={item.id === id}
						className={choice(item.id === id)}
						onClick={() => {
							setId(item.id);
							setAt(null);
						}}
					>
						{item.fx.label}
					</button>
				))}
			</div>
		</fieldset>
	);

	return (
		<div className="space-y-6 p-4 sm:p-6">
			<PageHeader
				Icon={WandSparkles}
				title="Efeitos de magia"
				description="Prévia interna. Nada aqui gasta espaço de magia nem chega a uma mesa."
			/>
			<div className="grid gap-4 xl:grid-cols-2">
				<figure className="space-y-2">
					{/* O canvas da planta vem antes: o palco precisa dos dois prontos. */}
					<canvas
						ref={plan}
						data-testid="fx-2d"
						aria-label={`${entry.fx.label} na planta 2D`}
						role="img"
						className="aspect-[16/10] w-full rounded-2xl border border-border/70"
					/>
					<figcaption className="text-xs text-muted-foreground">
						Planta 2D
					</figcaption>
				</figure>
				<figure className="space-y-2 xl:-order-1">
					<canvas
						ref={mount}
						data-testid="fx-3d"
						aria-label={`${entry.fx.label} na mesa 3D`}
						role="img"
						className="aspect-[16/10] w-full rounded-2xl border border-border/70"
					/>
					<figcaption className="text-xs text-muted-foreground">
						Mesa 3D
					</figcaption>
				</figure>
			</div>

			<div className="flex flex-wrap items-center gap-3">
				<Button
					type="button"
					className="min-h-11"
					onClick={() => {
						setAt(null);
						stage.current?.replay();
					}}
				>
					Tocar de novo
				</Button>
				<div className="min-w-56 flex-1">
					<Slider
						thumbLabel="Instante"
						min={0}
						max={Math.round(duration)}
						step={10}
						value={Math.min(at ?? 0, duration)}
						onValueChange={(value) => setAt(value)}
					/>
				</div>
				<output
					ref={clock}
					className="font-mono text-xs text-muted-foreground tabular-nums"
				/>
			</div>

			<div className="grid gap-5 lg:grid-cols-2">
				{list(
					"Direção própria",
					ENTRIES.filter((item) => item.own),
				)}
				{list(
					"Famílias e pendência",
					ENTRIES.filter((item) => !item.own),
				)}
				<fieldset className="space-y-2">
					<legend className="text-xs font-medium text-muted-foreground">
						Cena
					</legend>
					<div className="flex flex-wrap gap-2">
						{[1, 2, 3, 4].map((count) => (
							<button
								key={count}
								type="button"
								aria-pressed={targets === count}
								className={choice(targets === count)}
								onClick={() => setTargets(count)}
							>
								{count} {count === 1 ? "alvo" : "alvos"}
							</button>
						))}
						{[1, 3, 5].map((count) => (
							<button
								key={count}
								type="button"
								aria-pressed={darts === count}
								className={choice(darts === count)}
								onClick={() => setDarts(count)}
							>
								{count} {count === 1 ? "projétil" : "projéteis"}
							</button>
						))}
						<button
							type="button"
							aria-pressed={reduced}
							className={choice(reduced)}
							onClick={() => setReduced(!reduced)}
						>
							Movimento reduzido
						</button>
						<button
							type="button"
							aria-pressed={light}
							className={choice(light)}
							onClick={() => setLight(!light)}
						>
							Piso claro
						</button>
					</div>
				</fieldset>
				<fieldset className="space-y-2">
					<legend className="text-xs font-medium text-muted-foreground">
						Elemento das famílias
					</legend>
					<div className="flex flex-wrap gap-2">
						{SPELL_TONES.map((item) => (
							<button
								key={item}
								type="button"
								aria-pressed={tone === item}
								className={choice(tone === item)}
								onClick={() => setTone(item)}
							>
								{TONE_LABELS[item]}
							</button>
						))}
					</div>
				</fieldset>
			</div>

			<dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
				{(
					[
						["Forma", entry.fx.form],
						["Trajetória", entry.fx.trajectory],
						["Impacto", entry.fx.impact],
						["Permanência", entry.fx.persistence],
					] as const
				).map(([label, value]) => (
					<div
						key={label}
						className="rounded-2xl border border-border/70 bg-card p-4"
					>
						<dt className="text-xs text-muted-foreground">{label}</dt>
						<dd className="mt-1">{value}</dd>
					</div>
				))}
			</dl>
		</div>
	);
}
