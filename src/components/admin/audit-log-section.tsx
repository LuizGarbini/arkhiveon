import { ScrollText } from "lucide-react";
import {
	forwardRef,
	useCallback,
	useEffect,
	useImperativeHandle,
	useState,
} from "react";
import type { AuditLogRow } from "@/lib/admin/admin-api";
import { adminListAuditLog } from "@/lib/admin/admin-api";
import {
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";
import { formatAdminDateBrt } from "./admins-section";

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export interface AuditLogHandle {
	reload: () => Promise<void>;
}

const ACTION_LABEL: Record<string, string> = {
	grant_admin: "Concedeu admin",
	revoke_admin: "Revogou admin",
	enable_ia_pilot: "Ativou IA da Mesa",
	disable_ia_pilot: "Desativou IA da Mesa",
	enable_library_pilot: "Ativou Biblioteca PDF",
	disable_library_pilot: "Desativou Biblioteca PDF",
	set_user_plan: "Alterou plano",
	enable_vtt_v2_pilot: "Ativou Mesa V2 na mesa",
	disable_vtt_v2_pilot: "Desativou Mesa V2 na mesa",
	grant_user_feature: "Liberou Mesa V2 para a pessoa",
	revoke_user_feature: "Tirou Mesa V2 da pessoa",
};

export function auditActionLabel(action: string): string {
	return ACTION_LABEL[action] ?? action;
}

function planName(value: unknown): string | null {
	if (value === "pro") return "Pro";
	if (value === "free") return "Free";
	return null;
}

export function auditSummary(row: AuditLogRow): string {
	const meta = row.metadata;
	if (row.action === "set_user_plan") {
		const from = planName(meta.previous_plan);
		const to = planName(meta.new_plan ?? meta.plan);
		if (from && to) return `${from} → ${to}`;
		if (to) return `Plano ${to}`;
	}
	if (typeof meta.note === "string" && meta.note.trim()) return meta.note;
	if (typeof meta.reason === "string" && meta.reason.trim()) return meta.reason;
	return "—";
}

function auditTarget(row: AuditLogRow): string {
	if (row.targetCampaignName) return row.targetCampaignName;
	if (row.targetUserMasked) return row.targetUserMasked;
	return "—";
}

type AuditState =
	| { status: "loading" }
	| { status: "ready"; rows: AuditLogRow[] }
	| { status: "error"; message: string; permission: boolean };

/** Auditoria recente do Console Admin (Super-Admin e admin delegado). */
export const AuditLogSection = forwardRef<AuditLogHandle>(
	function AuditLogSection(_props, ref) {
		const [state, setState] = useState<AuditState>({ status: "loading" });

		const reload = useCallback(async () => {
			try {
				const rows = await adminListAuditLog(30);
				setState({ status: "ready", rows });
			} catch (cause) {
				setState({
					status: "error",
					message: adminErrorMessage(cause),
					permission: isAdminPermissionError(cause),
				});
			}
		}, []);

		useImperativeHandle(ref, () => ({ reload }), [reload]);

		// useEffect justificado: carga inicial da auditoria, que vem de um
		// sistema externo (RPC no banco). Não sincroniza estado local. As
		// recargas depois de mudar plano e o "Tentar novamente" são chamadas
		// explicitamente (handle.reload nos handlers da seção Planos).
		useEffect(() => {
			let active = true;
			adminListAuditLog(30)
				.then((rows) => {
					if (active) setState({ status: "ready", rows });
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

		const retry = () => {
			setState({ status: "loading" });
			void reload();
		};

		return (
			<section
				data-admin-section="audit"
				className="mt-4 rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-1 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 md:px-6 md:pt-5">
					<h2 className="text-base font-semibold text-foreground">
						Auditoria recente
					</h2>
					<span className="text-[11px] text-muted-foreground sm:text-right">
						Últimas ações no Console Admin
					</span>
				</div>

				{state.status === "loading" ? (
					<output
						className="flex flex-col gap-3 px-4 pb-5 md:px-6"
						data-audit-loading=""
						aria-label="Carregando auditoria"
					>
						{[0, 1, 2].map((i) => (
							<div
								key={i}
								className="h-[52px] rounded-xl border border-border bg-muted"
							/>
						))}
					</output>
				) : null}

				{state.status === "error" ? (
					<div
						className="flex flex-col items-start gap-3 px-4 pb-5 md:px-6"
						data-audit-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{state.permission
								? "Sua sessão não tem mais permissão para ver a auditoria."
								: "Não foi possível carregar a auditoria."}
						</p>
						<p className="text-sm text-muted-foreground">{state.message}</p>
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

				{state.status === "ready" && state.rows.length === 0 ? (
					<div
						className="flex flex-col items-center gap-2 px-4 pt-4 pb-8 text-center"
						data-audit-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<ScrollText
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							Nenhuma ação registrada ainda
						</p>
					</div>
				) : null}

				{state.status === "ready" && state.rows.length > 0 ? (
					<>
						<table
							className="hidden w-full border-collapse text-sm md:table"
							data-audit-table=""
						>
							<thead>
								<tr className="border-y border-border text-left text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
									<th scope="col" className="px-6 py-2.5 font-semibold">
										Data (BRT)
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Quem fez
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Ação
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Alvo
									</th>
									<th scope="col" className="px-6 py-2.5 font-semibold">
										Resumo
									</th>
								</tr>
							</thead>
							<tbody>
								{state.rows.map((row) => (
									<tr
										key={row.id}
										className="border-b border-border last:border-b-0"
										data-audit-row=""
									>
										<td
											className="px-6 py-3 whitespace-nowrap text-foreground tabular-nums"
											data-audit-date=""
										>
											{formatAdminDateBrt(row.createdAt)}
										</td>
										<td className="px-4 py-3 text-muted-foreground">
											{row.actorMasked || "—"}
										</td>
										<td className="px-4 py-3 text-foreground">
											{auditActionLabel(row.action)}
										</td>
										<td className="px-4 py-3 text-muted-foreground">
											{auditTarget(row)}
										</td>
										<td className="px-6 py-3 text-muted-foreground">
											{auditSummary(row)}
										</td>
									</tr>
								))}
							</tbody>
						</table>

						<ul
							className="flex flex-col gap-3 px-4 pb-4 md:hidden"
							data-audit-cards=""
						>
							{state.rows.map((row) => (
								<li
									key={row.id}
									className="rounded-xl border border-border bg-background/40 p-3"
									data-audit-card=""
								>
									<div className="flex items-start justify-between gap-2">
										<p className="font-medium text-foreground">
											{auditActionLabel(row.action)}
										</p>
										<span
											className="shrink-0 text-xs text-muted-foreground tabular-nums"
											data-audit-date=""
										>
											{formatAdminDateBrt(row.createdAt)}
										</span>
									</div>
									<dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
										<div className="min-w-0">
											<dt className="text-muted-foreground">Quem fez</dt>
											<dd className="truncate text-foreground">
												{row.actorMasked || "—"}
											</dd>
										</div>
										<div className="min-w-0">
											<dt className="text-muted-foreground">Alvo</dt>
											<dd className="truncate text-foreground">
												{auditTarget(row)}
											</dd>
										</div>
									</dl>
									<p className="mt-2 text-xs text-muted-foreground">
										{auditSummary(row)}
									</p>
								</li>
							))}
						</ul>
					</>
				) : null}
			</section>
		);
	},
);
