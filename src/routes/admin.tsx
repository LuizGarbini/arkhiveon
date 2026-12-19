import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminsSection } from "@/components/admin/admins-section";
import { useAdminCapabilities } from "@/lib/admin/use-admin-capabilities";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
	component: AdminPage,
});

function AdminPage() {
	const { session } = useAuth();
	const { isSuperAdmin, isPlatformAdmin, isLoading, error, refresh } =
		useAdminCapabilities();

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

	return (
		<AdminShell isSuperAdmin={isSuperAdmin} email={session?.user.email ?? null}>
			{isSuperAdmin ? <AdminsSection /> : <DelegatedAdminOverview />}
		</AdminShell>
	);
}

/** Admin delegado: Pilotos e Planos ficam ocultos até SA-5/SA-6. */
function DelegatedAdminOverview() {
	return (
		<div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
			<p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
				Admin da plataforma
			</p>
			<h1 className="font-display mt-2 text-2xl leading-tight font-bold tracking-[0.02em] text-foreground uppercase md:text-[28px]">
				Console Admin
			</h1>
			<section
				data-admin-section="overview"
				className="mt-6 rounded-2xl border border-border bg-card p-5 md:p-6"
			>
				<div className="flex items-start gap-3">
					<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted">
						<ShieldCheck className="size-5 text-primary" strokeWidth={1.5} />
					</div>
					<div className="min-w-0">
						<h2 className="text-base font-semibold text-foreground">
							Pilotos e Planos chegam nas próximas etapas
						</h2>
						<p className="mt-1 text-sm leading-relaxed text-muted-foreground">
							Seu acesso de admin está ativo. Os módulos de Pilotos de IA e
							Biblioteca e de Planos de usuários serão liberados aqui em breve.
						</p>
					</div>
				</div>
			</section>
		</div>
	);
}
