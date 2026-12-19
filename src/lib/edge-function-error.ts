/** A função responde com `{ error }` em português; o supabase-js só dá a mensagem genérica. */
export async function edgeFunctionErrorMessage(
	error: { context?: unknown },
	fallback: string,
): Promise<string> {
	if (!(error.context instanceof Response)) return fallback;
	try {
		const body: unknown = await error.context.clone().json();
		const message =
			body && typeof body === "object"
				? (body as { error?: unknown }).error
				: null;
		return typeof message === "string" && message ? message : fallback;
	} catch {
		return fallback;
	}
}
