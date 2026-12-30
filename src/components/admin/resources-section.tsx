import { Search, UserPlus, X } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { RpgBanner } from "@/components/icons/rpg-icons";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	type AuditLogRow,
	adminListAuditLog,
	adminListFeatureUsers,
	adminListPilotCampaigns,
	adminRevokeUserFeature,
	adminSetCampaignPilot,
	type FeatureUserRow,
	type PilotCampaignRow,
	type PilotKind,
} from "@/lib/admin/admin-api";
import {
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";
import { formatAdminDateBrt } from "./admins-section";
import { auditActionLabel } from "./audit-log-section";
import { GrantFeatureForm } from "./feature-users-section";
import {
	adminInputClass,
	adminPrimaryButtonClass,
	PILOT_LABEL,
	PilotSwitch,
	pilotEnabled,
	shortCampaignId,
} from "./pilots-section";

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const secondaryButton =
	"inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60";

/** Ordem das colunas de recurso, a mesma dos cartões. */
const COLUMNS: PilotKind[] = ["vtt_v2", "ia_mesa", "library"];

const RESOURCES: {
	kind: PilotKind;
	stage: string;
	description: string;
	scope: string;
}[] = [
	{
		kind: "vtt_v2",
		stage: "Beta fechado",
		description:
			"Editor de mapas e aventuras prontas. A mesa atual continua disponível para todos.",
		scope: "Por pessoa ou por mesa",
	},
	{
		kind: "ia_mesa",
		stage: "Piloto",
		description: "Assistente do mestre dentro da mesa virtual.",
		scope: "Só por mesa",
	},
	{
		kind: "library",
		stage: "Piloto",
		description: "Livros e suplementos em PDF dentro da campanha.",
		scope: "Só por mesa",
	},
];

/** Ações da auditoria que são liberação ou retirada de recurso. */
const RESOURCE_ACTIONS = new Set([
	"enable_ia_pilot",
	"disable_ia_pilot",
	"enable_library_pilot",
	"disable_library_pilot",
	"enable_vtt_v2_pilot",
	"disable_vtt_v2_pilot",
	"grant_user_feature",
	"revoke_user_feature",
]);

const RECENT_LIMIT = 5;

export type ResourceTab = "all" | "people" | "campaigns";

const TABS: { id: ResourceTab; label: string }[] = [
	{ id: "all", label: "Todos" },
	{ id: "people", label: "Pessoas" },
	{ id: "campaigns", label: "Mesas" },
];

type Loadable<T> =
	| { status: "loading" }
	| { status: "ready"; rows: T[] }
	| { status: "error"; message: string; permission: boolean };

function failed(cause: unknown): {
	status: "error";
	message: string;
	permission: boolean;
} {
	return {
		status: "error",
		message: adminErrorMessage(cause),
		permission: isAdminPermissionError(cause),
	};
}

/** Últimas ações de recurso, da mais recente para a mais antiga. */
export function recentResourceChanges(rows: AuditLogRow[]): AuditLogRow[] {
	return rows
		.filter((row) => RESOURCE_ACTIONS.has(row.action))
		.slice(0, RECENT_LIMIT);
}

/** Pessoas cujo e-mail contém o termo buscado (sem diferenciar maiúsculas). */
export function filterFeatureUsers(
	rows: FeatureUserRow[],
	term: string,
): FeatureUserRow[] {
	const needle = term.trim().toLowerCase();
	if (!needle) return rows;
	return rows.filter((row) => row.email.toLowerCase().includes(needle));
}

function PersonSwitch({
	row,
	busy,
	locked,
	onRevoke,
}: {
	row: FeatureUserRow;
	busy: boolean;
	locked: boolean;
	onRevoke: (row: FeatureUserRow) => void;
}) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={true}
			aria-label={`Mesa V2 de ${row.email}`}
			aria-busy={busy || undefined}
			disabled={busy || locked}
			data-person-switch="vtt_v2"
			onClick={() => onRevoke(row)}
			className={cn(
				"inline-flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg border border-primary/40 bg-primary-muted px-3 text-xs font-medium text-foreground transition-colors disabled:opacity-60",
				focusRing,
			)}
		>
			<span className="truncate">Mesa V2</span>
			<span className="flex items-center gap-1.5">
				<span
					aria-hidden="true"
					className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-primary bg-primary"
				>
					<span className="absolute left-[18px] size-3.5 rounded-full bg-primary-foreground" />
				</span>
				<span className="w-[58px] text-left">
					{busy ? "Salvando..." : "Ativo"}
				</span>
			</span>
		</button>
	);
}

