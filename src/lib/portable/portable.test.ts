import { describe, expect, it } from "vitest";
import {
	type CampaignContent,
	type CampaignManifest,
	CONTENT_PATH,
	MANIFEST_PATH,
	type PortableRow,
	sha256Hex,
} from "./format";
import { importCampaign, listImports, undoImport } from "./import";
import {
	CAMPAIGN_ID,
	comparable,
	exportFrom,
	GM,
	GM_EMAIL,
	IMAGES,
	imageStore,
	imageUrl,
	openPack,
	PLAYER,
	PLAYER_EMAIL,
	QUEST,
	seedRows,
	uid,
	webp,
} from "./portable.fixtures";
import { fakeBackend } from "./portable-fake-client";
import { cleanText, readCampaignFile } from "./read";
import { readZipDirectory, readZipEntry, writeZip } from "./zip";

type Json = Record<string, unknown>;

async function unpack(file: Blob) {
	const entries = await readZipDirectory(file, 100);
	const read = async (name: string) => {
		const entry = entries.get(name);
		if (!entry) throw new Error(name);
		return readZipEntry(file, entry, 1e8);
	};
	const json = async (name: string) =>
		JSON.parse(new TextDecoder().decode(await read(name)));
	return {
		manifest: (await json(MANIFEST_PATH)) as CampaignManifest,
		content: (await json(CONTENT_PATH)) as CampaignContent,
		read,
	};
}

/** Refaz o arquivo como um editor malicioso faria: índice e hash coerentes. */
async function repack(
	file: Blob,
	edit: (pack: {
		manifest: CampaignManifest & Json;
		content: CampaignContent;
		files: Map<string, Blob>;
	}) => void,
) {
	const { manifest, content, read } = await unpack(file);
	const files = new Map<string, Blob>();
	for (const { path } of manifest.assets)
		files.set(path, new Blob([new Uint8Array(await read(path))]));
	edit({ manifest, content, files });
	const body = JSON.stringify(content);
	manifest.content = {
		path: CONTENT_PATH,
		sha256: await sha256Hex(body),
		bytes: new TextEncoder().encode(body).length,
	};
	return writeZip([
		{
			name: MANIFEST_PATH,
			data: new Blob([JSON.stringify(manifest)]),
			deflate: true,
		},
		{ name: CONTENT_PATH, data: new Blob([body]), deflate: true },
		...[...files].map(([name, data]) => ({ name, data })),
	]);
}

const setup = () => {
	const images = imageStore();
	const backend = fakeBackend(seedRows());
	const deps = {
		client: backend.client,
		uploadImage: images.upload,
		removeImage: images.remove,
		publicBase: IMAGES,
		uploadInterval: 0,
	};
	return { images, backend, deps };
};
const destination = { title: "Cópia", withImages: true };
const issuesOf = async (file: Blob) => {
	const reading = await readCampaignFile(file);
	return reading.ok ? [] : reading.issues;
};

