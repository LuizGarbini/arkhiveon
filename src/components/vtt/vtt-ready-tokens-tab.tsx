import { Minus, Plus } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
	clampReadyCopies,
	MAX_READY_COPIES,
	MIN_READY_COPIES,
	READY_TOKEN_GROUPS,
	type ReadyToken,
	searchReadyTokens,
} from "@/lib/vtt/ready-tokens";
import { TOKEN_SIZE_LABELS } from "@/lib/vtt/token-sizes";

export const readyPendingId = (tokenId: string) => `ready:${tokenId}`;

interface Props {
	/** Termo da busca da biblioteca. */
	search: string;
	searchEmpty: ReactNode;
	busy: boolean;
	pendingId: string | null;
	/** Coloca as cópias na cena e devolve quantas entraram. */
	onPlace: (token: ReadyToken, copies: number) => Promise<number>;
}

const STEP_BUTTON =
	"flex size-11 shrink-0 items-center justify-center rounded-lg border border-border/70 text-foreground focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] disabled:opacity-40 [@media(hover:hover)]:hover:bg-accent";

/** Aba "Prontos" da Biblioteca da mesa: um toque coloca o token na cena. */
export function VTTReadyTokensTab({
	search,
	searchEmpty,
	busy,
	pendingId,
	onPlace,
}: Props) {
	const [copies, setCopies] = useState(MIN_READY_COPIES);
	const [placed, setPlaced] = useState<string | null>(null);
	const groups = useMemo(() => {
		const found = searchReadyTokens(search);
		return READY_TOKEN_GROUPS.map((group) => ({
			...group,
			tokens: found.filter((token) => token.group === group.id),
		})).filter(({ tokens }) => tokens.length > 0);
	}, [search]);

	async function place(token: ReadyToken) {
		setPlaced(null);
		const count = await onPlace(token, copies);
		// Colocação parcial: quem conta é o erro da biblioteca.
		if (count === copies)
			setPlaced(
				count === 1
					? `${token.name} está na cena.`
					: `${count} × ${token.name} na cena.`,
			);
	}

	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between gap-3">
				<p className="text-xs leading-relaxed text-muted-foreground">
					Toque num token para colocá-lo na cena, perto do centro da tela.
				</p>
				<fieldset className="flex shrink-0 items-center gap-1">
					<legend className="sr-only">Quantos colocar de uma vez</legend>
					<span aria-hidden className="mr-1 text-xs font-medium">
						Quantos
					</span>
					<button
						type="button"
						aria-label="Um a menos"
						className={STEP_BUTTON}
						disabled={busy || copies <= MIN_READY_COPIES}
						onClick={() => setCopies((value) => clampReadyCopies(value - 1))}
					>
						<Minus className="size-4" aria-hidden />
					</button>
					<output
						aria-label="Quantos"
						className="w-6 text-center text-sm font-semibold tabular-nums"
					>
						{copies}
					</output>
					<button
						type="button"
						aria-label="Um a mais"
						className={STEP_BUTTON}
						disabled={busy || copies >= MAX_READY_COPIES}
						onClick={() => setCopies((value) => clampReadyCopies(value + 1))}
					>
						<Plus className="size-4" aria-hidden />
					</button>
				</fieldset>
			</div>
			<output className="block min-h-4 text-xs text-primary">{placed}</output>
			{groups.map((group) => (
				<section key={group.id} aria-labelledby={`ready-group-${group.id}`}>
					<h3
						id={`ready-group-${group.id}`}
						className="mb-2 text-sm font-semibold"
					>
						{group.label}
					</h3>
					<ul className="grid grid-cols-3 gap-2">
						{group.tokens.map((token) => {
							const pending = pendingId === readyPendingId(token.id);
							return (
								<li key={token.id}>
									<button
										type="button"
										disabled={busy}
										aria-label={`Colocar ${copies === 1 ? "" : `${copies} × `}${token.name}, PV ${token.hp}, ${TOKEN_SIZE_LABELS[token.size]}`}
										onClick={() => void place(token)}
										className={cn(
											"flex size-full min-h-11 flex-col items-center gap-1 rounded-xl border border-border/70 bg-card-elevated px-1.5 py-2.5 text-center focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] disabled:opacity-60 [@media(hover:hover)]:hover:bg-accent",
											pending && "border-primary/60 disabled:opacity-100",
										)}
									>
										<img
											src={token.image}
											alt=""
											width={48}
											height={48}
											loading="lazy"
											decoding="async"
											className="size-12 shrink-0 rounded-full"
										/>
										<span className="line-clamp-2 text-xs font-semibold leading-tight">
											{token.name}
										</span>
										<span className="text-[11px] tabular-nums leading-tight text-muted-foreground">
											{pending
												? "Colocando…"
												: `PV ${token.hp} · ${TOKEN_SIZE_LABELS[token.size]}`}
										</span>
									</button>
								</li>
							);
						})}
					</ul>
				</section>
			))}
			{groups.length === 0 && searchEmpty}
			<p className="text-[11px] leading-snug text-muted-foreground">
				Ilustrações de Justin Nichol, licença CC BY 4.0.
			</p>
		</div>
	);
}
