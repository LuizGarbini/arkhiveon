import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { type AdminCapabilities, getMyAdminCapabilities } from "./admin-api";
import { adminErrorMessage } from "./admin-errors";

export interface AdminCapabilitiesState extends AdminCapabilities {
	isLoading: boolean;
	error: string | null;
	refresh: () => void;
}

interface LoadedState {
	userId: string;
	nonce: number;
	capabilities: AdminCapabilities;
	error: string | null;
}

const NO_CAPABILITIES: AdminCapabilities = {
	isSuperAdmin: false,
	isPlatformAdmin: false,
};

/**
 * Lê get_my_admin_capabilities() para o usuário autenticado.
 *
 * useEffect justificado: é a chamada assíncrona a um sistema externo (RPC no
 * banco) disparada pela sessão, não estado derivado nem sincronização local.
 * O resultado guarda o usuário e o nonce a que pertence, então resposta antiga
 * (troca de conta, refresh, desmontagem) nunca aparece para outro usuário, e
 * deslogado não chama a RPC.
 */
export function useAdminCapabilities(): AdminCapabilitiesState {
	const { session, loading: authLoading } = useAuth();
	const userId = session?.user.id ?? null;
	const [nonce, setNonce] = useState(0);
	const [loaded, setLoaded] = useState<LoadedState | null>(null);

	useEffect(() => {
		if (!userId) return;
		let active = true;
		getMyAdminCapabilities()
			.then((capabilities) => {
				if (active) setLoaded({ userId, nonce, capabilities, error: null });
			})
			.catch((cause: unknown) => {
				if (active) {
					setLoaded({
						userId,
						nonce,
						capabilities: NO_CAPABILITIES,
						error: adminErrorMessage(cause),
					});
				}
			});
		return () => {
			active = false;
		};
	}, [userId, nonce]);

	const refresh = useCallback(() => setNonce((n) => n + 1), []);

	if (!userId) {
		return {
			...NO_CAPABILITIES,
			isLoading: authLoading,
			error: null,
			refresh,
		};
	}

	const current =
		loaded && loaded.userId === userId && loaded.nonce === nonce
			? loaded
			: null;

	return {
		...(current?.capabilities ?? NO_CAPABILITIES),
		isLoading: current === null,
		error: current?.error ?? null,
		refresh,
	};
}
