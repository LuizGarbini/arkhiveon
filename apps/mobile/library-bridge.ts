export const libraryMessageType = "arkhiveon:library";
export const nativeLibraryRetry = "arkhiveon:library-retry";
export const libraryReaderMessageType = "arkhiveon:library-reader";
export const libraryReaderReadyEvent = "arkhiveon:library-reader-ready";

export interface LibraryReaderRequest {
	type: typeof libraryReaderMessageType;
	fileId: string;
	title: string;
	url: string;
}

interface LibraryEntry {
	id: string;
	title: string;
	size: string;
	date: string;
}

export interface LibrarySnapshot {
	type: typeof libraryMessageType;
	campaignId: string;
	status: "loading" | "ready" | "error";
	canManage: boolean;
	files: LibraryEntry[];
}

function isLibraryEntry(value: unknown): value is LibraryEntry {
	return (
		typeof value === "object" &&
		value !== null &&
		"id" in value &&
		typeof value.id === "string" &&
		value.id.length > 0 &&
		"title" in value &&
		typeof value.title === "string" &&
		"size" in value &&
		typeof value.size === "string" &&
		"date" in value &&
		typeof value.date === "string"
	);
}

export function readLibrarySnapshot(data: string): LibrarySnapshot | null {
	try {
		const value: unknown = JSON.parse(data);
		if (typeof value !== "object" || value === null) return null;
		if (!("type" in value) || value.type !== libraryMessageType) return null;
		if (!("campaignId" in value) || typeof value.campaignId !== "string")
			return null;
		if (
			!("status" in value) ||
			(value.status !== "loading" &&
				value.status !== "ready" &&
				value.status !== "error")
		)
			return null;
		if (!("canManage" in value) || typeof value.canManage !== "boolean")
			return null;
		if (
			!("files" in value) ||
			!Array.isArray(value.files) ||
			!value.files.every(isLibraryEntry)
		)
			return null;
		return {
			type: libraryMessageType,
			campaignId: value.campaignId,
			status: value.status,
			canManage: value.canManage,
			files:
				value.status === "ready"
					? value.files.map(({ id, title, size, date }) => ({
							id,
							title,
							size,
							date,
						}))
					: [],
		};
	} catch {
		return null;
	}
}

export function isLibraryIndex(path: string) {
	return path === "/library" || path === "/library/";
}

export function libraryFileIdFromPath(path: string) {
	const match =
		/^\/library\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(
			path,
		);
	return match?.[1] ?? null;
}

export function readLibraryReaderRequest(
	data: string,
	appOrigin: string,
	development: boolean,
): LibraryReaderRequest | null {
	try {
		const request: unknown = JSON.parse(data);
		if (
			!request ||
			typeof request !== "object" ||
			!("type" in request) ||
			request.type !== libraryReaderMessageType ||
			!("fileId" in request) ||
			typeof request.fileId !== "string" ||
			libraryFileIdFromPath(`/library/${request.fileId}`) !== request.fileId ||
			!("title" in request) ||
			typeof request.title !== "string" ||
			!("url" in request) ||
			typeof request.url !== "string"
		)
			return null;

		const url = new URL(request.url);
		if (url.username || url.password) return null;
		if (url.protocol !== "https:" && !(development && url.origin === appOrigin))
			return null;
		return {
			type: libraryReaderMessageType,
			fileId: request.fileId,
			title: request.title,
			url: url.href,
		};
	} catch {
		return null;
	}
}
