export const vttZoomMessage = "arkhiveon:vtt-zoom";
export const vttZoomCommandEvent = "arkhiveon:vtt-zoom-command";
export const vttZoomReadyEvent = "arkhiveon:vtt-zoom-ready";
export type ZoomCommand = "fit" | "out" | "reset" | "in";

export interface VttZoomSnapshot {
	type: typeof vttZoomMessage;
	campaignId: string;
	percent: number | null;
}

export function vttCampaignFromPath(path: string): string | null {
	const encoded = /^\/campaigns\/([^/]+)\/vtt\/?$/.exec(path)?.[1];
	if (!encoded) return null;
	try {
		return decodeURIComponent(encoded);
	} catch {
		return null;
	}
}

export function readVttZoomSnapshot(data: string): VttZoomSnapshot | null {
	try {
		const value: unknown = JSON.parse(data);
		if (!value || typeof value !== "object") return null;
		if (!("type" in value) || value.type !== vttZoomMessage) return null;
		if (
			!("campaignId" in value) ||
			typeof value.campaignId !== "string" ||
			!value.campaignId
		)
			return null;
		if (!("percent" in value)) return null;
		const { percent } = value;
		if (
			percent !== null &&
			(typeof percent !== "number" ||
				!Number.isInteger(percent) ||
				percent < 10 ||
				percent > 500)
		)
			return null;
		return { type: vttZoomMessage, campaignId: value.campaignId, percent };
	} catch {
		return null;
	}
}

export function isZoomCommand(value: unknown): value is ZoomCommand {
	return (
		value === "fit" || value === "out" || value === "reset" || value === "in"
	);
}

export function dispatchVttZoomEvent(
	type: typeof vttZoomReadyEvent | typeof vttZoomCommandEvent,
	campaignId: string,
	command?: ZoomCommand,
) {
	return `window.dispatchEvent(new CustomEvent(${JSON.stringify(type)}, {
		detail: ${JSON.stringify({ campaignId, command })},
	})); true;`;
}
