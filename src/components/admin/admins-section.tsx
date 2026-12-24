import { Loader2, Mail, UserPlus, Users } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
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
import { useToast } from "@/components/ui/toast";
import {
	adminGrantPlatformAdmin,
	adminListPlatformAdmins,
	adminRevokePlatformAdmin,
	normalizeAdminEmail,
	type PlatformAdminRow,
} from "@/lib/admin/admin-api";
import {
	AdminApiError,
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";
import { adminInputClass } from "./pilots-section";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const brtFormatter = new Intl.DateTimeFormat("pt-BR", {
	timeZone: "America/Sao_Paulo",
	day: "2-digit",
	month: "2-digit",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	hour12: false,
});

/** Data em BRT, no formato do mock: "18/12/2026 19:40". */
export function formatAdminDateBrt(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return "—";
	const parts = brtFormatter.formatToParts(date);
	const get = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value ?? "";
	const hour = get("hour") === "24" ? "00" : get("hour");
	return `${get("day")}/${get("month")}/${get("year")} ${hour}:${get("minute")}`;
}

type ListState =
	| { status: "loading" }
	| { status: "ready"; rows: PlatformAdminRow[] }
	| { status: "error"; message: string; permission: boolean };

function PermissionBadges() {
	return (
		<div className="flex flex-wrap gap-1.5">
			<span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
				Pilotos
			</span>
			<span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
				Planos
			</span>
		</div>
	);
}

function RevokeButton({
	admin,
	onRevoke,
	className,
}: {
	admin: PlatformAdminRow;
	onRevoke: (admin: PlatformAdminRow) => void;
	className?: string;
}) {
	return (
		<button
			type="button"
			onClick={() => onRevoke(admin)}
			aria-label={`Revogar acesso de ${admin.email}`}
			data-admin-revoke=""
			className={cn(
				"inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent",
				focusRing,
				className,
			)}
		>
			Revogar
		</button>
	);
}

/** Seção Administradores do Console Admin (somente Super-Admin). */
export function AdminsSection() {
	const toast = useToast();
	const emailId = useId();
	const noteId = useId();
	const formErrorId = useId();

	const [list, setList] = useState<ListState>({ status: "loading" });
	const [email, setEmail] = useState("");
	const [note, setNote] = useState("");
	const [formError, setFormError] = useState<string | null>(null);
	const [granting, setGranting] = useState(false);
	const [revokeTarget, setRevokeTarget] = useState<PlatformAdminRow | null>(
		null,
	);
	const [revoking, setRevoking] = useState(false);
	const [revokeError, setRevokeError] = useState<string | null>(null);

	const loadList = useCallback(async () => {
		try {
			const rows = await adminListPlatformAdmins();
			setList({ status: "ready", rows });
		} catch (cause) {
			setList({
				status: "error",
				message: adminErrorMessage(cause),
				permission: isAdminPermissionError(cause),
			});
		}
	}, []);

	// useEffect justificado: carga inicial da lista, que vem de um sistema
	// externo (RPC no banco). Não sincroniza estado local. As recargas depois
	// de conceder/revogar e o "Tentar novamente" acontecem nos handlers.
	useEffect(() => {
		let active = true;
		adminListPlatformAdmins()
			.then((rows) => {
				if (active) setList({ status: "ready", rows });
			})
			.catch((cause: unknown) => {
				if (active) {
					setList({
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

	const retry = () => {
		setList({ status: "loading" });
		void loadList();
	};

	const handleGrant = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (granting) return;
		const normalized = normalizeAdminEmail(email);
		if (!normalized) {
			setFormError("Informe o e-mail da conta.");
			return;
		}
		if (!EMAIL_PATTERN.test(normalized)) {
			setFormError("Informe um e-mail válido.");
			return;
		}
		setFormError(null);
		setGranting(true);
		try {
			const result = await adminGrantPlatformAdmin(normalized, note);
			if (result?.alreadyAdmin) {
				setFormError("Esta conta já é administradora.");
				return;
			}
			setEmail("");
			setNote("");
			toast.info({
				title: "Administrador concedido",
				description: `${result?.email || normalized} agora pode gerenciar Pilotos e Planos.`,
				noBlur: true,
				closeTouch: true,
			});
			await loadList();
		} catch (cause) {
			if (cause instanceof AdminApiError && cause.kind === "not_found") {
				setFormError(
					"Conta não encontrada ou com e-mail ainda não confirmado.",
				);
				return;
			}
			const message = adminErrorMessage(cause);
			setFormError(message);
			toast.info({
				title: "Não foi possível conceder",
				description: message,
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setGranting(false);
		}
	};

	const openRevoke = (admin: PlatformAdminRow) => {
		setRevokeError(null);
		setRevokeTarget(admin);
	};

	const closeRevoke = () => {
		if (revoking) return;
		setRevokeTarget(null);
		setRevokeError(null);
	};

	const confirmRevoke = async () => {
		if (!revokeTarget || revoking) return;
		setRevoking(true);
		setRevokeError(null);
		try {
			const result = await adminRevokePlatformAdmin(revokeTarget.userId);
			setRevokeTarget(null);
			toast.info({
				title:
					result?.revoked === false
						? "Acesso já estava revogado"
						: "Acesso revogado",
				description: `${revokeTarget.email} não gerencia mais Pilotos e Planos.`,
				noBlur: true,
				closeTouch: true,
			});
			await loadList();
		} catch (cause) {
			const message = adminErrorMessage(cause);
			setRevokeError(message);
			toast.info({
				title: "Não foi possível revogar",
				description: message,
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setRevoking(false);
		}
	};

	const count = list.status === "ready" ? list.rows.length : null;

	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
				Acesso exclusivo Super-Admin
			</p>
			<div className="mt-2 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
				<div className="min-w-0">
					<h1 className="font-display text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
						Administradores da plataforma
					</h1>
					<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
						Conceda ou revogue o papel de admin por e-mail cadastrado. Admins
						delegados gerenciam pilotos de IA/Biblioteca e planos.
					</p>
				</div>
				{count !== null ? (
					<span
						data-admin-count=""
						className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground"
					>
						<span
							className="size-1.5 rounded-full bg-primary"
							aria-hidden="true"
						/>
						<span className="tabular-nums">{count}</span>
						{count === 1 ? "admin ativo" : "admins ativos"}
					</span>
				) : null}
			</div>

			{/* Formulário de concessão */}
			<section
				aria-labelledby={`${emailId}-title`}
				data-admin-grant-card=""
				className="mt-6 rounded-2xl border border-border bg-card p-4 md:p-6"
			>
				<div className="flex flex-col gap-1 md:flex-row md:items-start md:justify-between">
					<div>
						<h2
							id={`${emailId}-title`}
							className="text-base font-semibold text-foreground"
						>
							Conceder acesso de administrador
						</h2>
						<p className="mt-1 text-sm text-muted-foreground">
							Informe o e-mail exato de uma conta já cadastrada e confirmada na
							plataforma.
						</p>
					</div>
					<span className="hidden shrink-0 rounded-md border border-border bg-muted px-2 py-1 text-[11px] text-muted-foreground md:inline-flex">
						Escopo: Pilotos + Planos
					</span>
				</div>
				<form onSubmit={handleGrant} noValidate className="mt-4">
					<div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-start">
						<div className="flex flex-col gap-1.5">
							<label
								htmlFor={emailId}
								className="text-xs font-medium text-muted-foreground md:sr-only"
							>
								E-mail
							</label>
							<div className="relative">
								<Mail
									className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
									strokeWidth={1.5}
								/>
								<Input
									id={emailId}
									type="email"
									inputMode="email"
									autoComplete="off"
									placeholder="carla.mestre@exemplo.com"
									value={email}
									onChange={(e) => {
										setEmail(e.target.value);
										if (formError) setFormError(null);
									}}
									aria-invalid={formError ? true : undefined}
									aria-describedby={formError ? formErrorId : undefined}
									disabled={granting}
									className={cn("pl-9", adminInputClass)}
								/>
							</div>
						</div>
						<div className="flex flex-col gap-1.5">
							<label
								htmlFor={noteId}
								className="text-xs font-medium text-muted-foreground md:sr-only"
							>
								Nota opcional
							</label>
							<Input
								id={noteId}
								type="text"
								maxLength={200}
								placeholder="Nota opcional (ex.: suporte de mesas)"
								value={note}
								onChange={(e) => setNote(e.target.value)}
								disabled={granting}
								className={adminInputClass}
							/>
						</div>
						<Button
							type="submit"
							disabled={granting}
							aria-busy={granting || undefined}
							data-admin-grant-button=""
							style={{ backgroundImage: "none" }}
							className={cn(
								"min-h-[44px] gap-1.5 rounded-lg border-transparent bg-primary bg-none px-4 text-sm font-semibold text-primary-foreground shadow-none hover:bg-primary/90 hover:shadow-none disabled:opacity-60",
								"w-full md:w-auto",
							)}
						>
							{granting ? (
								<Loader2
									className="size-4 animate-spin"
									strokeWidth={1.5}
									aria-hidden="true"
									data-admin-grant-spinner=""
								/>
							) : (
								<UserPlus className="size-4" strokeWidth={1.5} />
							)}
							{granting ? "Concedendo..." : "Conceder admin"}
						</Button>
					</div>
					{formError ? (
						<p
							id={formErrorId}
							role="alert"
							data-admin-form-error=""
							className="mt-2 text-sm text-foreground"
						>
							{formError}
						</p>
					) : null}
					<p className="mt-2 text-[11px] text-muted-foreground md:hidden">
						Escopo liberado: Pilotos + Planos
					</p>
				</form>
			</section>

			{/* Lista */}
			<section
				data-admin-section="admins"
				className="mt-4 rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-1 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 md:px-6 md:pt-5">
					<h2 className="text-base font-semibold text-foreground">
						Administradores ativos
					</h2>
					<span className="text-[11px] text-muted-foreground sm:text-right">
						Revogação tem efeito imediato no banco
					</span>
				</div>

				{list.status === "loading" ? (
					<output
						className="flex flex-col gap-3 px-4 pb-5 md:px-6"
						data-admin-list-loading=""
						aria-label="Carregando administradores"
					>
						{[0, 1, 2].map((i) => (
							<div
								key={i}
								className="h-[60px] rounded-xl border border-border bg-muted"
							/>
						))}
					</output>
				) : null}

				{list.status === "error" ? (
					<div
						className="flex flex-col items-start gap-3 px-4 pb-5 md:px-6"
						data-admin-list-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{list.permission
								? "Sua sessão não tem mais permissão para gerenciar administradores."
								: "Não foi possível carregar os administradores."}
						</p>
						<p className="text-sm text-muted-foreground">{list.message}</p>
						<button
							type="button"
							onClick={retry}
							className={cn(
								"inline-flex min-h-[44px] items-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground",
								focusRing,
							)}
						>
							Tentar novamente
						</button>
					</div>
				) : null}

				{list.status === "ready" && list.rows.length === 0 ? (
					<div
						className="flex flex-col items-center gap-2 px-4 pt-4 pb-8 text-center"
						data-admin-list-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<Users
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							Nenhum administrador delegado ainda
						</p>
						<p className="text-sm text-muted-foreground">
							Conceda acesso pelo formulário acima.
						</p>
					</div>
				) : null}

				{list.status === "ready" && list.rows.length > 0 ? (
					<>
						{/* Desktop: tabela */}
						<table
							className="hidden w-full border-collapse text-sm md:table"
							data-admin-table=""
						>
							<thead>
								<tr className="border-y border-border text-left text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
									<th scope="col" className="px-6 py-2.5 font-semibold">
										E-mail cadastrado
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Concedido por
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Data (BRT)
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Permissões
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
								{list.rows.map((admin) => (
									<tr
										key={admin.userId}
										className="border-b border-border last:border-b-0"
										data-admin-row=""
									>
										<td className="px-6 py-3">
											<p className="font-medium text-foreground">
												{admin.email}
											</p>
											{admin.note ? (
												<p className="mt-0.5 text-xs text-muted-foreground">
													{admin.note}
												</p>
											) : null}
										</td>
										<td className="px-4 py-3 text-muted-foreground">
											{admin.grantedByEmail ?? "—"}
										</td>
										<td
											className="px-4 py-3 text-foreground tabular-nums"
											data-admin-date=""
										>
											{formatAdminDateBrt(admin.grantedAt)}
										</td>
										<td className="px-4 py-3">
											<PermissionBadges />
										</td>
										<td className="px-6 py-3 text-right">
											<RevokeButton admin={admin} onRevoke={openRevoke} />
										</td>
									</tr>
								))}
							</tbody>
						</table>

						{/* Mobile: cards */}
						<ul
							className="flex flex-col gap-3 px-4 pb-4 md:hidden"
							data-admin-cards=""
						>
							{list.rows.map((admin) => (
								<li
									key={admin.userId}
									className="rounded-xl border border-border bg-background/40 p-3"
									data-admin-card=""
								>
									<p className="font-medium break-all text-foreground">
										{admin.email}
									</p>
									{admin.note ? (
										<p className="mt-0.5 text-xs text-muted-foreground">
											{admin.note}
										</p>
									) : null}
									<div className="mt-2">
										<PermissionBadges />
									</div>
									<dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
										<div className="min-w-0">
											<dt className="text-muted-foreground">Concedido por</dt>
											<dd className="truncate text-foreground">
												{admin.grantedByEmail ?? "—"}
											</dd>
										</div>
										<div className="min-w-0 text-right">
											<dt className="text-muted-foreground">Data (BRT)</dt>
											<dd
												className="text-foreground tabular-nums"
												data-admin-date=""
											>
												{formatAdminDateBrt(admin.grantedAt)}
											</dd>
										</div>
									</dl>
									<RevokeButton
										admin={admin}
										onRevoke={openRevoke}
										className="mt-3 w-full"
									/>
								</li>
							))}
						</ul>
					</>
				) : null}
			</section>

			<Dialog
				open={revokeTarget !== null}
				onOpenChange={(open) => {
					if (!open) closeRevoke();
				}}
			>
				<DialogContent
					overlayClassName="backdrop-blur-none"
					className="bg-card backdrop-blur-none"
					closeButtonSize="icon-touch"
					data-admin-revoke-dialog=""
				>
					<DialogHeader>
						<DialogTitle>Revogar acesso de administrador</DialogTitle>
						<DialogDescription>
							{revokeTarget
								? `${revokeTarget.email} perde na hora o acesso a Pilotos e Planos. Você pode conceder de novo depois.`
								: ""}
						</DialogDescription>
					</DialogHeader>
					{revokeError ? (
						<p role="alert" className="text-sm text-foreground">
							{revokeError}
						</p>
					) : null}
					<DialogFooter>
						<button
							type="button"
							onClick={closeRevoke}
							disabled={revoking}
							data-admin-revoke-cancel=""
							className={cn(
								"inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground disabled:opacity-50",
								focusRing,
							)}
						>
							Cancelar
						</button>
						<Button
							type="button"
							variant="outline"
							size="touch"
							onClick={confirmRevoke}
							loading={revoking}
							loadingText="Revogando..."
							data-admin-revoke-confirm=""
						>
							Revogar acesso
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
