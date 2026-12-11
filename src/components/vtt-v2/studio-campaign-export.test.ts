import { afterEach, expect, it, vi } from "vitest";
import { sendStudioTable } from "./studio-campaign-export";
import { createTavernTable } from "./studio-table-model";

const storage = vi.hoisted(() => ({ save: vi.fn(), remember: vi.fn() }));
vi.mock("@/lib/vtt/studio-draft", () => ({
	saveStudioDraft: storage.save,
	rememberStudioDraft: storage.remember,
}));
vi.mock("./map-canvas", () => ({ renderStaticMap: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it("prepara a estalagem com sua planta, grade, portas e ambiente 3D", async () => {
	const navigate = vi.fn();
	const drawImage = vi.fn();
	const bytes = new Blob(["plant"], { type: "image/webp" });
	vi.stubGlobal("window", { location: { assign: navigate } });
	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => ({ drawImage }),
			toBlob: (save: (image: Blob) => void) => save(bytes),
		}),
	});
	vi.stubGlobal(
		"Image",
		class {
			naturalWidth = 1892;
			naturalHeight = 1290;
			async decode() {}
		},
	);

	await sendStudioTable("campaign", createTavernTable());

	expect(drawImage).toHaveBeenCalledOnce();
	expect(storage.save).toHaveBeenCalledWith(
		expect.objectContaining({
			campaignId: "campaign",
			name: "Estalagem da Lanterna Baixa",
			environment: "tavern",
			width: 1892,
			height: 1290,
			grid: { size: 86, visible: true },
			walls: expect.arrayContaining([
				expect.objectContaining({
					kind: "door",
					isOpen: true,
					x1: 688,
					y1: 1118,
				}),
				expect.objectContaining({
					kind: "door",
					isOpen: false,
					x1: 1376,
					y1: 344,
				}),
				expect.objectContaining({
					kind: "door",
					isOpen: false,
					x1: 1376,
					y1: 774,
				}),
			]),
		}),
	);
	const id = storage.save.mock.calls[0][0].id;
	expect(storage.remember).toHaveBeenCalledWith("campaign", id);
	expect(navigate).toHaveBeenCalledWith(`/campaigns/campaign/vtt?studio=${id}`);
});
