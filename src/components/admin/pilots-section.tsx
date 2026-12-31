import { Search, Sparkles, X } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	adminListPilotCampaigns,
	adminSetCampaignPilot,
	type PilotCampaignRow,
	type PilotKind,
} from "@/lib/admin/admin-api";
import {
	adminErrorMessage,
	isAdminPermissionError,
} from "@/lib/admin/admin-errors";
import { cn } from "@/lib/utils";
import { FeatureUsersSection } from "./feature-users-section";

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Classes dos inputs do /admin: placeholder legível e sem borda vermelha no erro. */
export const adminInputClass =
	"placeholder:text-muted-foreground! aria-invalid:border-primary! aria-invalid:ring-primary/30! dark:aria-invalid:border-primary!";

/** Botão primário roxo chapado, sem o gradiente do Button padrão. */
export const adminPrimaryButtonClass =
	"inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-transparent bg-primary bg-none px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-60";

const PILOT_LABEL: Record<PilotKind, string> = {
	ia_mesa: "IA da Mesa",
	library: "Biblioteca PDF",
	vtt_v2: "Mesa V2",
};

const PILOTS: PilotKind[] = ["ia_mesa", "library", "vtt_v2"];

function pilotEnabled(row: PilotCampaignRow, pilot: PilotKind): boolean {
	if (pilot === "ia_mesa") return row.iaMesaEnabled;
	if (pilot === "library") return row.libraryEnabled;
	return row.vttV2Enabled;
}

export function shortCampaignId(id: string): string {
	return id.slice(0, 8);
}

type ListState =
	| { status: "loading" }
	| { status: "ready"; rows: PilotCampaignRow[] }
	| { status: "error"; message: string; permission: boolean };

function PilotSwitch({
	row,
	pilot,
	busy,
	locked = false,
	onToggle,
	className,
}: {
	row: PilotCampaignRow;
	pilot: PilotKind;
	busy: boolean;
	/** Outro toggle está salvando: desabilita visualmente este também. */
	locked?: boolean;
	onToggle: (row: PilotCampaignRow, pilot: PilotKind) => void;
	className?: string;
}) {
	const enabled = pilotEnabled(row, pilot);
	return (
		<button
			type="button"
			role="switch"
			aria-checked={enabled}
			aria-label={`${PILOT_LABEL[pilot]} de ${row.campaignName}`}
			aria-busy={busy || undefined}
			disabled={busy || locked}
			data-pilot-switch={pilot}
			onClick={() => onToggle(row, pilot)}
			className={cn(
				"inline-flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-60",
				enabled
					? "border-primary/40 bg-primary-muted text-foreground"
					: "border-border bg-secondary text-muted-foreground hover:text-foreground",
				focusRing,
				className,
			)}
		>
			<span className="truncate">{PILOT_LABEL[pilot]}</span>
			<span className="flex items-center gap-1.5">
				<span
					aria-hidden="true"
					className={cn(
						"relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
						enabled ? "border-primary bg-primary" : "border-border bg-muted",
					)}
				>
					<span
						className={cn(
							"absolute size-3.5 rounded-full transition-[left]",
							enabled
								? "left-[18px] bg-primary-foreground"
								: "left-[3px] bg-muted-foreground",
						)}
					/>
				</span>
				<span className="w-[58px] text-left">
					{busy ? "Salvando..." : enabled ? "Ativo" : "Inativo"}
				</span>
			</span>
		</button>
	);
}

function Counter({ label, value }: { label: string; value: number }) {
	return (
		<div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-card px-3 py-2.5">
			<span className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
				{label}
			</span>
			<span
				className="text-lg font-semibold text-foreground tabular-nums"
				data-pilot-counter=""
			>
				{value}
			</span>
		</div>
	);
}

