import type { Session } from "@/lib/store/types";

/** A crônica mais recente: maior número e, no empate, a criada por último. */
export function latestSession(sessions: readonly Session[]) {
	return sessions.reduce<Session | undefined>((latest, session) => {
		if (!latest) return session;
		const order =
			(session.number || 0) - (latest.number || 0) ||
			session.createdAt - latest.createdAt;
		return order > 0 ? session : latest;
	}, undefined);
}

export function nextSessionNumber(sessions: readonly Session[]) {
	return 1 + Math.max(0, ...sessions.map(({ number }) => number || 0));
}