describe("exportação", () => {
	it("não leva contas, e-mails, ids do banco nem endereços", async () => {
		const { images, backend } = setup();
		const { file, manifest, name } = await exportFrom(backend.client, images);
		const { content } = await unpack(file);
		const text = JSON.stringify([content, manifest]);
		for (const secret of [
			GM,
			PLAYER,
			GM_EMAIL,
			PLAYER_EMAIL,
			IMAGES,
			"rastreio.example",
			"Segredo de outra mesa",
			"controlled_by",
			"sharedWith",
		])
			expect(text).not.toContain(secret);
		expect(text).not.toMatch(
			/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
		);
		expect(name).toMatch(/^o-farol-da-mare-morta-\d{4}-\d\d-\d\d\.arkhiveon$/);
		expect(manifest.assets).toHaveLength(3);
		expect(manifest.counts).toMatchObject({
			npcs: 1,
			vtt_scenes: 2,
			vtt_walls: 2,
			quests: 1,
			loot: 1,
		});
		const reasons = manifest.omitted.map(({ what }) => what);
		expect(reasons).toContain("Imagens hospedadas em outros sites");
		expect(reasons).toContain("Conversa, sussurros e rolagens da mesa");
		expect(reasons).toContain(
			"Vínculos com registros que não estão nesta campanha",
		);
	});

	it("usa as missões e os saques do servidor quando ele os guarda", async () => {
		const rows = seedRows();
		rows.campaign_quests = [1, 2].map((n) => ({
			id: uid(900 + n),
			campaign_id: CAMPAIGN_ID,
			data: { ...QUEST, id: uid(900 + n), title: `Missão ${n}` },
		}));
		rows.campaign_loot = [];
		const [session] = rows.sessions ?? [];
		Object.assign(session.data as PortableRow, { feedSessionId: uid(990) });
		const { file, manifest } = await exportFrom(
			fakeBackend(rows).client,
			imageStore(),
		);
		// O saque apagado no servidor não volta pela memória desta aba.
		expect(manifest.counts).toMatchObject({ quests: 2 });
		expect(manifest.counts.loot ?? 0).toBe(0);
		const text = JSON.stringify((await unpack(file)).content);
		expect(text).toContain("Missão 2");
		expect(text).not.toContain(uid(902));
		expect(text).not.toContain("feedSessionId");
	});

	it("repete as mesmas marcas a cada exportação", async () => {
		const { images, backend } = setup();
		const [a, b] = await Promise.all([
			exportFrom(backend.client, images),
			exportFrom(backend.client, images),
		]);
		expect(a.manifest.content.sha256).toBe(b.manifest.content.sha256);
	});

	it("recusa quem não é o mestre", async () => {
		const { client } = fakeBackend(seedRows(), { userId: PLAYER });
		await expect(exportFrom(client, imageStore())).rejects.toThrow(
			/Só o mestre/,
		);
	});

	it("avisa a imagem que não baixou e segue", async () => {
		const { images, backend } = setup();
		images.files.delete(imageUrl(2));
		const { file, manifest } = await exportFrom(backend.client, images);
		expect(manifest.omitted).toContainEqual({
			what: "Imagens que não entraram",
			count: 1,
			reason: "Não foi possível baixar o arquivo agora.",
			lost: true,
		});
		expect(await issuesOf(file)).toEqual([]);
	});

	it("leva as notas do mestre que ficam fora da sessão", async () => {
		const rows = seedRows();
		const [session] = rows.sessions ?? [];
		const { dmNotes, ...data } = session.data as Json;
		session.data = data;
		const backend = fakeBackend({
			...rows,
			session_dm_notes: [{ session_id: session.id, notes: dmNotes }],
		});
		const { content } = await unpack(
			(await exportFrom(backend.client, imageStore())).file,
		);
		expect((content.tables.sessions?.[0] as Json).data).toMatchObject({
			dmNotes: "Sino às 3h.",
		});
	});

	it("lê além da página de mil linhas", async () => {
		const rows = seedRows();
		rows.vtt_walls = Array.from({ length: 2345 }, (_, index) => ({
			id: uid(10_000 + index),
			scene_id: uid(130),
			x1: index,
			y1: 0,
			x2: index,
			y2: 70,
			kind: "wall",
			is_open: false,
		}));
		const { manifest } = await exportFrom(
			fakeBackend(rows).client,
			imageStore(),
		);
		expect(manifest.counts.vtt_walls).toBe(2345);
	});

	it("funciona num banco sem a migração", async () => {
		const { client } = fakeBackend(seedRows(), { migrated: false });
		const { file } = await exportFrom(client, imageStore());
		expect(await issuesOf(file)).toEqual([]);
		expect(await listImports(client)).toBeNull();
		await expect(
			importCampaign(
				{
					client,
					uploadImage: imageStore().upload,
					removeImage: imageStore().remove,
				},
				{ importId: uid(1), pack: await openPack(file), destination },
			),
		).rejects.toThrow(/ainda não recebeu a atualização/);
	});
});

