import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { type AdminSection, AdminShell } from "@/components/admin/admin-shell";
import { AdminsSection } from "@/components/admin/admins-section";
import { PlansSection } from "@/components/admin/plans-section";
import { ResourcesSection } from "@/components/admin/resources-section";
import { useAdminCapabilities } from "@/lib/admin/use-admin-capabilities";
import { useAuth } from "@/lib/auth";

/** Nome de cada seção no endereço (`/admin?secao=recursos`). */
const SECTION_BY_PARAM: Record<string, AdminSection> = {
	administradores: "admins",
	recursos: "pilots",
	planos: "plans",
};

const PARAM_BY_SECTION: Record<AdminSection, string> = {
	admins: "administradores",
	pilots: "recursos",
	plans: "planos",
};

export const Route = createFileRoute("/admin")({
	// A seção fica no endereço: atualizar a página e o botão voltar funcionam.
	validateSearch: (search: Record<string, unknown>): { secao?: string } =>
		typeof search.secao === "string" && search.secao in SECTION_BY_PARAM
			? { secao: search.secao }
			: {},
	component: AdminPage,
});

function AdminPage() {
	const { session } = useAuth();
	const { isSuperAdmin, isPlatformAdmin, isLoading, error, refresh } =
		useAdminCapabilities();
	const { secao } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	// Sem `secao` no endereço, a seção inicial depende do papel.
	const chosen = secao ? SECTION_BY_PARAM[secao] : null;
	const setChosen = (next: AdminSection) =>
		void navigate({ search: { secao: PARAM_BY_SECTION[next] } });

	if (isLoading) {
		return (
			<div
				className="flex min-h-dvh items-center justify-center bg-background text-[13px] text-muted-foreground"
				data-admin-loading=""
			>
				Verificando acesso...
			</div>
		);
	}

	if (error) {
		return (
			<AdminAccessDenied
				title="Não foi possível verificar seu acesso"
				description={error}
				onRetry={refresh}
			/>
		);
	}

	// Gate de UI (CA6). A autorização real continua no banco (SA-1).
	if (!isPlatformAdmin) {
		return <AdminAccessDenied />;
	}

	// Super-Admin começa em Administradores; admin delegado começa em Recursos.
	const initial: AdminSection = isSuperAdmin ? "admins" : "pilots";
	const requested = chosen ?? initial;
	// Admin delegado nunca vê Administradores.
	const section: AdminSection =
		!isSuperAdmin && requested === "admins" ? "pilots" : requested;

	return (
		<AdminShell
			isSuperAdmin={isSuperAdmin}
			email={session?.user.email ?? null}
			section={section}
			onSectionChange={setChosen}
		>
			{section === "admins" ? (
				<AdminsSection />
			) : section === "plans" ? (
				<PlansSection isSuperAdmin={isSuperAdmin} />
			) : (
				<ResourcesSection onOpenAudit={() => setChosen("plans")} />
			)}
		</AdminShell>
	);
}
