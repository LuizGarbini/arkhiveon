import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	ChevronDown,
	Lock,
	Menu,
	Users,
	Wallet,
	X,
} from "lucide-react";
import {
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { RpgBanner } from "@/components/icons/rpg-icons";
import { cn } from "@/lib/utils";

export type AdminSection = "admins" | "pilots" | "plans";

interface AdminShellProps {
	isSuperAdmin: boolean;
	email: string | null;
	section: AdminSection;
	onSectionChange: (section: AdminSection) => void;
	children: ReactNode;
}

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function Brand({ compact = false }: { compact?: boolean }) {
	return (
		<div className="flex min-w-0 items-center gap-2.5">
			<img
				src="/favicon.svg"
				alt=""
				className="size-[28px] shrink-0"
				draggable={false}
				data-admin-logo=""
			/>
			<div className="flex min-w-0 flex-col gap-0.5">
				<span className="font-display whitespace-nowrap text-[13px] leading-none font-bold tracking-[0.06em] text-foreground uppercase">
					Arkhiveon
				</span>
				<span
					className={cn(
						"truncate text-[10px] leading-none font-medium tracking-[0.14em] text-muted-foreground uppercase",
						compact && "text-[10px]",
					)}
				>
					Console Admin
				</span>
			</div>
		</div>
	);
}

const navActive = "border-primary/30 bg-primary-muted text-foreground";
const navIdle =
	"border-transparent text-muted-foreground hover:bg-muted hover:text-foreground";

function NavItems({
	isSuperAdmin,
	section,
	onSectionChange,
	onNavigate,
}: {
	isSuperAdmin: boolean;
	section: AdminSection;
	onSectionChange: (section: AdminSection) => void;
	onNavigate?: () => void;
}) {
	const item = (target: AdminSection) =>
		cn(
			"flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border px-3 text-left text-sm font-medium transition-colors",
			section === target ? navActive : navIdle,
			focusRing,
		);
	const go = (target: AdminSection) => () => {
		onSectionChange(target);
		onNavigate?.();
	};
	return (
		<nav aria-label="Seções do Console Admin" className="flex flex-col gap-1">
			<p className="px-3 pt-1 pb-2 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
				Operação
			</p>
			{isSuperAdmin ? (
				<button
					type="button"
					onClick={go("admins")}
					aria-current={section === "admins" ? "page" : undefined}
					data-admin-nav="admins"
					className={item("admins")}
				>
					<Users
						className={cn(
							"size-4 shrink-0",
							section === "admins" ? "text-primary" : "text-muted-foreground",
						)}
						strokeWidth={1.5}
					/>
					<span className="min-w-0 flex-1 truncate">Administradores</span>
					<span className="rounded-md border border-primary/30 px-1.5 py-0.5 text-[10px] font-medium text-primary">
						Só você
					</span>
				</button>
			) : null}
			<button
				type="button"
				onClick={go("pilots")}
				aria-current={section === "pilots" ? "page" : undefined}
				data-admin-nav="pilots"
				className={item("pilots")}
			>
				<RpgBanner
					className={cn(
						"size-4 shrink-0",
						section === "pilots" ? "text-primary" : "text-muted-foreground",
					)}
					strokeWidth={1.5}
				/>
				<span className="min-w-0 flex-1 truncate">Recursos</span>
			</button>
			<button
				type="button"
				onClick={go("plans")}
				aria-current={section === "plans" ? "page" : undefined}
				data-admin-nav="plans"
				className={item("plans")}
			>
				<Wallet
					className={cn(
						"size-4 shrink-0",
						section === "plans" ? "text-primary" : "text-muted-foreground",
					)}
					strokeWidth={1.5}
				/>
				<span className="min-w-0 flex-1 truncate">Planos &amp; Auditoria</span>
			</button>
		</nav>
	);
}

function LockNote() {
	return (
		<div className="rounded-xl border border-border bg-card p-3">
			<p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
				<Lock className="size-3.5 text-primary" strokeWidth={1.5} />
				Trava no banco (RLS)
			</p>
			<p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
				Admins delegados acessam apenas Recursos e Planos. Toda ação exige
				sessão verificada no banco.
			</p>
		</div>
	);
}

function SessionFooter({
	isSuperAdmin,
	email,
	onNavigate,
}: {
	isSuperAdmin: boolean;
	email: string | null;
	onNavigate?: () => void;
}) {
	return (
		<div
			className="rounded-xl border border-border bg-card p-3"
			data-admin-session=""
		>
			<p className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold tracking-[0.08em] text-primary uppercase">
				<span
					className="size-1.5 shrink-0 rounded-full bg-primary"
					aria-hidden="true"
				/>
				{isSuperAdmin ? "Super-Admin" : "Admin"} · Sessão verificada
			</p>
			{email ? (
				<p className="mt-1.5 truncate text-xs text-foreground">{email}</p>
			) : null}
			<Link
				to="/dashboard"
				onClick={onNavigate}
				data-admin-back=""
				className={cn(
					"mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground",
					focusRing,
				)}
			>
				<ArrowLeft className="size-3.5" strokeWidth={1.5} />
				Voltar ao app
			</Link>
		</div>
	);
}

/** Casca "Opção A — Console Lateral" do Console Admin (1440 e 390). */
export function AdminShell({
	isSuperAdmin,
	email,
	section,
	onSectionChange,
	children,
}: AdminShellProps) {
	const [menuOpen, setMenuOpen] = useState(false);
	const drawerId = useId();
	const triggerRef = useRef<HTMLButtonElement | null>(null);
	const drawerRef = useRef<HTMLDivElement | null>(null);

	const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
		triggerRef.current = event.currentTarget;
		setMenuOpen(true);
	};
	const closeMenu = () => setMenuOpen(false);

	// useEffect justificado: ao abrir, a gaveta mobile é um overlay externo
	// montado agora; o foco precisa ir para dentro dela depois do commit, e
	// ao fechar precisa voltar ao botão que a abriu. Não há estado derivado.
	useEffect(() => {
		if (menuOpen) {
			drawerRef.current
				?.querySelector<HTMLElement>("[data-admin-drawer-close]")
				?.focus();
			return;
		}
		const trigger = triggerRef.current;
		if (trigger) {
			triggerRef.current = null;
			trigger.focus();
		}
	}, [menuOpen]);

	// useEffect justificado: listener global de teclado para Escape, que vale
	// mesmo se o foco sair da gaveta. É assinatura de evento externo.
	useEffect(() => {
		if (!menuOpen) return;
		const onKey = (event: globalThis.KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				setMenuOpen(false);
			}
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [menuOpen]);

	const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key !== "Tab") return;
		const root = drawerRef.current;
		if (!root) return;
		const focusable = [
			...root.querySelectorAll<HTMLElement>(
				'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
			),
		];
		if (focusable.length === 0) return;
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;
		if (event.shiftKey && (active === first || !root.contains(active))) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && (active === last || !root.contains(active))) {
			event.preventDefault();
			first.focus();
		}
	};
	const sectionLabel =
		section === "admins"
			? "Administradores"
			: section === "plans"
				? "Planos & Auditoria"
				: "Recursos";

	return (
		<div
			className="flex h-dvh overflow-hidden bg-background text-foreground"
			data-admin-shell=""
		>
			{/* Desktop: sidebar dedicada */}
			<aside
				className="hidden w-[256px] shrink-0 flex-col border-r border-border bg-sidebar md:flex"
				data-admin-sidebar=""
			>
				<div className="px-5 pt-5 pb-4">
					<Brand />
				</div>
				<div className="flex-1 overflow-y-auto px-3">
					<NavItems
						isSuperAdmin={isSuperAdmin}
						section={section}
						onSectionChange={onSectionChange}
					/>
					<div className="mt-5 px-0">
						<LockNote />
					</div>
				</div>
				<div className="p-3">
					<SessionFooter isSuperAdmin={isSuperAdmin} email={email} />
				</div>
			</aside>

			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				{/* Mobile: topo com logo, rótulo e botão de menu */}
				<header
					className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4 md:hidden"
					data-admin-topbar=""
				>
					<Brand compact />
					<button
						type="button"
						aria-label="Abrir menu do console"
						aria-expanded={menuOpen}
						aria-controls={drawerId}
						data-admin-menu-button=""
						onClick={openMenu}
						className={cn(
							"inline-flex size-[44px] shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground",
							focusRing,
						)}
					>
						<Menu className="size-5" strokeWidth={1.5} />
					</button>
				</header>

				{/* Mobile: seletor de seção */}
				<div className="shrink-0 border-b border-border px-4 py-3 md:hidden">
					<button
						type="button"
						aria-expanded={menuOpen}
						aria-controls={drawerId}
						data-admin-section-selector=""
						onClick={openMenu}
						className={cn(
							"flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border border-border bg-card px-3 text-left text-sm font-medium text-foreground",
							focusRing,
						)}
					>
						{section === "admins" ? (
							<Users
								className="size-4 shrink-0 text-primary"
								strokeWidth={1.5}
							/>
						) : section === "plans" ? (
							<Wallet
								className="size-4 shrink-0 text-primary"
								strokeWidth={1.5}
							/>
						) : (
							<RpgBanner
								className="size-4 shrink-0 text-primary"
								strokeWidth={1.5}
							/>
						)}
						<span className="min-w-0 flex-1 truncate">{sectionLabel}</span>
						{isSuperAdmin && section === "admins" ? (
							<span className="rounded-md border border-primary/30 px-1.5 py-0.5 text-[10px] font-medium text-primary">
								Só você
							</span>
						) : null}
						<ChevronDown
							className="size-4 shrink-0 text-muted-foreground"
							strokeWidth={1.5}
						/>
					</button>
				</div>

				<main
					className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden"
					aria-label="Conteúdo do Console Admin"
				>
					{children}
				</main>

				<footer
					className="shrink-0 border-t border-border px-4 py-2 md:hidden"
					data-admin-mobile-footer=""
				>
					<div className="flex min-h-[44px] items-center justify-between gap-3">
						<p className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-primary uppercase">
							<span
								className="size-1.5 shrink-0 rounded-full bg-primary"
								aria-hidden="true"
							/>
							<span className="truncate">
								{isSuperAdmin ? "Super-Admin" : "Admin"} · Sessão verificada
							</span>
						</p>
						<Link
							to="/dashboard"
							data-admin-back-mobile=""
							className={cn(
								"inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg text-xs font-medium text-muted-foreground",
								focusRing,
							)}
						>
							<ArrowLeft className="size-3.5" strokeWidth={1.5} />
							Voltar ao app
						</Link>
					</div>
				</footer>
			</div>

			{/* Mobile: gaveta sólida, sem blur */}
			{menuOpen ? (
				<div className="fixed inset-0 z-[120] md:hidden" id={drawerId}>
					<button
						type="button"
						aria-label="Fechar menu do console"
						className="absolute inset-0 bg-background/80"
						onClick={closeMenu}
					/>
					<div
						role="dialog"
						aria-modal="true"
						aria-label="Menu do Console Admin"
						data-admin-drawer=""
						ref={drawerRef}
						tabIndex={-1}
						onKeyDown={trapFocus}
						className="absolute inset-y-0 left-0 flex w-[300px] max-w-[85vw] flex-col border-r border-border bg-sidebar"
					>
						<div className="flex h-16 items-center justify-between gap-3 px-4">
							<Brand compact />
							<button
								type="button"
								aria-label="Fechar menu do console"
								data-admin-drawer-close=""
								onClick={closeMenu}
								className={cn(
									"inline-flex size-[44px] items-center justify-center rounded-lg border border-border bg-card text-foreground",
									focusRing,
								)}
							>
								<X className="size-5" strokeWidth={1.5} />
							</button>
						</div>
						<div className="flex-1 overflow-y-auto px-3">
							<NavItems
								isSuperAdmin={isSuperAdmin}
								section={section}
								onSectionChange={onSectionChange}
								onNavigate={closeMenu}
							/>
							<div className="mt-5">
								<LockNote />
							</div>
						</div>
						<div className="p-3">
							<SessionFooter
								isSuperAdmin={isSuperAdmin}
								email={email}
								onNavigate={closeMenu}
							/>
						</div>
					</div>
				</div>
			) : null}
		</div>
	);
}