/** Seção Pilotos: IA da Mesa, Biblioteca e Mesa V2 (Super-Admin e admin delegado). */
export function PilotsSection() {
	const toast = useToast();
	const searchId = useId();

	const [list, setList] = useState<ListState>({ status: "loading" });
	const [term, setTerm] = useState("");
	const [appliedTerm, setAppliedTerm] = useState("");
	const [saving, setSaving] = useState<string | null>(null);
	const [mutationError, setMutationError] = useState<string | null>(null);

	const loadList = useCallback(async (search: string) => {
		try {
			const rows = await adminListPilotCampaigns(search);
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
	// externo (RPC no banco). Não sincroniza estado local. Busca, limpar
	// busca, recarga após ligar/desligar piloto e "Tentar novamente"
	// acontecem nos handlers.
	useEffect(() => {
		let active = true;
		adminListPilotCampaigns(null)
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

	const runSearch = (search: string) => {
		setAppliedTerm(search);
		setList({ status: "loading" });
		void loadList(search);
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
		setList({ status: "loading" });
		void loadList(appliedTerm);
	};

	const toggle = async (row: PilotCampaignRow, pilot: PilotKind) => {
		const key = `${row.campaignId}:${pilot}`;
		if (saving) return;
		const enabled = pilotEnabled(row, pilot);
		setSaving(key);
		setMutationError(null);
		try {
			await adminSetCampaignPilot(row.campaignId, pilot, !enabled);
			toast.info({
				title: PILOT_LABEL[pilot] + (!enabled ? " ativada" : " desativada"),
				description: row.campaignName,
				noBlur: true,
				closeTouch: true,
			});
			await loadList(appliedTerm);
		} catch (cause) {
			const message = adminErrorMessage(cause);
			setMutationError(message);
			toast.info({
				title: "Não foi possível alterar o piloto",
				description: message,
				noBlur: true,
				closeTouch: true,
			});
		} finally {
			setSaving(null);
		}
	};

	const rows = list.status === "ready" ? list.rows : [];
	const iaCount = rows.filter((row) => row.iaMesaEnabled).length;
	const libCount = rows.filter((row) => row.libraryEnabled).length;
	const v2Count = rows.filter((row) => row.vttV2Enabled).length;
	const showClear = term.trim() !== "" || appliedTerm !== "";

	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
				Pilotos de recursos
			</p>
			<h1 className="font-display mt-2 text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
				Pilotos IA da Mesa &amp; Biblioteca
			</h1>
			<p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
				Busque uma campanha por ID, nome ou e-mail exato do dono e ligue ou
				desligue a IA da Mesa, a Biblioteca PDF e a Mesa V2. O dono aparece
				mascarado.
			</p>

			<section
				data-pilot-search-card=""
				className="mt-6 rounded-2xl border border-border bg-card p-4 md:p-6"
			>
				<form onSubmit={handleSearch} noValidate>
					<label
						htmlFor={searchId}
						className="text-xs font-medium text-muted-foreground"
					>
						Buscar campanha
					</label>
					<div className="mt-1.5 flex flex-col gap-2 md:flex-row md:items-center">
						<div className="relative min-w-0 flex-1">
							<Search
								className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
								strokeWidth={1.5}
							/>
							<Input
								id={searchId}
								type="search"
								autoComplete="off"
								placeholder="ID, nome ou e-mail do dono"
								value={term}
								onChange={(e) => setTerm(e.target.value)}
								className={cn("pl-9", adminInputClass)}
							/>
						</div>
						<div className="flex gap-2">
							<button
								type="submit"
								data-pilot-search-button=""
								className={cn(
									adminPrimaryButtonClass,
									focusRing,
									"flex-1 md:flex-none",
								)}
							>
								<Search className="size-4" strokeWidth={1.5} />
								Buscar
							</button>
							{showClear ? (
								<button
									type="button"
									onClick={clearSearch}
									data-pilot-clear-button=""
									className={cn(
										"inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground hover:bg-accent md:flex-none",
										focusRing,
									)}
								>
									<X className="size-4" strokeWidth={1.5} />
									Limpar busca
								</button>
							) : null}
						</div>
					</div>
				</form>
			</section>

			{list.status === "ready" ? (
				<div
					className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3"
					data-pilot-counters=""
				>
					<Counter label="Campanhas" value={rows.length} />
					<Counter label="IA da Mesa ativa" value={iaCount} />
					<Counter label="Biblioteca ativa" value={libCount} />
					<Counter label="Mesa V2 ativa" value={v2Count} />
				</div>
			) : null}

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
				className="mt-4 rounded-2xl border border-border bg-card"
			>
				<div className="flex flex-col gap-1 px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 md:px-6 md:pt-5">
					<h2 className="text-base font-semibold text-foreground">Campanhas</h2>
					<span className="text-[11px] text-muted-foreground sm:text-right">
						{appliedTerm
							? `Filtro: "${appliedTerm}"`
							: "Pilotos ativos aparecem primeiro"}
					</span>
				</div>

				{list.status === "loading" ? (
					<output
						className="flex flex-col gap-3 px-4 pb-5 md:px-6"
						data-pilot-list-loading=""
						aria-label="Carregando campanhas"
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
						data-pilot-list-error=""
						role="alert"
					>
						<p className="text-sm text-foreground">
							{list.permission
								? "Sua sessão não tem mais permissão para gerenciar pilotos."
								: "Não foi possível carregar as campanhas."}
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

				{list.status === "ready" && rows.length === 0 ? (
					<div
						className="flex flex-col items-center gap-2 px-4 pt-4 pb-8 text-center"
						data-pilot-list-empty=""
					>
						<div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted">
							<Sparkles
								className="size-5 text-muted-foreground"
								strokeWidth={1.5}
							/>
						</div>
						<p className="text-sm font-medium text-foreground">
							Nenhuma campanha encontrada para este filtro
						</p>
					</div>
				) : null}

				{list.status === "ready" && rows.length > 0 ? (
					<>
						<table
							className="hidden w-full border-collapse text-sm md:table"
							data-pilot-table=""
						>
							<thead>
								<tr className="border-y border-border text-left text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
									<th scope="col" className="px-6 py-2.5 font-semibold">
										Campanha
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Dono
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										IA da Mesa
									</th>
									<th scope="col" className="px-4 py-2.5 font-semibold">
										Biblioteca PDF
									</th>
									<th scope="col" className="px-6 py-2.5 font-semibold">
										Mesa V2
									</th>
								</tr>
							</thead>
							<tbody>
								{rows.map((row) => (
									<tr
										key={row.campaignId}
										className="border-b border-border last:border-b-0"
										data-pilot-row=""
									>
										<td className="px-6 py-3">
											<p className="font-medium text-foreground">
												{row.campaignName}
											</p>
											<p
												className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums"
												data-pilot-id=""
											>
												ID {shortCampaignId(row.campaignId)}
											</p>
										</td>
										<td
											className="px-4 py-3 text-muted-foreground"
											data-pilot-owner=""
										>
											{row.ownerMasked || "—"}
										</td>
										{PILOTS.map((pilot) => (
											<td
												key={pilot}
												className={
													pilot === "vtt_v2" ? "px-6 py-3" : "px-4 py-3"
												}
											>
												<PilotSwitch
													row={row}
													pilot={pilot}
													busy={saving === `${row.campaignId}:${pilot}`}
													locked={saving !== null}
													onToggle={toggle}
												/>
											</td>
										))}
									</tr>
								))}
							</tbody>
						</table>

						<ul
							className="flex flex-col gap-3 px-4 pb-4 md:hidden"
							data-pilot-cards=""
						>
							{rows.map((row) => (
								<li
									key={row.campaignId}
									className="rounded-xl border border-border bg-background/40 p-3"
									data-pilot-card=""
								>
									<p className="font-medium break-words text-foreground">
										{row.campaignName}
									</p>
									<p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
										<span className="font-mono tabular-nums" data-pilot-id="">
											ID {shortCampaignId(row.campaignId)}
										</span>
										<span aria-hidden="true">·</span>
										<span data-pilot-owner="">
											Dono {row.ownerMasked || "—"}
										</span>
									</p>
									<div className="mt-3 flex flex-col gap-2">
										{PILOTS.map((pilot) => (
											<PilotSwitch
												key={pilot}
												row={row}
												pilot={pilot}
												busy={saving === `${row.campaignId}:${pilot}`}
												locked={saving !== null}
												onToggle={toggle}
												className="w-full"
											/>
										))}
									</div>
								</li>
							))}
						</ul>
					</>
				) : null}
			</section>

			<FeatureUsersSection />
		</div>
	);
}
