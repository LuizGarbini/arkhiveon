import { Check, ChevronDown, Filter, RotateCcw, Search, X } from "lucide-react";
import { useState } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { PAGE_SEARCH_SHORTCUT_ARIA } from "@/lib/keyboard-shortcuts";
import { useShortcutViewport } from "@/lib/use-shortcut-viewport";
import { cn } from "@/lib/utils";

export interface FilterOption {
	value: string;
	label: string;
	icon?: string;
}

export interface FilterGroup {
	id: string;
	label: string;
	options: FilterOption[];
}

interface ListLayoutProps {
	onSearch?: (query: string) => void;
	/** Busca controlada (opcional): mostra o X de limpar quando tem texto. */
	searchValue?: string;
	searchPlaceholder?: string;
	/** Esconde o botão Filtros em listas que só têm busca. */
	hideFilters?: boolean;
	filterGroups?: FilterGroup[];
	activeFilters?: Record<string, string>;
	onFilterChange?: (filterId: string, value: string) => void;
	onClearFilters?: () => void;
	children?: React.ReactNode;
	/** Conteúdo à direita da busca (ex.: toggle Lista/Grade). */
	toolbarEnd?: React.ReactNode;
}

export function ListLayout({
	onSearch,
	searchValue,
	searchPlaceholder = "Buscar no Arkhiveon…",
	hideFilters = false,
	filterGroups,
	activeFilters = {},
	onFilterChange,
	onClearFilters,
	children,
	toolbarEnd,
}: ListLayoutProps) {
	const supportsShortcuts = useShortcutViewport();

	const activeCount = Object.values(activeFilters).filter(
		(v) => Boolean(v) && v !== "all" && v !== "",
	).length;

	const hasFiltersAvailable =
		Boolean(filterGroups && filterGroups.length > 0) || Boolean(children);

	return (
		<div className="@container rounded-2xl border border-border/70 bg-card/80 p-3 shadow-sm shadow-black/5 backdrop-blur-sm suave:border-transparent suave:bg-transparent suave:p-0 suave:shadow-none suave:backdrop-blur-none">
			<div className="flex flex-col items-start gap-2 @min-[26rem]:flex-row @min-[26rem]:items-center">
				<div className="group relative w-full min-w-0 flex-1">
					<Search
						aria-hidden
						className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary"
					/>
					<input
						type="search"
						aria-label="Filtrar lista atual"
						aria-keyshortcuts={
							supportsShortcuts ? PAGE_SEARCH_SHORTCUT_ARIA : undefined
						}
						data-shortcut-target="page-search"
						placeholder={searchPlaceholder}
						value={searchValue}
						onChange={(e) => onSearch?.(e.target.value)}
						className={cn(
							"h-[44px] w-full rounded-xl border border-border/70 bg-background/55 ps-9 text-[16px] text-foreground transition-colors placeholder:text-muted-foreground/70 focus:border-primary/45 focus:outline-none focus:ring-2 focus:ring-primary/15",
							searchValue ? "pe-12" : "pe-3",
							!searchValue && supportsShortcuts && "@min-[26rem]:pe-12",
							searchValue !== undefined &&
								"[&::-webkit-search-cancel-button]:appearance-none",
						)}
					/>
					{searchValue ? (
						<button
							type="button"
							aria-label="Limpar busca"
							onClick={() => onSearch?.("")}
							className="absolute end-0 top-1/2 flex size-11 -translate-y-1/2 select-none items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
						>
							<X aria-hidden className="size-4" />
						</button>
					) : supportsShortcuts ? (
						<kbd className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 select-none rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground @min-[26rem]:inline-flex">
							Alt S
						</kbd>
					) : null}
				</div>

				{toolbarEnd}

				{!hideFilters && hasFiltersAvailable && (
					<Popover>
						<PopoverTrigger
							className={cn(
								"flex h-[44px] shrink-0 cursor-pointer select-none items-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
								activeCount > 0
									? "border-foreground/25 bg-foreground/10 text-foreground"
									: "border-border/70 bg-background/55 text-foreground hover:bg-muted/50 data-popup-open:bg-muted/50",
							)}
						>
							<Filter aria-hidden className="size-4" />
							Filtros
							{activeCount > 0 && (
								<span className="rounded-full bg-foreground/10 px-1.5 font-semibold tabular-nums">
									{activeCount}
								</span>
							)}
						</PopoverTrigger>
						<PopoverContent
							align="end"
							sideOffset={8}
							className="max-h-(--available-height) w-80 max-w-[min(calc(100vw-2rem),var(--available-width))] overflow-y-auto overscroll-contain"
						>
							<PopoverTitle>Filtros</PopoverTitle>
							{filterGroups && filterGroups.length > 0 && (
								<div className="grid min-w-0 gap-3">
									{filterGroups.map((group) => (
										<FilterGroupDropdown
											key={group.id}
											group={group}
											activeValue={activeFilters[group.id] || "all"}
											onChange={(val) => onFilterChange?.(group.id, val)}
										/>
									))}
								</div>
							)}
							{children}
							{activeCount > 0 && onClearFilters && (
								<button
									type="button"
									onClick={onClearFilters}
									className="flex min-h-[44px] cursor-pointer select-none items-center gap-2 self-start rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
								>
									<RotateCcw aria-hidden className="size-4" />
									Limpar filtros
								</button>
							)}
						</PopoverContent>
					</Popover>
				)}
			</div>
		</div>
	);
}

