export const sessionsMessageType = "arkhiveon:sessions";
export const nativeSessionFormClosed = "arkhiveon:new-session-closed";

export interface SessionPreview {
	id: string;
	title: string;
	number: number;
	date: string;
	duration: string;
	summary: string;
}

export interface SessionsSnapshot {
	type: typeof sessionsMessageType;
	campaignId: string | null;
	status: "loading" | "ready" | "error";
	sessions: SessionPreview[];
}

function isSessionPreview(value: unknown): value is SessionPreview {
	if (typeof value !== "object" || value === null) return false;
	return (
		"id" in value &&
		typeof value.id === "string" &&
		value.id.length > 0 &&
		"title" in value &&
		typeof value.title === "string" &&
		"number" in value &&
		typeof value.number === "number" &&
		Number.isFinite(value.number) &&
		"date" in value &&
		typeof value.date === "string" &&
		"duration" in value &&
		typeof value.duration === "string" &&
		"summary" in value &&
		typeof value.summary === "string"
	);
}

export function readSessionsSnapshot(data: string): SessionsSnapshot | null {
	try {
		const value: unknown = JSON.parse(data);
		if (typeof value !== "object" || value === null) return null;
		if (!("type" in value) || value.type !== sessionsMessageType) return null;
		if (
			!("campaignId" in value) ||
			(value.campaignId !== null && typeof value.campaignId !== "string")
		)
			return null;
		if (
			!("status" in value) ||
			(value.status !== "loading" &&
				value.status !== "error" &&
				value.status !== "ready")
		)
			return null;
		if (
			!("sessions" in value) ||
			!Array.isArray(value.sessions) ||
			!value.sessions.every(isSessionPreview)
		)
			return null;
		return {
			type: sessionsMessageType,
			campaignId: value.campaignId,
			status: value.status,
			sessions: value.status === "ready" ? value.sessions : [],
		};
	} catch {
		return null;
	}
}

export function isSessionsIndex(path: string) {
	return path === "/sessions" || path === "/sessions/";
}

export function sessionIdFromPath(path: string) {
	const match = /^\/sessions\/([^/?#]+)$/.exec(path);
	if (!match) return null;
	try {
		const id = decodeURIComponent(match[1]);
		return id === "." || id === ".." || id.includes("/") ? null : id;
	} catch {
		return null;
	}
}

export function filterSessionPreviews(
	sessions: SessionPreview[],
	search: string,
) {
	const query = search.trim().toLocaleLowerCase("pt-BR");
	return query
		? sessions.filter(
				({ title, summary }) =>
					title.toLocaleLowerCase("pt-BR").includes(query) ||
					summary.toLocaleLowerCase("pt-BR").includes(query),
			)
		: sessions;
}
