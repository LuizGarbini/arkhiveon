export const vttToolsMessage = "arkhiveon:vtt-tools";
export const vttToolsReady = "arkhiveon:vtt-tools-ready";
export const vttToolSelected = "arkhiveon:vtt-tool-selected";

export const mapTools = [
	"select",
	"pan",
	"ruler",
	"template",
	"ping",
	"fog",
] as const;
export type MapTool = (typeof mapTools)[number];

export interface VttToolsSnapshot {
	type: typeof vttToolsMessage;
	campaignId: string;
	visible: boolean;
	isGM: boolean;
	active: MapTool | null;
}

export function isMapTool(value: unknown): value is MapTool {
	return mapTools.some((tool) => tool === value);
}

export function readVttToolsSnapshot(raw: string): VttToolsSnapshot | null {
	try {
		const value: unknown = JSON.parse(raw);
		if (
			!value ||
			typeof value !== "object" ||
			!("type" in value) ||
			value.type !== vttToolsMessage
		)
			return null;
		if (
			!("campaignId" in value) ||
			typeof value.campaignId !== "string" ||
			!value.campaignId
		)
			return null;
		if (
			!("visible" in value) ||
			typeof value.visible !== "boolean" ||
			!("isGM" in value) ||
			typeof value.isGM !== "boolean"
		)
			return null;
		if (
			!("active" in value) ||
			(value.active !== null && !isMapTool(value.active))
		)
			return null;
		return {
			type: vttToolsMessage,
			campaignId: value.campaignId,
			visible: value.visible,
			isGM: value.isGM,
			active: value.active,
		};
	} catch {
		return null;
	}
}

export function dispatchVttToolEvent(
	type: typeof vttToolsReady | typeof vttToolSelected,
	campaignId: string,
	tool?: MapTool,
): string {
	return `window.dispatchEvent(new CustomEvent(${JSON.stringify(type)}, {
		detail: ${JSON.stringify({ campaignId, tool })},
	})); true;`;
}
