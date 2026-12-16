import { PORTABLE_TABLES, type PortableRow } from "./format";
import {
	GM,
	GM_EMAIL,
	PLAYER,
	PLAYER_EMAIL,
	type Rows,
	type TestClient,
} from "./portable.fixtures";

type Failure = { message: string; code?: string };
type Filter = (row: PortableRow) => boolean;

/**
 * Banco em memória com o contrato da migração 20261216030000. A migração de
 * verdade é exercitada pelo teste com PostgreSQL; este cobre o cliente na CI.
 */
export function fakeBackend(
	rows: Rows,
	options: { migrated?: boolean; userId?: string; pageLimit?: number } = {},
) {
	const { migrated = true, userId = GM, pageLimit = 1000 } = options;
	const tables = new Map(
		Object.entries(rows).map(([name, list]) => [
			name,
			structuredClone(list ?? []),
		]),
	);
	const table = (name: string) => {
		const list = tables.get(name) ?? [];
		tables.set(name, list);
		return list;
	};
	const hooks: { beforeRpc?: (name: string) => Failure | undefined } = {};
	const missing = { message: "não existe", code: "PGRST205" };

	function query(name: string) {
		const filters: Filter[] = [];
		let range: [number, number] | null = null;
		let single = false;
		let order: string | null = null;
		let descending = false;
		let remove = false;
		const run = () => {
			// Sem linhas nos dados do teste, o servidor é anterior a estas tabelas.
			if (
				(name === "campaign_quests" || name === "campaign_loot") &&
				!tables.has(name)
			)
				return { data: null, error: missing, count: null };
			if (name === "campaign_imports" && !migrated)
				return { data: null, error: missing, count: null };
			const found = table(name).filter((row) => filters.every((f) => f(row)));
			if (remove) {
				tables.set(
					name,
					table(name).filter((row) => !found.includes(row)),
				);
				return { data: null, error: null, count: null };
			}
			if (order) {
				const key = order;
				found.sort(
					(a, b) =>
						(String(a[key]) < String(b[key]) ? -1 : 1) * (descending ? -1 : 1),
				);
			}
			const page = range ? found.slice(range[0], range[1] + 1) : found;
			const data = structuredClone(page.slice(0, pageLimit));
			return {
				data: single ? (data[0] ?? null) : data,
				error: null,
				count: found.length,
			};
		};
		const builder = {
			select: () => builder,
			eq: (column: string, value: unknown) => {
				filters.push((row) => row[column] === value);
				return builder;
			},
			in: (column: string, values: unknown[]) => {
				filters.push((row) => values.includes(row[column]));
				return builder;
			},
			order: (column: string, how?: { ascending?: boolean }) => {
				order = column;
				descending = how?.ascending === false;
				return builder;
			},
			range: (from: number, to: number) => {
				range = [from, to];
				return builder;
			},
			limit: () => builder,
			maybeSingle: () => {
				single = true;
				return builder;
			},
			delete: () => {
				remove = true;
				return builder;
			},
			// biome-ignore lint/suspicious/noThenProperty: imita o construtor do supabase-js
			then: (resolve: (value: ReturnType<typeof run>) => unknown) =>
				Promise.resolve(run()).then(resolve),
		};
		return builder;
	}

	const importOf = (id: unknown) =>
		table("campaign_imports").find((row) => row.id === id);
	const fail = (message: string, code: string) => ({
		data: null,
		error: { message, code },
	});
	const ok = (data: unknown) => ({ data: structuredClone(data), error: null });
	const running = {
		message: "Esta importação já terminou ou foi desfeita.",
		code: "PT409",
	};

	const rpcs: Record<
		string,
		(args: Record<string, unknown>) => { data: unknown; error: Failure | null }
	> = {
		get_campaign_members: () =>
			ok([
				{ user_id: GM, email: GM_EMAIL },
				{ user_id: PLAYER, email: PLAYER_EMAIL },
			]),
		campaign_import_start: (args) => {
			const known = importOf(args.p_id);
			if (known) return ok(known);
			if (args.p_new_world_name)
				table("worlds").push({
					id: args.p_world_id,
					owner_user_id: userId,
					name: args.p_new_world_name,
				});
			table("campaigns").push({
				id: args.p_campaign_id,
				owner_id: userId,
				world_id: args.p_world_id,
				name: `${args.p_title} (importando)`,
				description: args.p_description,
				system: args.p_system,
			});
			const record = {
				id: args.p_id,
				owner_id: userId,
				pack_sha256: args.p_pack_sha256,
				title: args.p_title,
				campaign_id: args.p_campaign_id,
				world_id: args.p_world_id,
				world_created: args.p_new_world_name !== null,
				status: "running",
				world_rows: args.p_world_rows,
				expected: args.p_expected,
				assets: {},
				extras: args.p_extras,
				created_at: new Date().toISOString(),
			};
			table("campaign_imports").push(record);
			return ok(record);
		},
		campaign_import_write: (args) => {
			const record = importOf(args.p_id);
			if (record?.status !== "running") return { data: null, error: running };
			const name = String(args.p_table);
			const list = table(name);
			const key = { vtt_fog_states: "scene_id", vtt_token_sheets: "token_id" }[
				name
			];
			let added = 0;
			for (const row of args.p_rows as PortableRow[]) {
				const column = key ?? "id";
				const same = (other: PortableRow) =>
					name === "faction_reputations"
						? other.faction_id === row.faction_id &&
							other.campaign_id === row.campaign_id
						: name === "vtt_token_size_presets"
							? other.campaign_id === row.campaign_id
							: other[column] === row[column];
				if (list.some(same)) continue;
				list.push(row);
				added++;
			}
			return ok(added);
		},
		campaign_import_asset: (args) => {
			const record = importOf(args.p_id);
			if (record?.status !== "running") return { data: null, error: running };
			const assets = record.assets as Record<string, unknown>;
			assets[String(args.p_sha256)] ??= args.p_url;
			return ok(assets[String(args.p_sha256)]);
		},
		campaign_import_finish: (args) => {
			const record = importOf(args.p_id);
			if (!record) return fail("Importação não encontrada.", "PT404");
			record.status = "done";
			const campaign = table("campaigns").find(
				({ id }) => id === record.campaign_id,
			);
			if (campaign) campaign.name = record.title;
			return ok(record);
		},
		campaign_import_undo: (args) => {
			const record = importOf(args.p_id);
			if (!record) return fail("Importação não encontrada.", "PT404");
			record.status = "undone";
			const scenes = table("vtt_scenes")
				.filter((row) => row.campaign_id === record.campaign_id)
				.map(({ id }) => id);
			for (const { name } of PORTABLE_TABLES)
				tables.set(
					name,
					table(name).filter(
						(row) =>
							row.campaign_id !== record.campaign_id &&
							!scenes.includes(row.scene_id) &&
							!(record.world_rows as unknown[]).includes(row.id),
					),
				);
			tables.set(
				"campaigns",
				table("campaigns").filter(({ id }) => id !== record.campaign_id),
			);
			if (record.world_created)
				tables.set(
					"worlds",
					table("worlds").filter(({ id }) => id !== record.world_id),
				);
			return ok(record);
		},
	};

	const client = {
		auth: {
			getUser: async () => ({
				data: { user: { id: userId, email: GM_EMAIL } },
				error: null,
			}),
		},
		from: query,
		rpc: async (name: string, args: Record<string, unknown>) => {
			const error = hooks.beforeRpc?.(name);
			if (error) return { data: null, error };
			if (!migrated && name.startsWith("campaign_import_"))
				return { data: null, error: { message: name, code: "PGRST202" } };
			return rpcs[name](args);
		},
	} as unknown as TestClient;
	return { client, table, hooks };
}
