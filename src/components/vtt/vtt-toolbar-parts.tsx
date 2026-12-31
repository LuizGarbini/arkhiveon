import type { ComponentType, PointerEvent, ReactNode } from "react";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * - `tool`: ferramenta do ponteiro (só uma ativa), preenchida.
 * - `toggle`: painel aberto/fechado (Combate, Rolagens, Grid).
 * - `layer`: camada em edição.
 */
type ToolKind = "tool" | "toggle" | "layer";

const stateClass: Record<ToolKind, string> = {
	tool: "bg-primary text-primary-foreground",
	toggle: "bg-accent text-foreground ring-1 ring-inset ring-border",
	layer: "bg-primary/15 text-primary",
};

export function ToolbarButton({
	label,
	name,
	badge,
	tooltip,
	shortcut,
	icon: Icon,
	active,
	kind = "tool",
	disabled = false,
	expanded,
	onClick,
	onPointerDown,
	className,
}: {
	label: string;
	/** Nome curto ao lado do ícone, na barra larga do computador. */
	name?: string;
	badge?: number;
	tooltip?: string;
	shortcut?: string;
	icon: ComponentType<{ className?: string }>;
	active: boolean;
	kind?: ToolKind;
	disabled?: boolean;
	/** Painéis usam aria-expanded em vez de aria-pressed. */
	expanded?: boolean;
	onClick: () => void;
	/** Gestos do botão (ex.: segurar o Ping para escolher o tipo). */
	onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
	className?: string;
}) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<button
						type="button"
						onClick={() => {
							if (!disabled) onClick();
						}}
						onPointerDown={onPointerDown}
						onContextMenu={
							onPointerDown ? (e) => e.preventDefault() : undefined
						}
						aria-label={label}
						aria-pressed={expanded === undefined ? active : undefined}
						aria-expanded={expanded}
						aria-keyshortcuts={shortcut}
						aria-disabled={disabled ? true : undefined}
						className={cn(
							"relative flex shrink-0 items-center rounded-xl transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary",
							name
								? "h-9 w-full justify-start gap-2.5 px-2.5 text-left text-[13px] font-medium"
								: "size-11 justify-center",
							className,
							disabled
								? "cursor-not-allowed text-muted-foreground opacity-45"
								: active
									? cn("cursor-pointer active:scale-[0.98]", stateClass[kind])
									: "cursor-pointer text-muted-foreground active:scale-[0.98] [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground",
						)}
					/>
				}
			>
				<Icon className="size-[1.125rem] shrink-0" />
				{name && <span className="min-w-0 flex-1 truncate">{name}</span>}
				{name && shortcut && shortcut.length === 1 && !badge && (
					<span
						aria-hidden="true"
						className="font-mono text-[10px] text-current opacity-55"
					>
						{shortcut}
					</span>
				)}
				{badge !== undefined && badge > 0 && (
					<span
						aria-hidden="true"
						className="pointer-events-none absolute top-0.5 right-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold tabular-nums text-primary-foreground ring-1 ring-card"
					>
						{badge > 9 ? "9+" : badge}
					</span>
				)}
			</TooltipTrigger>
			<TooltipContent
				side="right"
				sideOffset={10}
				className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium"
			>
				{tooltip ?? label}
				{shortcut && (
					<kbd className="rounded-md border border-border bg-background/70 px-1.5 font-mono text-[10px] text-muted-foreground">
						{shortcut}
					</kbd>
				)}
			</TooltipContent>
		</Tooltip>
	);
}

/** `div` de propósito: a toolbar zera o gap dos filhos `div` em 390 px. */
export function ToolbarGroup({
	children,
	inset = false,
	tight = false,
}: {
	children: ReactNode;
	/** Barra larga: as linhas encostam, o título separa os grupos. */
	tight?: boolean;
	/** Camadas: um bloco rebaixado, para ler como uma escolha só. */
	inset?: boolean;
}) {
	return (
		<div
			className={cn(
				"flex w-full flex-col items-center",
				tight ? "gap-0" : "gap-1",
				inset &&
					"rounded-xl bg-background/60 py-0.5 ring-1 ring-inset ring-border/70",
			)}
		>
			{children}
		</div>
	);
}

/** Título de um grupo, só na barra larga. */
export function ToolbarHeading({ children }: { children: ReactNode }) {
	return (
		<p className="w-full px-2.5 pt-2 pb-1 text-[11px] leading-4 font-medium text-muted-foreground">
			{children}
		</p>
	);
}

export function ToolbarDivider() {
	return <span aria-hidden className="my-0.5 h-px w-7 shrink-0 bg-border" />;
}

/** Item do painel de ferramentas do celular: ícone com o nome embaixo. */
export function ToolTile({
	name,
	label,
	icon: Icon,
	active,
	expanded,
	disabled = false,
	onClick,
	onPointerDown,
	className,
}: {
	/** Palavra curta que aparece; `label` é o nome completo. */
	name: string;
	label: string;
	icon: ComponentType<{ className?: string }>;
	active: boolean;
	expanded?: boolean;
	disabled?: boolean;
	onClick: () => void;
	onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
	className?: string;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			aria-pressed={expanded === undefined ? active : undefined}
			aria-expanded={expanded}
			aria-disabled={disabled || undefined}
			onClick={() => {
				if (!disabled) onClick();
			}}
			onPointerDown={onPointerDown}
			onContextMenu={onPointerDown ? (e) => e.preventDefault() : undefined}
			className={cn(
				"flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] leading-4 font-medium transition-colors duration-150 select-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
				active
					? "bg-primary text-primary-foreground"
					: "text-foreground [@media(hover:hover)]:hover:bg-accent",
				disabled && "opacity-45",
				className,
			)}
		>
			<Icon className="size-5" />
			<span className="max-w-full truncate">{name}</span>
		</button>
	);
}
