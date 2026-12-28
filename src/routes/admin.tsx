import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { type AdminSection, AdminShell } from "@/components/admin/admin-shell";
import { AdminsSection } from "@/components/admin/admins-section";
import { PilotsSection } from "@/components/admin/pilots-section";
import { PlansSection } from "@/components/admin/plans-section";
import { useAdminCapabilities } from "@/lib/admin/use-admin-capabilities";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
	component: AdminPage,
});

function AdminPage() {
	const { session } = useAuth();
	const { isSuperAdmin, isPlatformAdmin, isLoading, error, refresh } =
		useAdminCapabilities();
	// null = ainda não escolheu; a seção inicial depende do papel.
	const [chosen, setChosen] = useState<AdminSection | null>(null);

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

	// Super-Admin começa em Administradores; admin delegado começa em Pilotos.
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
				<PilotsSection />
			)}
		</AdminShell>
	);
}
