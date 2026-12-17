// @vitest-environment node
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { Client as Postgres } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { importCampaign, listImports, undoImport } from "./import";
import {
	CAMPAIGN_ID,
	comparable,
	exportFrom,
	GM,
	GM_EMAIL,
	IMAGES,
	imageStore,
	openPack,
	PLAYER,
	PLAYER_EMAIL,
	type Rows,
	seedRows,
	type TestClient,
	uid,
	WORLD_ID,
} from "./portable.fixtures";

/** Só roda por `scripts/test-portatil-local.sh`, em contêineres descartáveis. */
const { PORTATIL_PG_URL, PORTATIL_REST_URL, PORTATIL_JWT_SECRET } = process.env;

const ORDER = Object.keys(seedRows());
const part = (value: object) =>
	Buffer.from(JSON.stringify(value)).toString("base64url");

function signedIn(userId: string, email: string): TestClient {
	const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({
		sub: userId,
		role: "authenticated",
		exp: Math.floor(Date.now() / 1000) + 3600,
	})}`;
	const token = `${body}.${createHmac("sha256", PORTATIL_JWT_SECRET ?? "")
		.update(body)
		.digest("base64url")}`;
	const client = createClient<Database>("http://portatil.test", "anon", {
		auth: { persistSession: false, autoRefreshToken: false },
		global: {
			headers: { Authorization: `Bearer ${token}` },
			fetch: (input, init) =>
				fetch(
					String(input).replace(
						"http://portatil.test/rest/v1",
						PORTATIL_REST_URL ?? "",
					),
					init,
				),
		},
	});
	Object.assign(client.auth, {
		getUser: async () => ({
			data: { user: { id: userId, email } },
			error: null,
		}),
	});
	return client;
}

describe.skipIf(!PORTATIL_REST_URL)("campanha portátil no PostgreSQL", () => {
	const db = new Postgres({ connectionString: PORTATIL_PG_URL });
	const gm = signedIn(GM, GM_EMAIL);
	const player = signedIn(PLAYER, PLAYER_EMAIL);
	const images = imageStore();
	const deps = {
		client: gm,
		uploadImage: images.upload,
		removeImage: images.remove,
		publicBase: IMAGES,
		uploadInterval: 0,
	};

	async function insert(rows: Rows) {
		for (const name of Object.keys(rows))
			for (let at = 0; at < (rows[name]?.length ?? 0); at += 1000) {
				const block = rows[name]?.slice(at, at + 1000) ?? [];
				const columns = Object.keys(block[0])
					.map((column) => `"${column}"`)
					.join(", ");
				await db.query(
					`insert into public.${name} (${columns})
					 select ${columns} from jsonb_populate_recordset(null::public.${name}, $1)
					 ${name === "faction_reputations" ? "on conflict (faction_id, campaign_id) do update set status = excluded.status" : ""}`,
					[JSON.stringify(block)],
				);
			}
	}
	/** Digital de cada tabela, para provar que desfazer devolve tudo. */
	const snapshot = async () => {
		const parts: [string, string][] = [];
		for (const name of ORDER) {
			const { rows } = await db.query(
				`select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as hash from public.${name} t`,
			);
			parts.push([name, rows[0].hash]);
		}
		return Object.fromEntries(parts);
	};

	beforeAll(async () => {
		await db.connect();
		await db.query("truncate auth.users, public.campaign_imports cascade");
		await db.query(
			"insert into auth.users (id, email) values ($1, $2), ($3, $4)",
			[GM, GM_EMAIL, PLAYER, PLAYER_EMAIL],
		);
		const rows = seedRows();
		expect(Object.keys(rows).slice(0, 2)).toEqual(["worlds", "campaigns"]);
		await insert(rows);
		await db.query(
			"insert into public.memberships (campaign_id, user_id, role) values ($1, $2, 'viewer')",
			[CAMPAIGN_ID, PLAYER],
		);
		await db.query(
			"insert into public.invites (campaign_id, email, invited_by) values ($1, 'convite@example.invalid', $2)",
			[CAMPAIGN_ID, GM],
		);
	});
	afterAll(() => db.end());

	it("vai, volta e desfaz sem tocar no resto do banco", async () => {
		const before = await snapshot();
		const exported = await exportFrom(gm, images);
		const first = await openPack(exported.file);
		expect(first.counts).toMatchObject({
			factions: 1,
			faction_reputations: 1,
			npcs: 1,
			characters: 2,
			vtt_scenes: 2,
			vtt_tokens: 2,
			vtt_token_sheets: 1,
			vtt_scene_discoveries: 2,
			vtt_scene_passages: 1,
			vtt_notes: 1,
		});
		const record = await importCampaign(deps, {
			importId: crypto.randomUUID(),
			pack: first,
			destination: { title: first.content.campaign.name, withImages: true },
		});
		expect(record.status).toBe("done");
		const second = await openPack(
			(await exportFrom(gm, images, record.campaign_id)).file,
		);
		expect(comparable(second.content)).toEqual(comparable(first.content));

		const { rows } = await db.query(
			"select user_id, role from public.memberships where campaign_id = $1",
			[record.campaign_id],
		);
		expect(rows).toEqual([{ user_id: GM, role: "owner" }]);
		const active = await db.query(
			"select 1 from public.vtt_scenes where campaign_id = $1 and is_active",
			[record.campaign_id],
		);
		expect(active.rowCount).toBe(0);

		// O jogador da mesa original não enxerga a cópia nem o controle.
		const hidden = await player
			.from("npcs")
			.select("id")
			.eq("campaign_id", record.campaign_id);
		expect(hidden.data).toEqual([]);
		expect(await listImports(player)).toEqual([]);
		await expect(
			undoImport({ ...deps, client: player }, record.id),
		).rejects.toThrow(/não encontrada/);

		expect(await undoImport(deps, record.id)).toBe(0);
		expect(await snapshot()).toEqual(before);
	});

	it("o jogador não exporta nem importa no mundo do mestre", async () => {
		await expect(exportFrom(player, images)).rejects.toThrow(/Só o mestre/);
		const pack = await openPack((await exportFrom(gm, images)).file);
		await expect(
			importCampaign(
				{ ...deps, client: player },
				{
					importId: crypto.randomUUID(),
					pack,
					destination: { title: "X", withImages: false, worldId: WORLD_ID },
				},
			),
		).rejects.toThrow(/Escolha um mundo seu/);
		expect(await listImports(player)).toEqual([]);
	});

	it("duas importações e uma retomada em duas abas não se misturam", async () => {
		const before = await snapshot();
		const pack = await openPack((await exportFrom(gm, images)).file);
		const importId = crypto.randomUUID();
		const run = (id: string, title: string, worldId?: string) =>
			importCampaign(deps, {
				importId: id,
				pack,
				destination: { title, withImages: true, worldId },
			});
		const [a, twin, b] = await Promise.all([
			run(importId, "A"),
			run(importId, "A"),
			run(crypto.randomUUID(), "B", WORLD_ID),
		]);
		expect(twin.campaign_id).toBe(a.campaign_id);
		expect(b.campaign_id).not.toBe(a.campaign_id);
		for (const { campaign_id } of [a, b]) {
			const copy = await openPack(
				(await exportFrom(gm, images, campaign_id)).file,
			);
			for (const name of ["characters", "vtt_tokens", "vtt_walls", "sessions"])
				expect([name, copy.counts[name]]).toEqual([name, pack.counts[name]]);
		}
		await undoImport(deps, a.id);
		const left = await openPack(
			(await exportFrom(gm, images, b.campaign_id)).file,
		);
		expect(left.counts.vtt_tokens).toBe(2);
		expect(left.images.size).toBe(3);
		await undoImport(deps, b.id);
		expect(await snapshot()).toEqual(before);
	});

	it("interrompe, mostra a pendência e continua", async () => {
		const pack = await openPack((await exportFrom(gm, images)).file);
		const importId = crypto.randomUUID();
		const control = new AbortController();
		const destination = { title: "Pausa", withImages: true };
		await expect(
			importCampaign(deps, {
				importId,
				pack,
				destination,
				signal: control.signal,
				onProgress: ({ stage, done }) => {
					if (stage === "records" && done > 8) control.abort();
				},
			}),
		).rejects.toThrow("Cancelado");
		expect((await listImports(gm))?.map(({ status }) => status)).toEqual([
			"running",
		]);
		const { data } = await gm
			.from("campaigns")
			.select("name")
			.like("name", "Pausa%");
		expect(data).toEqual([{ name: "Pausa (importando)" }]);
		const record = await importCampaign(deps, { importId, pack, destination });
		expect(record.status).toBe("done");
		await undoImport(deps, importId);
	});

	it("campanha grande: 40 cenas, 24 mil paredes, 1.500 registros", async () => {
		const world = uid(0x20000);
		const campaign = uid(0x20001);
		const base = seedRows();
		const make = (
			name: string,
			count: number,
			change: (index: number) => Record<string, unknown>,
		) =>
			Array.from({ length: count }, (_, index) => ({
				...base[name]?.at(-1),
				...change(index),
			}));
		const scoped = {
			world_id: world,
			campaign_id: campaign,
			campaign_ids: [campaign],
		};
		const scene = (index: number) => uid(0x21000 + index);
		const rows: Rows = {
			worlds: [{ id: world, owner_user_id: GM, name: "Grande" }],
			campaigns: [
				{
					id: campaign,
					owner_id: GM,
					world_id: world,
					name: "Grande",
					description: "",
					system: "dnd5e",
				},
			],
			npcs: make("npcs", 600, (index) => ({
				...scoped,
				id: uid(0x22000 + index),
				name: `NPC ${index}`,
				data: {
					id: uid(0x22000 + index),
					name: `NPC ${index}`,
					description: "Texto longo. ".repeat(150),
					entityLinks: [
						{
							id: uid(0x40000 + index),
							entityKind: "npc",
							entityId: uid(0x22000 + ((index + 1) % 600)),
						},
					],
				},
			})),
			items: make("items", 600, (index) => ({
				...scoped,
				id: uid(0x23000 + index),
				name: `Item ${index}`,
				data: { id: uid(0x23000 + index), name: `Item ${index}` },
			})),
			characters: make("characters", 300, (index) => ({
				campaign_id: campaign,
				id: uid(0x24000 + index),
				name: `PJ ${index}`,
				data: {
					id: uid(0x24000 + index),
					characterName: `PJ ${index}`,
					notes: "x".repeat(4000),
				},
			})),
			vtt_scenes: make("vtt_scenes", 40, (index) => ({
				campaign_id: campaign,
				id: scene(index),
				name: `Cena ${index}`,
			})),
			vtt_tokens: make("vtt_tokens", 2000, (index) => ({
				id: uid(0x25000 + index),
				scene_id: scene(index % 40),
				name: `Token ${index}`,
				has_independent_sheet: false,
			})),
			vtt_walls: make("vtt_walls", 24_000, (index) => ({
				id: uid(0x30000 + index),
				scene_id: scene(index % 40),
				x1: index,
				x2: index + 70,
			})),
		};
		await insert(rows);
		const time: Record<string, number> = {};
		const measure = async <T>(name: string, run: () => Promise<T>) => {
			const start = performance.now();
			const result = await run();
			time[name] = Math.round(performance.now() - start);
			return result;
		};
		const exported = await measure("exportar", () =>
			exportFrom(gm, images, campaign),
		);
		const pack = await measure("conferir", () => openPack(exported.file));
		const record = await measure("importar", () =>
			importCampaign(deps, {
				importId: crypto.randomUUID(),
				pack,
				destination: { title: "Grande", withImages: true },
			}),
		);
		const copy = await openPack(
			(await exportFrom(gm, images, record.campaign_id)).file,
		);
		expect(copy.counts).toEqual({
			npcs: 600,
			items: 600,
			characters: 300,
			vtt_scenes: 40,
			vtt_tokens: 2000,
			vtt_walls: 24_000,
		});
		expect(comparable(copy.content)).toEqual(comparable(pack.content));
		await measure("desfazer", () => undoImport(deps, record.id));
		console.info("ms", time, "bytes", exported.file.size);
	});
});