function TypeBadge({ children }: { children: string }) {
	return (
		<span className="rounded-full bg-primary-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
			{children}
		</span>
	);
}

/**
 * Seção Recursos do Console Admin: cada recurso em teste (Mesa V2, IA da
 * Mesa, Biblioteca PDF) é liberado por pessoa ou por mesa numa tabela só.
 */
export function ResourcesSection({
	onOpenAudit,
}: {
	/** Leva para onde a auditoria completa vive hoje (Planos & Auditoria). */
	onOpenAudit?: () => void;
}) {
	const toast = useToast();
	const searchId = useId();

	const [campaigns, setCampaigns] = useState<Loadable<PilotCampaignRow>>({
		status: "loading",
	});
	const [people, setPeople] = useState<Loadable<FeatureUserRow>>({
		status: "loading",
	});
	const [audit, setAudit] = useState<Loadable<AuditLogRow>>({
		status: "loading",
	});
	const [tab, setTab] = useState<ResourceTab>("all");
	const [term, setTerm] = useState("");
	const [appliedTerm, setAppliedTerm] = useState("");
	const [saving, setSaving] = useState<string | null>(null);
	const [mutationError, setMutationError] = useState<string | null>(null);
	const [granting, setGranting] = useState(false);

	const loadCampaigns = useCallback(async (search: string) => {
		try {
			setCampaigns({
				status: "ready",
				rows: await adminListPilotCampaigns(search || null),
			});
		} catch (cause) {
			setCampaigns(failed(cause));
		}
	}, []);

	const loadPeople = useCallback(async () => {
		try {
			setPeople({
				status: "ready",
				rows: await adminListFeatureUsers("vtt_v2"),
			});
		} catch (cause) {
			setPeople(failed(cause));
		}
	}, []);

	const loadAudit = useCallback(async () => {
		try {
			setAudit({ status: "ready", rows: await adminListAuditLog(30) });
		} catch (cause) {
			setAudit(failed(cause));
		}
	}, []);

	// useEffect justificado: carga inicial das três listas, que vêm de um
	// sistema externo (RPCs no banco). Não sincroniza estado local. Busca,
	// recargas depois de ligar/desligar e "Tentar novamente" acontecem nos
	// handlers.
	useEffect(() => {
		let active = true;
		const guard =
			<T,>(set: (value: Loadable<T>) => void) =>
			(value: Loadable<T>) => {
				if (active) set(value);
			};
		const run = <T,>(
			request: Promise<T[]>,
			set: (value: Loadable<T>) => void,
		) => {
			const safe = guard(set);
			request
				.then((rows) => safe({ status: "ready", rows }))
				.catch((cause: unknown) => safe(failed(cause)));
		};
		run(adminListPilotCampaigns(null), setCampaigns);
		run(adminListFeatureUsers("vtt_v2"), setPeople);
		run(adminListAuditLog(30), setAudit);
		return () => {
			active = false;
		};
	}, []);

	const runSearch = (search: string) => {
		setAppliedTerm(search);
		setCampaigns({ status: "loading" });
		void loadCampaigns(search);
	};

	const handleSearch = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		runSearch(term.trim());
	};

	const clearSearch = () => {
		setTerm("");
		runSearch("");
	};

	const retry = () => {
		if (campaigns.status === "error") {
			setCampaigns({ status: "loading" });
			void loadCampaigns(appliedTerm);
		}
		if (people.status === "error") {
			setPeople({ status: "loading" });
			void loadPeople();
		}
	};

	const toggleCampaign = async (row: PilotCampaignRow, pilot: PilotKind) => {
		if (saving) return;
		const enabled = pilotEnabled(row, pilot);
		setSaving(`${row.campaignId}:${pilot}`);
		setMutationError(null);
		try {
			await adminSetCampaignPilot(row.campaignId, pilot, !enabled);
			toast.info({
				title: PILOT_LABEL[pilot] + (!enabled ? " ativada" : " desativada"),
				description: row.campaignName,
				noBlur: true,
				closeTouch: true,
			});
			await Promise.all([loadCampaigns(appliedTerm), loadAudit()]);
		} catch (cause) {
			const message = adminErrorMessage(cause);
			setMutationError(message);
			toast.info({
				title: "Não foi possível alterar o recurso",
				description: message,
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setSaving(null);
		}
	};

	const revokePerson = async (row: FeatureUserRow) => {
		if (saving) return;
		setSaving(`person:${row.userId}`);
		setMutationError(null);
		try {
			await adminRevokeUserFeature(row.userId, "vtt_v2");
			toast.info({
				title: "Mesa V2 retirada",
				description: `${row.email} volta a ver só a mesa atual.`,
				noBlur: true,
				closeTouch: true,
			});
			await Promise.all([loadPeople(), loadAudit()]);
		} catch (cause) {
			const message = adminErrorMessage(cause);
			setMutationError(message);
			toast.info({
				title: "Não foi possível tirar a Mesa V2",
				description: message,
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setSaving(null);
		}
	};

	const showPeople = tab !== "campaigns";
	const showCampaigns = tab !== "people";
	const peopleRows =
		showPeople && people.status === "ready"
			? filterFeatureUsers(people.rows, appliedTerm)
			: [];
	const campaignRows =
		showCampaigns && campaigns.status === "ready" ? campaigns.rows : [];
	const loading =
		(showPeople && people.status === "loading") ||
		(showCampaigns && campaigns.status === "loading");
	const errors = [
		showCampaigns && campaigns.status === "error" ? campaigns : null,
		showPeople && people.status === "error" ? people : null,
	].filter((entry) => entry !== null);
	const isEmpty =
		!loading &&
		errors.length === 0 &&
		peopleRows.length === 0 &&
		campaignRows.length === 0;
	const showClear = term.trim() !== "" || appliedTerm !== "";
	const recent =
		audit.status === "ready" ? recentResourceChanges(audit.rows) : [];

	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="min-w-0">
					<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
						Console Admin
					</p>
					<h1 className="font-display mt-2 text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
						Recursos
					</h1>
					<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
						Cada recurso em teste é liberado por pessoa ou por mesa. Quem não
						está liberado não vê nenhuma entrada para ele.
					</p>
				</div>
				<button
					type="button"
					onClick={() => setGranting(true)}
					aria-expanded={granting}
					data-resource-grant-open=""
					className={cn(adminPrimaryButtonClass, focusRing)}
				>
					<UserPlus className="size-4" strokeWidth={1.5} />
					Liberar acesso
				</button>
			</div>

			{granting ? (
				<section
					data-resource-grant-panel=""
					className="mt-4 rounded-2xl border border-border bg-card p-4 md:p-6"
				>
					<GrantFeatureForm
						autoFocus
						onCancel={() => setGranting(false)}
						onGranted={() => Promise.all([loadPeople(), loadAudit()])}
					/>
				</section>
			) : null}

			<ul
				className="mt-6 grid gap-3 md:grid-cols-3"
				data-resource-cards=""
				aria-label="Recursos em teste"
			>
				{RESOURCES.map((resource) => (
					<li
						key={resource.kind}
						data-resource-card={resource.kind}
						className="flex flex-col rounded-2xl border border-border bg-card p-4"
					>
						<div className="flex items-center justify-between gap-2">
							<h2 className="text-[15px] font-semibold text-foreground">
								{PILOT_LABEL[resource.kind]}
							</h2>
							<TypeBadge>{resource.stage}</TypeBadge>
						</div>
						<p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
							{resource.description}
						</p>
						<p className="mt-3 text-xs text-muted-foreground">
							{resource.scope}
						</p>
					</li>
				))}
			</ul>

			{mutationError ? (
				<p
					role="alert"
					data-pilot-mutation-error=""
					className="mt-4 rounded-xl border border-primary/30 bg-card px-4 py-3 text-sm text-foreground"
				>
					{mutationError}
				</p>
			) : null}

			<section
				data-admin-section="pilots"
				aria-label="Quem tem cada recurso"
				className="mt-4 overflow-hidden rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-3 px-4 pt-3 pb-3 md:px-6 lg:flex-row lg:items-center lg:justify-between">
					<fieldset className="flex gap-1" data-resource-tabs="">
						<legend className="sr-only">Mostrar</legend>
						{TABS.map((entry) => (
							<button
								key={entry.id}
								type="button"
								aria-pressed={tab === entry.id}
								data-resource-tab={entry.id}
								onClick={() => setTab(entry.id)}
								className={cn(
									"inline-flex min-h-[44px] items-center border-b-2 px-3.5 text-[13px] font-semibold transition-colors",
									tab === entry.id
										? "border-primary text-foreground"
										: "border-transparent text-muted-foreground hover:text-foreground",
									focusRing,
								)}
							>
								{entry.label}
							</button>
						))}
					</fieldset>
					<form
						onSubmit={handleSearch}
						noValidate
						className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:w-[460px]"
					>
						<label htmlFor={searchId} className="sr-only">
							Buscar por e-mail ou nome da mesa
						</label>
						<div className="relative min-w-0 flex-1">
							<Search
								className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.5}
							/>
							<Input
								id={searchId}
								type="search"
								autoComplete="off"
								placeholder="E-mail ou nome da mesa"
								value={term}
								onChange={(e) => setTerm(e.target.value)}
								className={cn("pl-9", adminInputClass)}
							/>
						</div>
						<div className="flex gap-2">
							<button
								type="submit"
								data-pilot-search-button=""
								className={cn(secondaryButton, focusRing, "flex-1")}
							>
								Buscar
							</button>
							{showClear ? (
								<button
									type="button"
									onClick={clearSearch}
									data-pilot-clear-button=""
									aria-label="Limpar busca"
									className={cn(secondaryButton, focusRing, "px-3")}
								>
									<X className="size-4" strokeWidth={1.5} />
								</button>
							) : null}
						</div>
					</form>
				</div>

				{loading ? (
					<output
						className="flex flex-col gap-3 border-t border-border px-4 py-5 md:px-6"
						data-pilot-list-loading=""
						aria-label="Carregando recursos"
					>
						{[0, 1, 2].map((i) => (
							<div
								key={i}
								className="h-[60px] rounded-xl border border-border bg-muted"
							/>
						))}
					</output>
				) : null}

				{errors.length > 0 ? (
					<div
						className="flex flex-col items-start gap-3 border-t border-border px-4 py-5 md:px-6"
						data-pilot-list-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{errors.some((entry) => entry.permission)
								? "Sua sessão não tem mais permissão para gerenciar recursos."
								: "Não foi possível carregar quem tem cada recurso."}
						</p>
						<p className="text-sm text-muted-foreground">{errors[0].message}</p>
						<button
							type="button"
							onClick={retry}
							className={cn(secondaryButton, focusRing)}
						>
							Tentar novamente
						</button>
					</div>
				) : null}

				{isEmpty ? (
					<div
						className="flex flex-col items-center gap-2 border-t border-border px-4 py-8 text-center"
						data-pilot-list-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<RpgBanner
								className="size-5 text-muted-foreground"
								aria-hidden="true"
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							{appliedTerm
								? "Nada encontrado para esta busca"
								: tab === "people"
									? "Ninguém com recurso liberado individualmente"
									: "Nenhuma mesa encontrada"}
						</p>
					</div>
				) : null}

				{peopleRows.length + campaignRows.length > 0 ? (
					<div className="overflow-x-auto" data-resource-scroll="">
						<table
							className="w-full min-w-[820px] border-collapse text-sm"
							data-pilot-table=""
						>
							<thead>
								<tr className="border-y border-border text-left text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
									<th scope="col" className="px-4 py-2.5 font-semibold md:px-6">
										Quem
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Tipo
									</th>
									{COLUMNS.map((pilot) => (
										<th
											key={pilot}
											scope="col"
											className="px-4 py-2.5 font-semibold"
										>
											{PILOT_LABEL[pilot]}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{campaignRows.map((row) => (
									<tr
										key={row.campaignId}
										className="border-b border-border last:border-b-0"
										data-pilot-row=""
									>
										<td className="px-4 py-3 md:px-6">
											<p className="font-medium text-foreground">
												{row.campaignName}
											</p>
											<p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
												<span
													className="font-mono tabular-nums"
													data-pilot-id=""
												>
													ID {shortCampaignId(row.campaignId)}
												</span>
												<span aria-hidden="true">·</span>
												<span data-pilot-owner="">
													Dono {row.ownerMasked || "—"}
												</span>
											</p>
										</td>
										<td className="px-4 py-3">
											<TypeBadge>Mesa</TypeBadge>
										</td>
										{COLUMNS.map((pilot) => (
											<td key={pilot} className="px-4 py-3">
												<PilotSwitch
													row={row}
													pilot={pilot}
													busy={saving === `${row.campaignId}:${pilot}`}
													locked={saving !== null}
													onToggle={toggleCampaign}
												/>
											</td>
										))}
									</tr>
								))}
								{peopleRows.map((row) => (
									<tr
										key={row.userId}
										className="border-b border-border last:border-b-0"
										data-person-row=""
									>
										<td className="px-4 py-3 md:px-6">
											<p className="font-medium break-all text-foreground">
												{row.email}
											</p>
											{row.grantedByMasked ? (
												<p className="mt-0.5 text-xs text-muted-foreground">
													Liberado por {row.grantedByMasked}
												</p>
											) : null}
										</td>
										<td className="px-4 py-3">
											<TypeBadge>Pessoa</TypeBadge>
										</td>
										<td className="px-4 py-3">
											<PersonSwitch
												row={row}
												busy={saving === `person:${row.userId}`}
												locked={saving !== null}
												onRevoke={revokePerson}
											/>
										</td>
										<td
											className="px-4 py-3 text-xs text-muted-foreground"
											data-person-unavailable="ia_mesa"
										>
											Só por mesa
										</td>
										<td
											className="px-4 py-3 text-xs text-muted-foreground"
											data-person-unavailable="library"
										>
											Só por mesa
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				) : null}
			</section>

			<section
				data-admin-section="resource-changes"
				className="mt-4 rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-2 pb-1 md:px-6">
					<h2 className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
						Últimas alterações
					</h2>
					{onOpenAudit ? (
						<button
							type="button"
							onClick={onOpenAudit}
							data-resource-open-audit=""
							className={cn(
								"inline-flex min-h-[44px] items-center rounded-lg text-[13px] font-semibold text-muted-foreground hover:text-foreground",
								focusRing,
							)}
						>
							Ver auditoria completa
						</button>
					) : null}
				</div>
				{audit.status === "loading" ? (
					<output
						className="block border-t border-border px-4 py-4 text-sm text-muted-foreground md:px-6"
						data-resource-changes-loading=""
					>
						Carregando alterações...
					</output>
				) : null}
				{audit.status === "error" ? (
					<p
						role="alert"
						className="border-t border-border px-4 py-4 text-sm text-muted-foreground md:px-6"
						data-resource-changes-error=""
					>
						Não foi possível carregar as últimas alterações. {audit.message}
					</p>
				) : null}
				{audit.status === "ready" && recent.length === 0 ? (
					<p
						className="border-t border-border px-4 py-4 text-sm text-muted-foreground md:px-6"
						data-resource-changes-empty=""
					>
						Nenhuma liberação recente.
					</p>
				) : null}
				{recent.length > 0 ? (
					<ul data-resource-changes="">
						{recent.map((row) => (
							<li
								key={row.id}
								data-resource-change=""
								className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-4 py-2.5 md:px-6"
							>
								<span className="min-w-0 flex-1 text-sm text-foreground">
									{auditActionLabel(row.action)}
									{row.targetCampaignName || row.targetUserMasked ? (
										<span className="text-muted-foreground">
											{" · "}
											{row.targetCampaignName ?? row.targetUserMasked}
										</span>
									) : null}
								</span>
								<span className="text-xs text-muted-foreground tabular-nums">
									{row.actorMasked} · {formatAdminDateBrt(row.createdAt)}
								</span>
							</li>
						))}
					</ul>
				) : null}
			</section>
		</div>
	);
}
