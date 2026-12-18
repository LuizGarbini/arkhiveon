import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Heart, Shield, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import sprite from "@/components/vtt/vtt-figure-sprite.webp";
import { claimOpenSeat } from "@/lib/hero-seats";
import type { Character } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import { TOKEN_FIGURES, type TokenFigure } from "@/lib/vtt/token-figure";

/** A miniatura da peça, recortada do mesmo sprite da mesa. */
export function HeroFigure({
	figure,
	name,
	className,
}: {
	figure: TokenFigure | undefined;
	name: string;
	className?: string;
}) {
	const index = figure
		? TOKEN_FIGURES.findIndex(({ id }) => id === figure)
		: -1;
	if (index < 0)
		return (
			<span
				aria-hidden="true"
				className={cn(
					"flex items-center justify-center font-display text-2xl font-bold text-primary",
					className,
				)}
			>
				{name.charAt(0) || "?"}
			</span>
		);
	return (
		<span
			aria-hidden="true"
			className={cn("pointer-events-none block", className)}
			style={{
				backgroundImage: `url(${sprite})`,
				backgroundSize: `${TOKEN_FIGURES.length * 100}% 100%`,
				backgroundPositionX: `${(index * 100) / (TOKEN_FIGURES.length - 1)}%`,
			}}
		/>
	);
}

const firstName = (name: string) =>
	name.replace(/^(Irmã|Irmão|Mestre|Mestra)\s+/i, "").split(/\s+/)[0] || name;

function HeroSeatCard({
	hero,
	busy,
	disabled,
	onClaim,
}: {
	hero: Character;
	busy: boolean;
	disabled: boolean;
	onClaim: () => void;
}) {
	const name = hero.characterName || "Herói";
	return (
		<li
			data-hero-seat={hero.id}
			className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card-elevated/80 backdrop-blur-md transition-colors hover:border-primary/40"
		>
			<div className="relative flex h-32 items-end justify-center bg-gradient-to-b from-primary/15 via-primary/5 to-transparent">
				<HeroFigure
					figure={hero.figure}
					name={name}
					className="size-28 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none"
				/>
				<span className="absolute top-2.5 left-2.5 rounded-full border border-primary/30 bg-background/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
					Vaga aberta
				</span>
			</div>
			<div className="flex flex-1 flex-col gap-2 p-4 pt-3">
				<div>
					<h3 className="font-display text-lg font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">
						{name}
					</h3>
					<p className="text-xs text-muted-foreground">
						{hero.class || "Aventureiro"} · {hero.race || "Comum"} · Nv.{" "}
						{hero.level || 1}
					</p>
				</div>
				{hero.pitch && (
					<p className="text-sm leading-snug text-muted-foreground">
						{hero.pitch}
					</p>
				)}
				<div className="mt-auto flex items-center gap-3 pt-1 text-xs font-semibold text-muted-foreground">
					<span className="inline-flex items-center gap-1">
						<Heart className="size-3.5 text-rose-500" aria-hidden="true" />
						<span className="sr-only">Pontos de vida </span>
						{hero.healthMax} PV
					</span>
					<span className="inline-flex items-center gap-1">
						<Shield className="size-3.5 text-primary" aria-hidden="true" />
						<span className="sr-only">Classe de armadura </span>
						CA {hero.armorClass}
					</span>
					<Link
						to="/sheets/$characterId"
						params={{ characterId: hero.id }}
						className="ml-auto inline-flex min-h-[44px] items-center gap-0.5 text-primary hover:underline"
					>
						Ver ficha
						<ArrowUpRight className="size-3.5" aria-hidden="true" />
					</Link>
				</div>
				<Button
					type="button"
					size="touch"
					className="w-full"
					disabled={disabled}
					onClick={onClaim}
				>
					{busy ? "Pegando…" : `Jogar com ${firstName(name)}`}
				</Button>
			</div>
		</li>
	);
}

/**
 * Heróis prontos à espera de jogador. Quem ainda não tem personagem nesta mesa
 * escolhe um aqui e a ficha passa a ser dele.
 */
export function HeroPicker({
	heroes,
	userId,
	onClaimed,
	title = "Escolha seu herói",
	description = "O mestre deixou estes heróis prontos para a aventura. Escolha um e a ficha passa a ser sua.",
	footer,
	className,
}: {
	heroes: readonly Character[];
	userId: string;
	onClaimed?: (hero: Character) => void;
	title?: string;
	description?: string;
	footer?: React.ReactNode;
	className?: string;
}) {
	const toast = useToast();
	const [claiming, setClaiming] = useState<string | null>(null);
	const titleId = useId();

	async function claim(hero: Character) {
		setClaiming(hero.id);
		try {
			await claimOpenSeat(hero.id, userId);
			toast.success({
				title: `${hero.characterName} é sua`,
				description: "A ficha já está com você. Boa aventura!",
			});
			onClaimed?.(hero);
		} catch (failure) {
			toast.error({
				title: "Não deu para pegar este herói",
				description:
					failure instanceof Error ? failure.message : "Tente de novo.",
			});
		} finally {
			setClaiming(null);
		}
	}

	if (!heroes.length) return null;
	return (
		<section
			data-hero-picker
			aria-labelledby={titleId}
			className={cn(
				"@container rounded-2xl border border-primary/30 bg-card p-4 shadow-sm sm:p-6",
				className,
			)}
		>
			<div className="flex items-start gap-3">
				<div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
					<Sparkles className="size-4" aria-hidden="true" />
				</div>
				<div className="min-w-0">
					<h2
						id={titleId}
						className="font-display text-xl font-semibold text-foreground"
					>
						{title}
					</h2>
					<p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
				</div>
			</div>
			<ul className="mt-4 grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[52rem]:grid-cols-4">
				{heroes.map((hero) => (
					<HeroSeatCard
						key={hero.id}
						hero={hero}
						busy={claiming === hero.id}
						disabled={claiming !== null}
						onClaim={() => void claim(hero)}
					/>
				))}
			</ul>
			{footer && <div className="mt-4">{footer}</div>}
		</section>
	);
}
