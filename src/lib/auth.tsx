import type { Session, User } from "@supabase/supabase-js";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { clearSavedOutbox } from "@/lib/vtt/outbox-storage";
import {
	isNativePlatform,
	listenNativeOAuth,
	startNativeOAuth,
} from "./native-oauth";
import { useRPGStore } from "./store";
import { getSupabase, SUPABASE_TABLES } from "./supabase";
import {
	loadCurrentUserPlan,
	planFromRealtimeRow,
	type UserPlan,
	type UserPlanData,
} from "./user-plan";

interface AuthContextValue {
	user: User | null;
	session: Session | null;
	loading: boolean;
	plan: UserPlan;
	storageUsedBytes: number;
	overLimitSince: string | null;
	isPro: boolean;
	planLoading: boolean;
	/** "error": o plano real não chegou; a UI mostra "—", nunca "Free". */
	planStatus: PlanStatus;
	/** Refaz a leitura de user_plans. Chamado no clique, sem useEffect. */
	reloadPlan: () => void;
	signIn: (email: string, password: string) => Promise<string | null>;
	/** `signedIn` é falso quando ainda falta confirmar o e-mail. */
	signUp: (
		name: string,
		email: string,
		password: string,
	) => Promise<{ error: string | null; signedIn: boolean }>;
	signOut: () => Promise<string | null>;
	resetPassword: (email: string) => Promise<string | null>;
	updatePassword: (password: string) => Promise<string | null>;
	signInWithOAuth: (
		provider: "google" | "discord" | "github",
	) => Promise<string | null>;
}

export type PlanStatus = "loading" | "ready" | "error";