interface FilterGroupDropdownProps {
	group: FilterGroup;
	activeValue: string;
	onChange: (value: string) => void;
}

function FilterGroupDropdown({
	group,
	activeValue,
	onChange,
}: FilterGroupDropdownProps) {
	const [open, setOpen] = useState(false);
	const isGroupActive =
		Boolean(activeValue) && activeValue !== "all" && activeValue !== "";

	const selectedOption = group.options.find((opt) => opt.value === activeValue);

	return (
		<div className="space-y-1.5">
			<div className="flex items-center justify-between">
				<span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
					{group.label}
					{isGroupActive && (
						<span className="h-1.5 w-1.5 rounded-full bg-foreground/60" />
					)}
				</span>
				{isGroupActive && (
					<button
						type="button"
						onClick={() => onChange("all")}
						className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer transition-colors"
						title="Redefinir este filtro"
					>
						<X className="h-2.5 w-2.5" />
						<span>Limpar</span>
					</button>
				)}
			</div>

			<DropdownMenu open={open} onOpenChange={setOpen}>
				<DropdownMenuTrigger
					className={cn(
						"flex h-[44px] min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer select-none text-left outline-none",
						isGroupActive
							? "border-foreground/25 bg-foreground/10 text-foreground font-semibold"
							: "border-border/70 bg-background/80 text-foreground hover:border-border-hover/80 hover:bg-card-elevated/40 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/20",
					)}
					aria-label={`Filtrar por ${group.label}`}
				>
					<span className="flex items-center gap-1.5 truncate flex-1 min-w-0">
						{selectedOption?.icon && (
							<span className="text-sm shrink-0">{selectedOption.icon}</span>
						)}
						<span className="truncate">
							{selectedOption ? selectedOption.label : `Todos (${group.label})`}
						</span>
					</span>
					<ChevronDown
						className={cn(
							"h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
							open && "rotate-180 text-foreground",
						)}
					/>
				</DropdownMenuTrigger>

				<DropdownMenuContent
					align="start"
					sideOffset={6}
					className="w-(--anchor-width) min-w-[220px] overscroll-contain"
				>
					<DropdownMenuGroup className="space-y-0.5">
						<DropdownMenuItem
							onClick={() => {
								onChange("all");
								setOpen(false);
							}}
							className={cn(
								"flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors",
								!isGroupActive
									? "bg-foreground/10 font-semibold text-foreground"
									: "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
							)}
						>
							<span className="truncate">Todos ({group.label})</span>
							{!isGroupActive && (
								<Check className="h-3.5 w-3.5 text-foreground shrink-0" />
							)}
						</DropdownMenuItem>

						{group.options.map((opt) => {
							const isSelected = activeValue === opt.value;
							return (
								<DropdownMenuItem
									key={opt.value}
									onClick={() => {
										onChange(opt.value);
										setOpen(false);
									}}
									className={cn(
										"flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors",
										isSelected
											? "bg-foreground/10 font-semibold text-foreground"
											: "text-foreground hover:bg-muted/40",
									)}
								>
									<span className="flex items-center gap-2 truncate">
										{opt.icon && (
											<span className="text-sm shrink-0">{opt.icon}</span>
										)}
										<span className="truncate">{opt.label}</span>
									</span>
									{isSelected && (
										<Check className="h-3.5 w-3.5 text-foreground shrink-0" />
									)}
								</DropdownMenuItem>
							);
						})}
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
