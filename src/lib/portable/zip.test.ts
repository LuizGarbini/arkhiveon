import { describe, expect, it } from "vitest";
import { PackError, readZipDirectory, readZipEntry, writeZip } from "./zip";

const text = (value: string) => new Blob([value]);
const repack = async (blob: Blob, edit: (view: DataView) => void) => {
	const buffer = await blob.arrayBuffer();
	edit(new DataView(buffer));
	return new Blob([buffer]);
};

describe("zip do pacote", () => {
	it("grava e lê texto comprimido e bytes crus", async () => {
		const zip = await writeZip([
			{ name: "a.json", data: text("maré ".repeat(5000)), deflate: true },
			{ name: "b", data: new Blob([new Uint8Array([0, 255, 7])]) },
		]);
		expect(zip.size).toBeLessThan(1000);
		const entries = await readZipDirectory(zip, 10);
		const a = entries.get("a.json");
		const b = entries.get("b");
		if (!a || !b) throw new Error("faltou item");
		expect(new TextDecoder().decode(await readZipEntry(zip, a, 100_000))).toBe(
			"maré ".repeat(5000),
		);
		expect([...(await readZipEntry(zip, b, 10))]).toEqual([0, 255, 7]);
	});

	it("recusa arquivo cortado em qualquer ponto", async () => {
		const zip = await writeZip([
			{ name: "a.json", data: text("x".repeat(500)), deflate: true },
		]);
		for (const size of [3, 30, zip.size - 23, zip.size - 1])
			await expect(readZipDirectory(zip.slice(0, size), 10)).rejects.toThrow(
				PackError,
			);
	});

	it("para de expandir quando o conteúdo passa do declarado", async () => {
		const zip = await writeZip([
			{ name: "a", data: text("0".repeat(3_000_000)), deflate: true },
		]);
		const lie = await repack(zip, (view) => {
			const start = view.getUint32(view.byteLength - 6, true);
			view.setUint32(start + 24, 1000, true);
		});
		const entry = (await readZipDirectory(lie, 10)).get("a");
		if (!entry) throw new Error("faltou item");
		await expect(readZipEntry(lie, entry, 2000)).rejects.toThrow(
			/cresce muito/,
		);
	});

	it("recusa itens demais e trechos sobrepostos", async () => {
		const zip = await writeZip([
			{ name: "a", data: text("1") },
			{ name: "b", data: text("2") },
		]);
		await expect(readZipDirectory(zip, 1)).rejects.toThrow(/itens demais/);
		const overlap = await repack(zip, (view) => {
			const start = view.getUint32(view.byteLength - 6, true);
			view.setUint32(start + 47 + 42, 0, true);
		});
		await expect(readZipDirectory(overlap, 10)).rejects.toThrow(/alterado/);
	});

	it("percebe um byte trocado", async () => {
		const zip = await writeZip([{ name: "a", data: text("tesouro") }]);
		const bad = await repack(zip, (view) => view.setUint8(33, 0x58));
		const entry = (await readZipDirectory(bad, 10)).get("a");
		if (!entry) throw new Error("faltou item");
		await expect(readZipEntry(bad, entry, 100)).rejects.toThrow(/danificado/);
	});
});