describe("conferência", () => {
	const original = async () => {
		const { images, backend } = setup();
		return (await exportFrom(backend.client, images)).file;
	};

	it("recusa o que não é campanha, o cortado e a versão futura", async () => {
		const file = await original();
		expect(await issuesOf(new Blob(["{}"]))).toEqual([
			expect.stringMatching(/não é uma campanha|incompleto/),
		]);
		expect(await issuesOf(file.slice(0, file.size - 300))).toEqual([
			expect.stringMatching(/incompleto/),
		]);
		const future = await repack(file, ({ manifest }) => {
			(manifest as Json).version = 2;
		});
		expect(await issuesOf(future)).toEqual([
			expect.stringMatching(/versão 2 .* Atualize/),
		]);
	});

	it("recusa referência quebrada, registro repetido e contagem falsa", async () => {
		const file = await original();
		const broken = await repack(file, ({ content }) => {
			const [token] = content.tables.vtt_tokens ?? [];
			token.character_id = "{{characters:0123456789abcdef}}";
		});
		expect((await issuesOf(broken)).join()).toMatch(
			/token “.*” cita um registro/,
		);
		const repeated = await repack(file, ({ content }) => {
			const npcs = content.tables.npcs ?? [];
			npcs.push(npcs[0]);
		});
		const issues = (await issuesOf(repeated)).join();
		expect(issues).toMatch(/Registro repetido: NPC “Faroleira”/);
		expect(issues).toMatch(/contagens/);
	});

	it("recusa caminho estranho e campo que altera objetos", async () => {
		const file = await original();
		for (const path of ["../fora.webp", "/etc/passwd", "imagens/../a.webp"]) {
			const evil = await repack(file, ({ files }) => {
				files.set(path, webp(9));
			});
			expect((await issuesOf(evil)).join()).toMatch(/não faz parte do formato/);
		}
		const proto = await repack(file, ({ content }) => {
			const [npc] = content.tables.npcs ?? [];
			npc.data = JSON.parse('{"__proto__": {"admin": true}}');
		});
		expect((await issuesOf(proto)).join()).toMatch(/campos proibidos/);
	});

	it("recusa coluna fora do limite do banco antes de gravar", async () => {
		const bad = await repack(await original(), ({ content }) => {
			const [scene] = content.tables.vtt_scenes ?? [];
			scene.grid_size = 4;
		});
		expect((await issuesOf(bad)).join()).toMatch(
			/Dado inválido em cena “.*” \(grid_size\)/,
		);
	});

	it("ignora colunas que o formato não conhece", async () => {
		const pack = await openPack(
			await repack(await original(), ({ content }) => {
				const [npc] = content.tables.npcs ?? [];
				npc.created_by = PLAYER;
			}),
		);
		expect(pack.content.tables.npcs?.[0]).not.toHaveProperty("created_by");
	});

	it("separa imagem ausente e corrompida sem perder o resto", async () => {
		const file = await repack(await original(), ({ files }) => {
			const [first, second] = files.keys();
			files.delete(first);
			files.set(second, new Blob(["não é imagem"]));
		});
		const pack = await openPack(file);
		expect(pack.images.size).toBe(1);
		expect(pack.warnings.join(" ")).toMatch(
			/1 imagem não veio.*1 imagem está corrompida/,
		);
	});

	it("limpa código, endereço externo e listas de formato errado", async () => {
		const pack = await openPack(
			await repack(await original(), ({ content }) => {
				const [npc] = content.tables.npcs ?? [];
				Object.assign(npc.data as Json, {
					description: "Oi <scr<script>ipt>alert(1)</script> fim",
					imageUrl: "https://rastreio.example/p.gif",
					notes: "javascript:alert(1)",
					entityLinks: "quebra",
				});
			}),
		);
		const data = pack.content.tables.npcs?.[0].data as Json;
		expect(data.description).not.toMatch(/<\/?script/i);
		expect(data.imageUrl).toBe("");
		expect(data.notes).toBe("");
		expect(data.entityLinks).toEqual([]);
		expect(pack.warnings).toHaveLength(3);
	});

	it("preserva texto comum com sinais de menor e links", () => {
		const found = { active: 0, external: 0 };
		for (const text of [
			"HP < 10 e CA > 3",
			"veja https://exemplo.com/regra",
			"a\nb\tc",
			"<b>forte</b>",
		])
			expect(cleanText(text, ["notes"], found)).toBe(text);
		expect(found).toEqual({ active: 0, external: 0 });
	});
});

