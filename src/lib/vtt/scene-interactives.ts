import { getSupabase } from "@/lib/supabase";

export const interactiveLabels = {
	clue: "Carta secreta",
	chest: "Baú",
	drop: "Saque no chão",
	trap: "Armadilha",
} as const;
export const interactiveSkills = {
	perception: "Percepção",
	investigation: "Investigação",
} as const;

export type InteractiveType = keyof typeof interactiveLabels;
export type InteractiveSkill = keyof typeof interactiveSkills;
export type Loot = {
	name: string;
	quantity: number;
	description?: string;
	weightLbs?: number;
	campaignItemId?: string;
};

export type SceneInteractive = {
	id: string;
	type: InteractiveType;
	x: number;
	y: number;
	radius: number;
	skill?: InteractiveSkill;
	dc?: number;
	reveal?: string;
	revealUrl?: string;
	loot?: Loot[];
	damage?: number;
	failureScope?: "character" | "party";
	allowRetry?: boolean;
};

export type InteractivePrompt = Pick<
	SceneInteractive,
	"id" | "type" | "x" | "y" | "skill"
> & {
	action: "check" | "open" | "claim" | "trigger" | "read";
};

export type InteractiveAction =
	| "digital"
	| "manual"
	| "open"
	| "claim"
	| "trigger"
	| "read";
export type InteractiveResult = {
	status: "success" | "failure" | "opened" | "claimed" | "triggered";
	roll?: number;
	total?: number;
	reveal?: string;
	revealUrl?: string;
	loot?: Loot[];
	damage?: number;
};

type Calls = {
	get_vtt_scene_interactives: { p_scene_id: string };
	save_vtt_scene_interactives: {
		p_scene_id: string;
		p_interactives: SceneInteractive[];
	};
	discover_vtt_scene_interactives: { p_scene_id: string; p_token_id: string };
	resolve_vtt_scene_interactive: {
		p_scene_id: string;
		p_token_id: string;
		p_interactive_id: string;
		p_action: InteractiveAction;
		p_manual_total?: number;
		p_request_id: string;
	};
};
type Results = {
	get_vtt_scene_interactives: SceneInteractive[];
	save_vtt_scene_interactives: SceneInteractive[];
	discover_vtt_scene_interactives: InteractivePrompt[];
	resolve_vtt_scene_interactive: InteractiveResult;
};
type RPCResult = {
	data: unknown;
	error: { code?: string; message: string } | null;
};

export async function interactionRPC<K extends keyof Calls>(
	name: K,
	args: Calls[K],
): Promise<Results[K]> {
	const client = getSupabase();
	if (!client) throw new Error("A conexão com a mesa está indisponível.");
	// These functions are introduced by the migration shipped with this feature.
	const rpc = client.rpc.bind(client) as unknown as (
		method: K,
		data: Calls[K],
	) => PromiseLike<RPCResult>;
	const result = await rpc(name, args);
	if (result.error) {
		if (result.error.code === "PGRST202")
			throw new Error("As interações ainda não estão habilitadas nesta mesa.");
		throw new Error(result.error.message);
	}
	return result.data as Results[K];
}
