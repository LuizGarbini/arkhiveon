import Ionicons from "@expo/vector-icons/Ionicons";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import {
	RPG_ICON_NODES,
	type RpgIconName,
} from "@/components/icons/rpg-icon-data";
import type { IconName } from "./entities";

const isOwn = (name: IconName): name is RpgIconName => name in RPG_ICON_NODES;

/** Os ícones próprios do Arkhiveon, na mesma fonte do site; o resto é Ionicons. */
export function Icon({
	name,
	size,
	color,
}: {
	name: IconName;
	size: number;
	color: ColorValue;
}) {
	if (!isOwn(name)) return <Ionicons name={name} size={size} color={color} />;
	return (
		<Svg accessible={false} height={size} viewBox="0 0 24 24" width={size}>
			{RPG_ICON_NODES[name].map(([, attrs]) => {
				const { d, key, fill, fillOpacity, strokeWidth } = attrs as Record<
					string,
					string | undefined
				>;
				return (
					<Path
						key={key}
						d={d}
						fill={fill ? color : "none"}
						fillOpacity={fillOpacity}
						fillRule="evenodd"
						stroke={fill ? "none" : color}
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={strokeWidth}
					/>
				);
			})}
		</Svg>
	);
}