describe("importação", () => {
	it("vai e volta sem perder conteúdo", async () => {
		const { images, backend, deps } = setup();
		const first = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		const record = await importCampaign(deps, {
			importId: crypto.randomUUID(),
			pack: first,
			destination: { title: first.content.campaign.name, withImages: true },
		});
		expect(record.status).toBe("done");
		expect(record.campaign_id).not.toBe(CAMPAIGN_ID);
		const second = await openPack(
			(await exportFrom(backend.client, images, record.campaign_id)).file,
		);
		expect(comparable(second.content)).toEqual(comparable(first.content));
		expect(second.counts).toEqual(first.counts);
		expect([...second.images.keys()].sort()).toEqual(
			[...first.images.keys()].sort(),
		);
	});

	it("retoma do ponto em que parou, sem repetir envio nem registro", async () => {
		const { images, backend, deps } = setup();
		const pack = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		const importId = crypto.randomUUID();
		const control = new AbortController();
		await expect(
			importCampaign(deps, {
				importId,
				pack,
				destination,
				signal: control.signal,
				onProgress: ({ stage, done }) => {
					if (stage === "records" && done > 5) control.abort();
				},
			}),
		).rejects.toThrow("Cancelado");
		expect(backend.table("campaigns").at(-1)?.name).toBe("Cópia (importando)");
		const uploads = images.files.size;
		const npcs = backend.table("npcs").length;

		const record = await importCampaign(deps, { importId, pack, destination });
		expect(record.status).toBe("done");
		expect(images.files.size).toBe(uploads);
		expect(backend.table("npcs")).toHaveLength(npcs);
		expect(backend.table("campaigns").at(-1)?.name).toBe("Cópia");
	});

	it("não aceita outro arquivo numa importação interrompida", async () => {
		const { images, backend, deps } = setup();
		const file = (await exportFrom(backend.client, images)).file;
		const importId = crypto.randomUUID();
		backend.hooks.beforeRpc = (name) =>
			name === "campaign_import_finish"
				? { message: "caiu", code: "XX000" }
				: undefined;
		await expect(
			importCampaign(deps, {
				importId,
				pack: await openPack(file),
				destination,
			}),
		).rejects.toThrow(/continuar ou desfaça/);
		const other = await openPack(
			await repack(file, ({ content }) => {
				content.campaign.description = "Outra";
			}),
		);
		await expect(
			importCampaign(deps, { importId, pack: other, destination }),
		).rejects.toThrow(/não é o mesmo arquivo/);
	});

	it("duas importações do mesmo arquivo ao mesmo tempo não se misturam", async () => {
		const { images, backend, deps } = setup();
		const pack = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		const [a, b] = await Promise.all(
			["A", "B"].map((title) =>
				importCampaign(deps, {
					importId: crypto.randomUUID(),
					pack,
					destination: { title, withImages: true },
				}),
			),
		);
		expect(a.campaign_id).not.toBe(b.campaign_id);
		await undoImport(deps, a.id);
		const left = await openPack(
			(await exportFrom(backend.client, images, b.campaign_id)).file,
		);
		expect(left.counts).toEqual(pack.counts);
		expect(left.images.size).toBe(pack.images.size);
	});

	it("num mundo que já existe, o conteúdo fica restrito à campanha nova", async () => {
		const { images, backend, deps } = setup();
		const pack = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		const record = await importCampaign(deps, {
			importId: crypto.randomUUID(),
			pack,
			destination: { title: "X", withImages: false, worldId: uid(10) },
		});
		expect(record.world_id).toBe(uid(10));
		const item = backend
			.table("items")
			.find((row) => row.campaign_id === record.campaign_id);
		expect(item).toMatchObject({
			publication_scope: "restricted",
			campaign_ids: [record.campaign_id],
		});
		expect((item?.data as Json).imageUrl).toBe("");
		expect(
			backend
				.table("image_assets")
				.filter((row) => row.campaign_id === record.campaign_id),
		).toEqual([]);
	});

	it("desfaz só a cópia e apaga as imagens dela", async () => {
		const { images, backend, deps } = setup();
		const before = JSON.stringify(seedRows().npcs);
		const pack = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		const files = images.files.size;
		const record = await importCampaign(deps, {
			importId: crypto.randomUUID(),
			pack,
			destination,
		});
		expect(images.files.size).toBe(files + 3);
		expect(await undoImport(deps, record.id)).toBe(0);
		expect(images.files.size).toBe(files);
		expect(JSON.stringify(backend.table("npcs"))).toBe(before);
		expect(await listImports(backend.client)).toEqual([]);
	});

	it("espera a vez quando o servidor pede pausa entre imagens", async () => {
		const { images, backend, deps } = setup();
		const pack = await openPack(
			(await exportFrom(backend.client, images)).file,
		);
		let refused = 0;
		const record = await importCampaign(
			{
				...deps,
				uploadImage: async (file) => {
					if (refused++ % 2 === 0)
						throw new Error(
							"Aguarde alguns segundos antes de enviar outra imagem.",
						);
					return images.upload(file);
				},
			},
			{ importId: crypto.randomUUID(), pack, destination },
		);
		expect(record.status).toBe("done");
		expect(refused).toBe(6);
	});
});
