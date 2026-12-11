type Arrival = { x: number; y: number };

export type PublishSceneRpc = (
	...request:
		| [name: "publish_scene", args: { p_scene_id: string }]
		| [
				name: "publish_scene_at",
				args: { p_scene_id: string; p_arrival_x: number; p_arrival_y: number },
		  ]
) => PromiseLike<{
	data: string | null;
	error: { code?: string; message: string } | null;
}>;

type Toast = (
	variant: "error",
	toast: { title: string; description: string },
) => void;

export async function publishScene<
	Scene extends { id: string; isActive: boolean; publicationArrival?: Arrival },
>({
	sceneId,
	arrival,
	rpc,
	scenes,
	toast,
}: {
	sceneId: string;
	arrival?: Arrival;
	rpc: PublishSceneRpc;
	scenes: Scene[];
	toast: Toast;
}): Promise<Scene[]> {
	try {
		const { error } = arrival
			? await rpc("publish_scene_at", {
					p_scene_id: sceneId,
					p_arrival_x: arrival.x,
					p_arrival_y: arrival.y,
				})
			: await rpc("publish_scene", { p_scene_id: sceneId });
		if (error?.code === "PGRST202") {
			throw new Error(
				"A publicação atômica ainda não está habilitada nesta mesa. Avise o administrador.",
			);
		}
		if (error) throw new Error(error.message);
	} catch (cause) {
		const message =
			cause instanceof Error
				? cause.message
				: "Não foi possível exibir a cena.";
		toast("error", {
			title: "Não foi possível exibir a cena",
			description: message,
		});
		throw cause;
	}

	// Só depois do ACK: a RPC de 0053 desativa as demais na mesma transação.
	return scenes.map((scene) => ({
		...scene,
		isActive: scene.id === sceneId,
		publicationArrival: scene.id === sceneId ? arrival : undefined,
	}));
}
