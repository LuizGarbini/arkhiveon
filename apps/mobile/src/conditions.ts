import { conditionDef } from "@/lib/vtt/conditions";
import type { IconName } from "./entities";

const icons: Record<string, IconName> = {
	envenenado: "skull",
	caido: "arrow-down-circle",
	cego: "eye-off",
	atordoado: "flash",
	invisivel: "contrast",
	chamas: "flame",
	concentracao: "radio-button-on",
};

/** Condição de uma peça, com a cor do site e um ícone que o app tem. */
export function conditionLook(id: string) {
	const { label, hex } = conditionDef(id);
	const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
	return {
		label,
		icon: icons[id] ?? ("ellipse" satisfies IconName),
		tint: `rgb(${r}, ${g}, ${b})`,
		soft: `rgba(${r}, ${g}, ${b}, 0.16)`,
	};
}
