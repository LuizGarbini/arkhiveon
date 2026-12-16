/**
 * ZIP mínimo do pacote de campanha. Só o que o formato usa: JSON comprimido
 * e imagens guardadas como estão. Qualquer outra coisa é recusada, então não
 * há caminho de pasta, link nem arquivo aninhado para tratar.
 */

export type ZipInput = { name: string; data: Blob; deflate?: boolean };
export type ZipEntry = {
	name: string;
	method: 0 | 8;
	crc: number;
	packed: number;
	size: number;
	offset: number;
};

export class PackError extends Error {}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8 = 0x0800;
const MAX_UINT32 = 0xffffffff;
// 1 de janeiro de 1980: o arquivo não leva o relógio de quem exportou.
const DOS_DATE = 0x21;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
	let crc = value;
	for (let bit = 0; bit < 8; bit++)
		crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
	return crc >>> 0;
});

function crc32(bytes: Uint8Array) {
	let crc = MAX_UINT32;
	for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ MAX_UINT32) >>> 0;
}

export async function blobBytes(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
	return new Uint8Array(await blob.arrayBuffer());
}

/** Lê o fluxo sem nunca guardar mais que `limit` bytes. */
async function drain(stream: ReadableStream<Uint8Array>, limit: number) {
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > limit) {
			await reader.cancel().catch(() => {});
			throw new PackError(
				"O conteúdo do arquivo cresce muito além do que ele declara. Por segurança, ele não foi aberto.",
			);
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return bytes;
}

function pipe(
	bytes: Uint8Array<ArrayBuffer>,
	transform: CompressionStream | DecompressionStream,
) {
	return new ReadableStream<Uint8Array<ArrayBuffer>>({
		start(controller) {
			controller.enqueue(bytes);
			controller.close();
		},
	}).pipeThrough(transform);
}

export async function writeZip(inputs: readonly ZipInput[]): Promise<Blob> {
	const encoder = new TextEncoder();
	const parts: BlobPart[] = [];
	const directory: BlobPart[] = [];
	let offset = 0;
	let directorySize = 0;
	for (const { name, data, deflate } of inputs) {
		const raw = await blobBytes(data);
		const body: BlobPart = deflate
			? await drain(
					pipe(raw, new CompressionStream("deflate-raw")),
					raw.length + 1024 * 1024,
				)
			: data;
		const packed = body instanceof Uint8Array ? body.length : raw.length;
		const label = encoder.encode(name);
		const shared = new DataView(new ArrayBuffer(26));
		shared.setUint16(0, 20, true);
		shared.setUint16(2, UTF8, true);
		shared.setUint16(4, deflate ? 8 : 0, true);
		shared.setUint16(8, DOS_DATE, true);
		shared.setUint32(10, crc32(raw), true);
		shared.setUint32(14, packed, true);
		shared.setUint32(18, raw.length, true);
		shared.setUint16(22, label.length, true);

		const signature = new DataView(new ArrayBuffer(4));
		signature.setUint32(0, LOCAL, true);
		parts.push(signature.buffer, shared.buffer, label, body);

		const head = new DataView(new ArrayBuffer(6));
		head.setUint32(0, CENTRAL, true);
		head.setUint16(4, 20, true);
		const tail = new DataView(new ArrayBuffer(14));
		tail.setUint32(10, offset, true);
		directory.push(head.buffer, shared.buffer, tail.buffer, label);

		offset += 30 + label.length + packed;
		directorySize += 46 + label.length;
		if (offset > MAX_UINT32)
			throw new PackError("A campanha passa de 4 GB e não cabe num arquivo.");
	}
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, END, true);
	end.setUint16(8, inputs.length, true);
	end.setUint16(10, inputs.length, true);
	end.setUint32(12, directorySize, true);
	end.setUint32(16, offset, true);
	return new Blob([...parts, ...directory, end.buffer], {
		type: "application/octet-stream",
	});
}

const broken = () =>
	new PackError(
		"O arquivo está incompleto ou danificado. Baixe ou copie de novo e tente outra vez.",
	);

export async function readZipDirectory(
	file: Blob,
	maxEntries: number,
): Promise<Map<string, ZipEntry>> {
	if (file.size < 22) throw broken();
	// O pacote não leva comentário: o fim do diretório são os últimos 22 bytes.
	const end = new DataView(await file.slice(file.size - 22).arrayBuffer());
	if (end.getUint32(0, true) !== END) {
		const start = new DataView(await file.slice(0, 4).arrayBuffer());
		throw start.getUint32(0, true) === LOCAL
			? broken()
			: new PackError("Este arquivo não é uma campanha do Arkhiveon.");
	}
	const count = end.getUint16(10, true);
	const size = end.getUint32(12, true);
	const start = end.getUint32(16, true);
	if (count > maxEntries)
		throw new PackError("O arquivo tem itens demais para uma campanha.");
	if (start + size !== file.size - 22) throw broken();

	const view = new DataView(
		await file.slice(start, start + size).arrayBuffer(),
	);
	const decoder = new TextDecoder("utf-8", { fatal: true });
	const entries = new Map<string, ZipEntry>();
	let at = 0;
	let expectedOffset = 0;
	for (let index = 0; index < count; index++) {
		if (at + 46 > size || view.getUint32(at, true) !== CENTRAL) throw broken();
		const method = view.getUint16(at + 10, true);
		const packed = view.getUint32(at + 20, true);
		const nameLength = view.getUint16(at + 28, true);
		const extra = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
		const offset = view.getUint32(at + 42, true);
		if (at + 46 + nameLength > size) throw broken();
		let name: string;
		try {
			name = decoder.decode(new Uint8Array(view.buffer, at + 46, nameLength));
		} catch {
			throw broken();
		}
		// Itens em sequência, sem sobras nem trechos compartilhados.
		if (
			extra ||
			(method !== 0 && method !== 8) ||
			offset !== expectedOffset ||
			entries.has(name)
		)
			throw new PackError(
				"O arquivo foi alterado ou refeito por outro programa. Use o original exportado pelo Arkhiveon.",
			);
		expectedOffset += 30 + nameLength + packed;
		entries.set(name, {
			name,
			method,
			crc: view.getUint32(at + 16, true),
			packed,
			size: view.getUint32(at + 24, true),
			offset: offset + 30 + nameLength,
		});
		at += 46 + nameLength;
	}
	if (at !== size || expectedOffset !== start) throw broken();
	return entries;
}

export async function readZipEntry(
	file: Blob,
	entry: ZipEntry,
	limit: number,
): Promise<Uint8Array> {
	if (entry.size > limit)
		throw new PackError("O conteúdo do arquivo passa do tamanho permitido.");
	const raw = await blobBytes(
		file.slice(entry.offset, entry.offset + entry.packed),
	);
	let bytes: Uint8Array = raw;
	if (entry.method === 8) {
		try {
			bytes = await drain(
				pipe(raw, new DecompressionStream("deflate-raw")),
				entry.size,
			);
		} catch (error) {
			throw error instanceof PackError ? error : broken();
		}
	}
	if (bytes.length !== entry.size || crc32(bytes) !== entry.crc) throw broken();
	return bytes;
}
