// Gera um SVG por ícone em docs/icons/rpg/ a partir de rpg-icon-data.ts,
// para uso fora da web (app, Figma/Paper). Uso: pnpm icons:export
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { RPG_ICON_NODES } from "../src/components/icons/rpg-icon-data";

const ATTR: Record<string, string> = {
	fillRule: "fill-rule",
	fillOpacity: "fill-opacity",
	strokeWidth: "stroke-width",
};
const kebab = (name: string) =>
	name
		.replace(/^Rpg/, "")
		.replace(/([a-z])([A-Z])/g, "$1-$2")
		.toLowerCase();

const out = path.join(process.cwd(), "docs", "icons", "rpg");
mkdirSync(out, { recursive: true });
for (const [name, nodes] of Object.entries(RPG_ICON_NODES)) {
	const paths = nodes
		.map(([, attrs]) => {
			const pairs = Object.entries(attrs)
				.filter(([k]) => k !== "key")
				.map(([k, v]) => `${ATTR[k] ?? k}="${v}"`)
				.join(" ");
			return `  <path ${pairs}/>`;
		})
		.join("\n");
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\n${paths}\n</svg>\n`;
	writeFileSync(path.join(out, `${kebab(name)}.svg`), svg);
}
console.log(`${Object.keys(RPG_ICON_NODES).length} ícones em ${out}`);