interface PlanState extends UserPlanData {
	/** Usuário a quem o plano pertence (null = nenhum carregado). */
	userId: string | null;
	status: PlanStatus;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const FALLBACK_AUTH_VALUE: AuthContextValue = {
	user: null,
	session: null,
	loading: true,
	plan: "free",
	storageUsedBytes: 0,
	overLimitSince: null,
	isPro: false,
	planLoading: false,
	planStatus: "ready",
	reloadPlan: () => {},
	signIn: async () => "Supabase não está configurado.",
	signUp: async () => ({
		error: "Supabase não está configurado.",
		signedIn: false,
	}),
	signOut: async () => null,
	resetPassword: async () => null,
	updatePassword: async () => null,
	signInWithOAuth: async () => null,
};

type PlanStateSetter = (next: PlanState) => void;

/** Só no preview local: injeta o plano do card (Supabase falso). */
function applyPreviewPlan(userId: string, setPlanState: PlanStateSetter) {
	if (typeof window === "undefined") return;
	const raw = window.localStorage.getItem("arkhiveon_preview_storage");
	if (!raw) {
		setPlanState({
			userId,
			status: "ready",
			plan: "free",
			storageUsedBytes: 0,
			overLimitSince: null,
		});
		return;
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return;
		const row = parsed as Record<string, unknown>;
		const status =
			row.status === "error" ||
			row.status === "loading" ||
			row.status === "ready"
				? row.status
				: "ready";
		const label = row.label;
		const plan = label === "pro" || label === "guest_pro" ? "pro" : "free";
		const usedBytes = Number(row.usedBytes);
		setPlanState({
			userId,
			status,
			plan,
			storageUsedBytes: Number.isFinite(usedBytes) ? usedBytes : 0,
			overLimitSince:
				typeof row.overLimitSince === "string" ? row.overLimitSince : null,
		});
	} catch {
		setPlanState({
			userId,
			status: "ready",
			plan: "free",
			storageUsedBytes: 0,
			overLimitSince: null,
		});
	}
}

export function AuthProvider({ children }: { children: ReactNode }) {
	const existingContext = useContext(AuthContext);
	if (existingContext) {
		return <>{children}</>;
	}

	return <AuthContextProvider>{children}</AuthContextProvider>;
}

function AuthContextProvider({ children }: { children: ReactNode }) {
	const supabase = getSupabase();
	const [session, setSession] = useState<Session | null>(null);
	const [loading, setLoading] = useState(true);
	const suppressAutoSignInRef = useRef(false);
	const [planState, setPlanState] = useState<PlanState>({
		userId: null,
		status: "ready",
		plan: "free",
		storageUsedBytes: 0,
		overLimitSince: null,
	});
	const baseRetryNonce = useRPGStore((s) => s.baseRetryNonce);

	useEffect(() => {
		// Support automated preview recording & test tooling on localhost only (blocked on production domains)
		const isLocalhost =
			typeof window !== "undefined" &&
			(window.location.hostname === "localhost" ||
				window.location.hostname === "127.0.0.1");

		if (
			(import.meta.env.DEV || isLocalhost) &&
			typeof window !== "undefined" &&
			localStorage.getItem("arkhiveon_preview_auth") === "true"
		) {
			const mockUser = {
				id: "preview-gm-user",
				email: "gm@arkhiveon.app",
				user_metadata: { full_name: "Mestre (Você)" },
				app_metadata: {},
				aud: "authenticated",
				created_at: new Date().toISOString(),
			} as unknown as User;
			setSession({
				access_token: "preview-token",
				token_type: "bearer",
				expires_in: 3600,
				refresh_token: "preview-refresh",
				user: mockUser,
			} as unknown as Session);
			applyPreviewPlan(mockUser.id, setPlanState);
			setLoading(false);
			return;
		}

		if (!supabase) {
			setLoading(false);
			return;
		}

		let mounted = true;

		supabase.auth.getSession().then(({ data }) => {
			if (!mounted) return;
			setSession(data.session);
			setLoading(false);
		});

		const {
			data: { subscription },
		} = supabase.auth.onAuthStateChange((event, nextSession) => {
			if (suppressAutoSignInRef.current && event === "SIGNED_IN") {
				setSession(null);
				setLoading(false);
				return;
			}

			setSession(nextSession);
			setLoading(false);
		});

		return () => {
			mounted = false;
			subscription.unsubscribe();
		};
	}, [supabase]);

	useEffect(() => {
		const isLocalPreview =
			typeof window !== "undefined" &&
			(window.location.hostname === "localhost" ||
				window.location.hostname === "127.0.0.1") &&
			window.localStorage.getItem("arkhiveon_preview_auth") === "true";
		if (isLocalPreview) return;

		const userId = session?.user.id;
		if (!supabase || !userId) {
			setPlanState({
				userId: null,
				status: "ready",
				plan: "free",
				storageUsedBytes: 0,
				overLimitSince: null,
			});
			return;
		}

		let mounted = true;
		// Nova tentativa do painel (baseRetryNonce) também recarrega o plano.
		void baseRetryNonce;
		setPlanState((prev) => ({ ...prev, userId, status: "loading" }));

		loadCurrentUserPlan(userId)
			.then((nextPlanData) => {
				if (!mounted) return;
				setPlanState({ userId, status: "ready", ...nextPlanData });
				useRPGStore.getState().setUserPlan(nextPlanData.plan);
			})
			.catch(() => {
				if (!mounted) return;
				// Sem plano real: nada de cair em "free"; o painel mostra o aviso único.
				setPlanState((prev) => ({ ...prev, userId, status: "error" }));
				useRPGStore.getState().reportBaseLoadError();
			});

		const applyRow = (next: UserPlanData) => {
			setPlanState({ userId, status: "ready", ...next });
			useRPGStore.getState().setUserPlan(next.plan);
		};

		const channel = supabase
			.channel(`user-plan-${userId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: SUPABASE_TABLES.userPlans,
					filter: `user_id=eq.${userId}`,
				},
				(payload) => {
					if (payload.eventType === "DELETE") {
						applyRow({
							plan: "free",
							storageUsedBytes: 0,
							overLimitSince: null,
						});
						return;
					}
					applyRow(planFromRealtimeRow(payload.new));
				},
			)
			.subscribe();

		return () => {
			mounted = false;
			void supabase.removeChannel(channel);
		};
	}, [session?.user.id, supabase, baseRetryNonce]);

	useEffect(() => {
		if (!supabase) return;
		return listenNativeOAuth(supabase);
	}, [supabase]);

	// Derivado no render: plano de outro usuário (ou ainda não pedido) = carregando.
	const currentUserId = session?.user.id ?? null;
	const planStatus: PlanStatus =
		currentUserId !== null && planState.userId !== currentUserId
			? "loading"
			: planState.status;

	const reloadPlan = useCallback(() => {
		const userId = session?.user.id;
		if (!supabase || !userId) return;
		setPlanState((prev) => ({ ...prev, userId, status: "loading" }));
		void loadCurrentUserPlan(userId)
			.then((nextPlanData) => {
				setPlanState({ userId, status: "ready", ...nextPlanData });
				useRPGStore.getState().setUserPlan(nextPlanData.plan);
			})
			.catch(() => {
				setPlanState((prev) => ({ ...prev, userId, status: "error" }));
			});
	}, [session?.user.id, supabase]);

	const value = useMemo<AuthContextValue>(
		() => ({
			user: session?.user ?? null,
			session,
			loading,
			plan: planState.plan,
			storageUsedBytes: planState.storageUsedBytes,
			overLimitSince: planState.overLimitSince,
			isPro: planState.plan === "pro",
			planLoading: planStatus === "loading",
			planStatus,
			reloadPlan,
			signIn: async (email, password) => {
				if (!supabase) return "Supabase não está configurado.";
				suppressAutoSignInRef.current = false;
				const { error } = await supabase.auth.signInWithPassword({
					email,
					password,
				});
				return error?.message ?? null;
			},
			signUp: async (name, email, password) => {
				if (!supabase)
					return { error: "Supabase não está configurado.", signedIn: false };
				suppressAutoSignInRef.current = false;
				const { data, error } = await supabase.auth.signUp({
					email,
					password,
					options: {
						data: { name, full_name: name },
					},
				});
				return {
					error: error?.message ?? null,
					signedIn: Boolean(data.session),
				};
			},
			signOut: async () => {
				if (!supabase) return "Supabase não está configurado.";
				suppressAutoSignInRef.current = true;
				const { error } = await supabase.auth.signOut();
				if (!error) clearSavedOutbox();
				return error?.message ?? null;
			},
			resetPassword: async (email) => {
				if (!supabase) return "Supabase não está configurado.";
				const { error } = await supabase.auth.resetPasswordForEmail(email, {
					redirectTo: `${window.location.origin}/auth?mode=update-password`,
				});
				return error?.message ?? null;
			},
			updatePassword: async (password) => {
				if (!supabase) return "Supabase não está configurado.";
				const { error } = await supabase.auth.updateUser({ password });
				return error?.message ?? null;
			},
			signInWithOAuth: async (provider) => {
				if (!supabase) return "Supabase não está configurado.";
				if (isNativePlatform()) return startNativeOAuth(supabase, provider);
				const { error } = await supabase.auth.signInWithOAuth({
					provider,
					options: {
						redirectTo: `${window.location.origin}/dashboard`,
					},
				});
				return error?.message ?? null;
			},
		}),
		[loading, planState, planStatus, reloadPlan, session, supabase],
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
	const value = useContext(AuthContext);
	return value ?? FALLBACK_AUTH_VALUE;
}
