import { CreditCard, Info, Search, Wallet } from "lucide-react";
import {
	type FormEvent,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
	type AdminUserRow,
	adminListUsers,
	adminLookupUserPlan,
	adminSetUserPlan,
	type UserPlanName,
	type UserPlanRow,
} from "@/lib/admin/admin-api";
import {
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";
import { formatAdminDateBrt } from "./admins-section";
import { type AuditLogHandle, AuditLogSection } from "./audit-log-section";
import { adminInputClass, adminPrimaryButtonClass } from "./pilots-section";

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const outlineButtonClass =
	"inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const PAGE_SIZE = 20;
const SCAN_SIZE = 100;

type PlanFilter = "all" | "pro" | "free";

function isPlanFilter(value: unknown): value is PlanFilter {
	return value === "all" || value === "pro" || value === "free";
}

/** Storage em pt-BR, ex.: "128,4 MB". */
export function formatStorage(bytes: number): string {
	const mb = bytes / (1024 * 1024);
	return `${mb.toLocaleString("pt-BR", {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	})} MB`;
}

export function planLabel(plan: UserPlanName): string {
	return plan === "pro" ? "Pro" : "Free";
}

function PlanBadge({ plan }: { plan: UserPlanName }) {
	return (
		<span
			data-plan-badge={plan}
			className={cn(
				"inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
				plan === "pro"
					? "border-primary/40 bg-primary/15 text-primary"
					: "border-border bg-muted text-muted-foreground",
			)}
		>
			{planLabel(plan)}
		</span>
	);
}

function ConfirmBadge({ confirmed }: { confirmed: boolean }) {
	return (
		<span
			data-confirm-badge={confirmed ? "confirmed" : "pending"}
			className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
		>
			{confirmed ? "Confirmado" : "Pendente"}
		</span>
	);
}

function StripeNote({ active }: { active: boolean }) {
	return (
		<div
			data-stripe-note={active ? "active" : "none"}
			className="flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground"
		>
			<CreditCard
				className="mt-0.5 size-4 shrink-0 text-muted-foreground"
				strokeWidth={1.5}
			/>
			<p>
				{active
					? "Esta conta tem assinatura Stripe ativa. Um webhook futuro do Stripe pode sobrescrever este plano."
					: "Sem assinatura Stripe ativa."}
			</p>
		</div>
	);
}

interface PendingChange {
	email: string;
	plan: UserPlanName;
	hasActiveStripe: boolean;
}

interface PlansSectionProps {
	isSuperAdmin: boolean;
}

/** Seção Planos & Auditoria: lista de usuários (Super-Admin) ou busca por e-mail exato (delegado). */
export function PlansSection({ isSuperAdmin }: PlansSectionProps) {
	const auditRef = useRef<AuditLogHandle>(null);
	const reloadAudit = useCallback(() => {
		void auditRef.current?.reload();
	}, []);

	return (
		<div className="flex flex-col" data-admin-plans="">
			{isSuperAdmin ? (
				<SuperAdminUsers onChanged={reloadAudit} />
			) : (
				<DelegatedPlanLookup onChanged={reloadAudit} />
			)}
			<AuditLogSection ref={auditRef} />
		</div>
	);
}

type UsersState =
	| { status: "loading" }
	| {
			status: "ready";
			rows: AdminUserRow[];
			total: number;
			start: number;
			end: number;
			page: number;
			pages: number;
	  }
	| { status: "error"; message: string; permission: boolean };

interface PageResult {
	rows: AdminUserRow[];
	total: number;
	start: number;
	end: number;
	page: number;
	pages: number;
}

/**
 * Busca uma página. Sem filtro de plano, a paginação é do banco. Com filtro
 * Pro/Free (a RPC não filtra por plano), varre todas as páginas da busca em
 * blocos de 100 e pagina no cliente, mantendo o total coerente.
 */
async function fetchUsersPage(
	search: string,
	filter: PlanFilter,
	page: number,
): Promise<PageResult> {
	if (filter === "all") {
		const rows = await adminListUsers({
			search,
			limit: PAGE_SIZE,
			offset: page * PAGE_SIZE,
		});
		const total = rows[0]?.totalCount ?? 0;
		const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
		const start = rows.length === 0 ? 0 : page * PAGE_SIZE + 1;
		return {
			rows,
			total,
			start,
			end: page * PAGE_SIZE + rows.length,
			page,
			pages,
		};
	}
	const all: AdminUserRow[] = [];
	let offset = 0;
	let total = 0;
	for (;;) {
		const chunk = await adminListUsers({
			search,
			limit: SCAN_SIZE,
			offset,
		});
		all.push(...chunk);
		total = chunk[0]?.totalCount ?? total;
		offset += chunk.length;
		if (chunk.length < SCAN_SIZE || offset >= total) break;
	}
	const filtered = all.filter((row) => row.plan === filter);
	const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
	const safePage = Math.min(page, pages - 1);
	const rows = filtered.slice(
		safePage * PAGE_SIZE,
		safePage * PAGE_SIZE + PAGE_SIZE,
	);
	return {
		rows,
		total: filtered.length,
		start: rows.length === 0 ? 0 : safePage * PAGE_SIZE + 1,
		end: safePage * PAGE_SIZE + rows.length,
		page: safePage,
		pages,
	};
}

function SuperAdminUsers({ onChanged }: { onChanged: () => void }) {
	const toast = useToast();
	const searchId = useId();
	const filterId = useId();
	const [draft, setDraft] = useState("");
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<PlanFilter>("all");
	const [page, setPage] = useState(0);
	const [state, setState] = useState<UsersState>({ status: "loading" });
	const [busyId, setBusyId] = useState<string | null>(null);
	const [pending, setPending] = useState<PendingChange | null>(null);
	const [confirming, setConfirming] = useState(false);

	const load = useCallback(
		async (nextSearch: string, nextFilter: PlanFilter, nextPage: number) => {
			try {
				const result = await fetchUsersPage(nextSearch, nextFilter, nextPage);
				setPage(result.page);
				setState({ status: "ready", ...result });
			} catch (cause) {
				setState({
					status: "error",
					message: adminErrorMessage(cause),
					permission: isAdminPermissionError(cause),
				});
			}
		},
		[],
	);

	// useEffect justificado: carga inicial da lista de usuários, que vem de um
	// sistema externo (RPC admin_list_users). Busca, filtro, paginação e
	// recarga depois de mudar plano acontecem nos handlers abaixo.
	useEffect(() => {
		let active = true;
		fetchUsersPage("", "all", 0)
			.then((result) => {
				if (active) setState({ status: "ready", ...result });
			})
			.catch((cause: unknown) => {
				if (active) {
					setState({
						status: "error",
						message: adminErrorMessage(cause),
						permission: isAdminPermissionError(cause),
					});
				}
			});
		return () => {
			active = false;
		};
	}, []);

	const onSearch = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const next = draft.trim();
		setSearch(next);
		setPage(0);
		setState({ status: "loading" });
		void load(next, filter, 0);
	};

	const onFilter = (value: unknown) => {
		if (!isPlanFilter(value)) return;
		setFilter(value);
		setPage(0);
		setState({ status: "loading" });
		void load(search, value, 0);
	};

	const goPage = (next: number) => {
		setPage(next);
		setState({ status: "loading" });
		void load(search, filter, next);
	};

	const retry = () => {
		setState({ status: "loading" });
		void load(search, filter, page);
	};

	const applyPlan = async (email: string, plan: UserPlanName) => {
		await adminSetUserPlan(email, plan);
		await load(search, filter, page);
		onChanged();
		toast.info({
			title: plan === "pro" ? "Plano Pro concedido" : "Plano voltou para Free",
			description: email,
			noBlur: true,
			closeTouch: true,
		});
	};

	const grantPro = async (row: AdminUserRow) => {
		setBusyId(row.userId);
		try {
			await applyPlan(row.email, "pro");
		} catch (cause) {
			toast.info({
				title: "Não foi possível alterar o plano",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setBusyId(null);
		}
	};

	const askDowngrade = async (row: AdminUserRow) => {
		setBusyId(row.userId);
		try {
			const detail = await adminLookupUserPlan(row.email);
			setPending({
				email: row.email,
				plan: "free",
				hasActiveStripe: detail?.hasActiveStripe ?? false,
			});
		} catch (cause) {
			toast.info({
				title: "Não foi possível verificar a assinatura",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setBusyId(null);
		}
	};

	const confirmPending = async () => {
		if (!pending) return;
		setConfirming(true);
		try {
			await applyPlan(pending.email, pending.plan);
			setPending(null);
		} catch (cause) {
			toast.info({
				title: "Não foi possível alterar o plano",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setConfirming(false);
		}
	};

	const ready = state.status === "ready" ? state : null;

	return (
		<>
			<section
				data-admin-section="plans"
				className="rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-1 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 md:px-6 md:pt-5">
					<h2 className="text-base font-semibold text-foreground">
						Planos dos usuários
					</h2>
					<span className="text-[11px] text-muted-foreground sm:text-right">
						Conceda ou remova o Pro direto na lista
					</span>
				</div>

				<form
					onSubmit={onSearch}
					className="flex flex-col gap-3 px-4 pb-4 md:flex-row md:items-end md:px-6"
					data-users-search=""
				>
					<div className="flex min-w-0 flex-1 flex-col gap-1.5">
						<label
							htmlFor={searchId}
							className="text-xs font-medium text-muted-foreground"
						>
							Buscar por e-mail
						</label>
						<div className="relative">
							<Search
								className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.5}
							/>
							<Input
								id={searchId}
								type="search"
								value={draft}
								onChange={(e) => setDraft(e.target.value)}
								placeholder="Trecho do e-mail"
								autoComplete="off"
								className={cn("min-h-[44px] pl-9", adminInputClass)}
								data-users-search-input=""
							/>
						</div>
					</div>
					<div className="flex flex-col gap-1.5 md:w-44">
						<label
							htmlFor={filterId}
							className="text-xs font-medium text-muted-foreground"
						>
							Plano
						</label>
						<Select
							id={filterId}
							value={filter}
							onChange={(e) => onFilter(e.target.value)}
							aria-label="Filtrar por plano"
							data-plan-filter=""
							className="min-h-[44px]"
						>
							<option value="all">Todos</option>
							<option value="pro">Pro</option>
							<option value="free">Free</option>
						</Select>
					</div>
					<button
						type="submit"
						data-users-search-button=""
						className={cn(adminPrimaryButtonClass, focusRing, "md:self-end")}
					>
						<Search className="size-4" strokeWidth={1.5} />
						Buscar
					</button>
				</form>

				{state.status === "loading" ? (
					<output
						className="flex flex-col gap-3 px-4 pb-5 md:px-6"
						data-users-loading=""
						aria-label="Carregando usuários"
					>
						{[0, 1, 2].map((i) => (
							<div
								key={i}
								className="h-[56px] rounded-xl border border-border bg-muted"
							/>
						))}
					</output>
				) : null}

				{state.status === "error" ? (
					<div
						className="flex flex-col items-start gap-3 px-4 pb-5 md:px-6"
						data-users-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{state.permission
								? "Sua sessão não tem mais permissão para listar usuários."
								: "Não foi possível carregar os usuários."}
						</p>
						<p className="text-sm text-muted-foreground">{state.message}</p>
						<button
							type="button"
							onClick={retry}
							className={cn(outlineButtonClass, focusRing)}
						>
							Tentar novamente
						</button>
					</div>
				) : null}

				{ready && ready.rows.length === 0 ? (
					<div
						className="flex flex-col items-center gap-2 px-4 pt-4 pb-8 text-center"
						data-users-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<Wallet
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							Nenhum usuário encontrado
						</p>
					</div>
				) : null}

				{ready && ready.rows.length > 0 ? (
					<>
						<table
							className="hidden w-full border-collapse text-sm md:table"
							data-users-table=""
						>
							<thead>
								<tr className="border-y border-border text-left text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
									<th scope="col" className="px-6 py-2.5 font-semibold">
										E-mail
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Plano
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										E-mail confirmado
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Cadastro (BRT)
									</th>
									<th
										scope="col"
										className="px-6 py-2.5 text-right font-semibold"
									>
										Ação
									</th>
								</tr>
							</thead>
							<tbody>
								{ready.rows.map((row) => (
									<tr
										key={row.userId}
										className="border-b border-border last:border-b-0"
										data-user-row=""
									>
										<td className="max-w-[320px] truncate px-6 py-3 text-foreground">
											{row.email}
										</td>
										<td className="px-4 py-3">
											<PlanBadge plan={row.plan} />
										</td>
										<td className="px-4 py-3">
											<ConfirmBadge confirmed={row.emailConfirmedAt !== null} />
										</td>
										<td
											className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums"
											data-user-date=""
										>
											{formatAdminDateBrt(row.createdAt)}
										</td>
										<td className="px-6 py-3 text-right">
											<PlanAction
												row={row}
												busy={busyId !== null}
												onGrant={() => void grantPro(row)}
												onDowngrade={() => void askDowngrade(row)}
											/>
										</td>
									</tr>
								))}
							</tbody>
						</table>

						<ul
							className="flex flex-col gap-3 px-4 pb-4 md:hidden"
							data-users-cards=""
						>
							{ready.rows.map((row) => (
								<li
									key={row.userId}
									className="rounded-xl border border-border bg-background/40 p-3"
									data-user-card=""
								>
									<p className="truncate font-medium text-foreground">
										{row.email}
									</p>
									<div className="mt-2 flex flex-wrap items-center gap-2">
										<PlanBadge plan={row.plan} />
										<ConfirmBadge confirmed={row.emailConfirmedAt !== null} />
										<span
											className="ml-auto text-xs text-muted-foreground tabular-nums"
											data-user-date=""
										>
											{formatAdminDateBrt(row.createdAt)}
										</span>
									</div>
									<div className="mt-3">
										<PlanAction
											row={row}
											busy={busyId !== null}
											fullWidth
											onGrant={() => void grantPro(row)}
											onDowngrade={() => void askDowngrade(row)}
										/>
									</div>
								</li>
							))}
						</ul>

						<div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-6">
							<p
								className="text-xs text-muted-foreground tabular-nums"
								data-users-pagination-label=""
							>
								{"Mostrando " +
									ready.start +
									"–" +
									ready.end +
									" de " +
									ready.total +
									" usuários"}
							</p>
							<div className="flex gap-2">
								<button
									type="button"
									onClick={() => goPage(ready.page - 1)}
									disabled={ready.page <= 0}
									data-users-prev=""
									className={cn(outlineButtonClass, focusRing, "flex-1")}
								>
									Anterior
								</button>
								<button
									type="button"
									onClick={() => goPage(ready.page + 1)}
									disabled={ready.page >= ready.pages - 1}
									data-users-next=""
									className={cn(outlineButtonClass, focusRing, "flex-1")}
								>
									Próxima
								</button>
							</div>
						</div>
					</>
				) : null}
			</section>

			<PlanChangeDialog
				pending={pending}
				confirming={confirming}
				onCancel={() => setPending(null)}
				onConfirm={() => void confirmPending()}
			/>
		</>
	);
}

function PlanAction({
	row,
	busy,
	fullWidth,
	onGrant,
	onDowngrade,
}: {
	row: AdminUserRow;
	busy: boolean;
	fullWidth?: boolean;
	onGrant: () => void;
	onDowngrade: () => void;
}) {
	const confirmed = row.emailConfirmedAt !== null;
	if (row.plan === "pro") {
		return (
			<button
				type="button"
				onClick={onDowngrade}
				disabled={busy}
				data-plan-action="downgrade"
				className={cn(outlineButtonClass, focusRing, fullWidth && "w-full")}
			>
				Voltar para Free
			</button>
		);
	}
	return (
		<button
			type="button"
			onClick={onGrant}
			disabled={busy || !confirmed}
			title={confirmed ? undefined : "E-mail ainda não confirmado"}
			data-plan-action="grant"
			className={cn(adminPrimaryButtonClass, focusRing, fullWidth && "w-full")}
		>
			Conceder Pro
		</button>
	);
}

function PlanChangeDialog({
	pending,
	confirming,
	onCancel,
	onConfirm,
}: {
	pending: PendingChange | null;
	confirming: boolean;
	onCancel: () => void;
	onConfirm: () => void;
}) {
	const downgrade = pending?.plan === "free";
	return (
		<Dialog
			open={pending !== null}
			onOpenChange={(open) => {
				if (!open && !confirming) onCancel();
			}}
		>
			<DialogContent
				className="backdrop-blur-none"
				overlayClassName="backdrop-blur-none"
				closeButtonSize="icon-touch"
				data-plan-dialog=""
			>
				<DialogHeader>
					<DialogTitle>
						{downgrade ? "Voltar para Free" : "Conceder Pro"}
					</DialogTitle>
					<DialogDescription>
						{downgrade
							? "O usuário perde os benefícios do plano Pro."
							: "O usuário passa a ter o plano Pro."}{" "}
						<span className="mt-1 block font-medium text-foreground [overflow-wrap:anywhere]">
							{pending?.email ?? ""}
						</span>
					</DialogDescription>
				</DialogHeader>
				{pending?.hasActiveStripe ? (
					<StripeNote active />
				) : (
					<div className="flex items-start gap-2 text-sm text-muted-foreground">
						<Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
						<p>A alteração fica registrada na auditoria.</p>
					</div>
				)}
				<DialogFooter className="gap-2">
					<button
						type="button"
						onClick={onCancel}
						disabled={confirming}
						className={cn(outlineButtonClass, focusRing)}
					>
						Cancelar
					</button>
					<Button
						type="button"
						onClick={onConfirm}
						loading={confirming}
						data-plan-confirm=""
						style={{ backgroundImage: "none" }}
						className="min-h-[44px] bg-primary bg-none text-primary-foreground hover:bg-primary/90"
					>
						{downgrade ? "Confirmar volta para Free" : "Confirmar Pro"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

type LookupState =
	| { status: "idle" }
	| { status: "loading" }
	| { status: "not-found"; email: string }
	| { status: "ready"; row: UserPlanRow }
	| { status: "error"; message: string };

function DelegatedPlanLookup({ onChanged }: { onChanged: () => void }) {
	const toast = useToast();
	const emailId = useId();
	const [email, setEmail] = useState("");
	const [state, setState] = useState<LookupState>({ status: "idle" });
	const [pending, setPending] = useState<PendingChange | null>(null);
	const [confirming, setConfirming] = useState(false);
	const [saving, setSaving] = useState(false);

	const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const target = email.trim();
		if (!target) return;
		setState({ status: "loading" });
		try {
			const row = await adminLookupUserPlan(target);
			setState(
				row ? { status: "ready", row } : { status: "not-found", email: target },
			);
		} catch (cause) {
			setState({ status: "error", message: adminErrorMessage(cause) });
		}
	};

	const applyPlan = async (target: string, plan: UserPlanName) => {
		const updated = await adminSetUserPlan(target, plan);
		const fresh = updated ?? (await adminLookupUserPlan(target));
		if (fresh) setState({ status: "ready", row: fresh });
		onChanged();
		toast.info({
			title: plan === "pro" ? "Plano Pro concedido" : "Plano voltou para Free",
			description: target,
			noBlur: true,
			closeTouch: true,
		});
	};

	const requestChange = async (row: UserPlanRow) => {
		const next: UserPlanName = row.plan === "pro" ? "free" : "pro";
		if (next === "free" || row.hasActiveStripe) {
			setPending({
				email: row.email,
				plan: next,
				hasActiveStripe: row.hasActiveStripe,
			});
			return;
		}
		setSaving(true);
		try {
			await applyPlan(row.email, next);
		} catch (cause) {
			toast.info({
				title: "Não foi possível alterar o plano",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setSaving(false);
		}
	};

	const confirmPending = async () => {
		if (!pending) return;
		setConfirming(true);
		try {
			await applyPlan(pending.email, pending.plan);
			setPending(null);
		} catch (cause) {
			toast.info({
				title: "Não foi possível alterar o plano",
				description: adminErrorMessage(cause),
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setConfirming(false);
		}
	};

	return (
		<>
			<section
				data-admin-section="plans"
				data-plans-mode="delegated"
				className="rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-1 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 md:px-6 md:pt-5">
					<h2 className="text-base font-semibold text-foreground">
						Plano de um usuário
					</h2>
					<span className="text-[11px] text-muted-foreground sm:text-right">
						Busque pelo e-mail exato da conta
					</span>
				</div>
				<form
					onSubmit={(e) => void onSubmit(e)}
					className="flex flex-col gap-3 px-4 pb-4 md:flex-row md:items-end md:px-6"
					data-plan-lookup=""
				>
					<div className="flex min-w-0 flex-1 flex-col gap-1.5">
						<label
							htmlFor={emailId}
							className="text-xs font-medium text-muted-foreground"
						>
							E-mail do usuário
						</label>
						<div className="relative">
							<Search
								className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.5}
							/>
							<Input
								id={emailId}
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								placeholder="E-mail exato do usuário"
								autoComplete="off"
								className={cn("min-h-[44px] pl-9", adminInputClass)}
							/>
						</div>
					</div>
					<button
						type="submit"
						disabled={state.status === "loading"}
						data-plan-lookup-button=""
						className={cn(adminPrimaryButtonClass, focusRing)}
					>
						<Search className="size-4" strokeWidth={1.5} />
						{state.status === "loading" ? "Buscando..." : "Buscar"}
					</button>
				</form>

				{state.status === "not-found" ? (
					<p
						className="px-4 pb-5 text-sm text-muted-foreground md:px-6"
						data-plan-not-found=""
					>
						Nenhuma conta confirmada encontrada para{" "}
						<span className="text-foreground break-all">{state.email}</span>.
					</p>
				) : null}

				{state.status === "error" ? (
					<p
						role="alert"
						className="px-4 pb-5 text-sm text-foreground md:px-6"
						data-plan-lookup-error=""
					>
						{state.message}
					</p>
				) : null}

				{state.status === "ready" ? (
					<div
						className="mx-4 mb-5 flex flex-col gap-4 rounded-xl border border-border bg-background/40 p-4 md:mx-6"
						data-plan-user-card=""
					>
						<div className="flex flex-wrap items-center gap-2">
							<p className="min-w-0 flex-1 truncate font-medium text-foreground">
								{state.row.email}
							</p>
							<PlanBadge plan={state.row.plan} />
						</div>
						<dl className="grid gap-3 text-sm sm:grid-cols-2">
							<div>
								<dt className="text-xs text-muted-foreground">Plano atual</dt>
								<dd className="text-foreground">{planLabel(state.row.plan)}</dd>
							</div>
							<div>
								<dt className="text-xs text-muted-foreground">
									Uso de armazenamento
								</dt>
								<dd
									className="text-foreground tabular-nums"
									data-plan-storage=""
								>
									{formatStorage(state.row.storageUsedBytes)}
								</dd>
							</div>
						</dl>
						<StripeNote active={state.row.hasActiveStripe} />
						<button
							type="button"
							onClick={() => void requestChange(state.row)}
							disabled={saving}
							data-plan-action={
								state.row.plan === "pro" ? "downgrade" : "grant"
							}
							className={cn(
								state.row.plan === "pro"
									? outlineButtonClass
									: adminPrimaryButtonClass,
								focusRing,
								"w-full sm:w-auto sm:self-start",
							)}
						>
							{state.row.plan === "pro" ? "Voltar para Free" : "Conceder Pro"}
						</button>
					</div>
				) : null}
			</section>
			<PlanChangeDialog
				pending={pending}
				confirming={confirming}
				onCancel={() => setPending(null)}
				onConfirm={() => void confirmPending()}
			/>
		</>
	);
}
