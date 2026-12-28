import { useQuery, useQueryClient } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { visibleWorldAssets } from "@/lib/image-gallery";
import { audienceFromRow } from "@/lib/image-visibility";
import type { Campaign, ImageAsset } from "@/lib/store/types";
import { db, publicFileUrl } from "./backend";
import { useCampaign } from "./campaign";
import { useUserId } from "./session";

export interface PickedImage {
	uri: string;
	name: string;
	width: number;
	height: number;
}

/** Abre as fotos do aparelho e devolve uma cópia leve. `null`: a pessoa desistiu. */
export async function pickImage({
	max = 1600,
	square = false,
}: {
	max?: number;
	square?: boolean;
} = {}): Promise<PickedImage | null> {
	const picked = await ImagePicker.launchImageLibraryAsync({
		mediaTypes: ["images"],
		allowsEditing: square,
		aspect: square ? [1, 1] : undefined,
		quality: 1,
	});
	const photo = picked.assets?.[0];
	if (picked.canceled || !photo) return null;
	const work = ImageManipulator.manipulate(photo.uri);
	if (Math.max(photo.width, photo.height) > max)
		work.resize(photo.width >= photo.height ? { width: max } : { height: max });
	const image = await work.renderAsync();
	const saved = await image.saveAsync({
		format: SaveFormat.JPEG,
		compress: 0.82,
	});
	return {
		uri: saved.uri,
		name: (photo.fileName ?? "").replace(/\.\w+$/, "") || "Imagem",
		width: saved.width,
		height: saved.height,
	};
}

const uploadErrors: Record<number, string> = {
	400: "A imagem não pôde ser lida. Tente outra.",
	401: "Sua sessão expirou. Entre de novo.",
	403: "O espaço de imagens do mestre acabou, ou você não faz parte desta mesa.",
	413: "A imagem passa de 5 MB.",
	415: "Use uma foto JPG, PNG ou WebP.",
	429: "Espere alguns segundos antes de enviar outra imagem.",
};

/** Envia pelo mesmo servidor de arquivos do site e devolve a chave guardada. */
export async function sendImage(
	image: PickedImage,
	folder: string,
	campaignId?: string,
): Promise<{ key: string; url: string; size: number }> {
	const file = new File(image.uri);
	const size = file.size ?? 0;
	const form = new FormData();
	// O `fetch` do Expo lê o arquivo por aqui; o formato { uri } ele recusa.
	form.append("file", file as unknown as Blob);
	if (campaignId) form.append("campaignId", campaignId);
	form.append("folder", folder);
	const { data, error } = await db().functions.invoke<{ key?: string }>(
		"r2-upload",
		{ body: form },
	);
	if (error || !data?.key) {
		const status = (error as { context?: { status?: number } } | null)?.context
			?.status;
		throw new Error(
			uploadErrors[status ?? 0] ??
				"Não foi possível enviar a imagem. Tente de novo.",
		);
	}
	return { key: data.key, url: publicFileUrl(data.key), size };
}

/** Envia e registra na galeria do mundo. */
export async function addToGallery(
	image: PickedImage,
	campaign: Campaign,
	userId: string,
	isPrivate = false,
): Promise<{ id: string; url: string }> {
	const { key, url, size } = await sendImage(image, "library", campaign.id);
	const id = crypto.randomUUID();
	const { error } = await db().from("image_assets").insert({
		id,
		campaign_id: campaign.id,
		world_id: campaign.worldId,
		created_by: userId,
		name: image.name,
		url,
		storage_key: key,
		mime_type: "image/jpeg",
		size_bytes: size,
		width: image.width,
		height: image.height,
		is_private: isPrivate,
	});
	if (error) {
		void dropFile(key);
		throw error;
	}
	return { id, url };
}

/** Se o arquivo não sair, só ocupa espaço: o registro já não aponta para ele. */
async function dropFile(key: string | null | undefined) {
	if (key) await db().functions.invoke("r2-delete", { body: { key } });
}

export function useGallery() {
	const { active, campaigns } = useCampaign();
	const userId = useUserId();
	const query = useQuery({
		queryKey: ["images", active?.worldId],
		enabled: active !== null,
		queryFn: async (): Promise<ImageAsset[]> => {
			const { data, error } = await db()
				.from("image_assets")
				.select("*")
				.order("created_at", { ascending: false });
			if (error) throw error;
			return data.map((row) => ({
				id: row.id,
				campaignId: row.campaign_id,
				worldId: row.world_id ?? undefined,
				createdBy: row.created_by,
				name: row.name,
				url: row.url,
				storageKey: row.storage_key ?? undefined,
				mimeType: row.mime_type,
				sizeBytes: row.size_bytes,
				width: row.width ?? undefined,
				height: row.height ?? undefined,
				isPrivate: row.is_private,
				audience: audienceFromRow(
					row.visible_to_co_gms,
					row.visible_to_players,
					row.visible_user_ids,
				),
				createdAt: Date.parse(row.created_at),
				updatedAt: Date.parse(row.updated_at),
			})) as ImageAsset[];
		},
	});
	const items = visibleWorldAssets(query.data ?? [], {
		activeCampaignId: active?.id ?? null,
		worldId: active?.worldId,
		campaigns,
		userId,
	});
	return { ...query, items };
}

export function useEditImage() {
	const client = useQueryClient();
	const refresh = () => client.invalidateQueries({ queryKey: ["images"] });
	const denied = () =>
		new Error("Só o mestre ou quem enviou pode mexer nesta imagem.");
	return {
		refresh,
		async save(
			id: string,
			patch: {
				name?: string;
				is_private?: boolean;
				visible_to_co_gms?: boolean;
				visible_to_players?: boolean;
			},
		) {
			const { data, error } = await db()
				.from("image_assets")
				.update(patch)
				.eq("id", id)
				.select("id");
			if (error) throw error;
			if (!data.length) throw denied();
			await refresh();
		},
		async remove(image: ImageAsset) {
			const { data, error } = await db()
				.from("image_assets")
				.delete()
				.eq("id", image.id)
				.select("id");
			if (error) throw error;
			if (!data.length) throw denied();
			// Outro registro pode usar o mesmo arquivo.
			const { count } = await db()
				.from("image_assets")
				.select("id", { count: "exact", head: true })
				.eq("url", image.url);
			if (count === 0) void dropFile(image.storageKey).catch(() => {});
			await refresh();
		},
	};
}
