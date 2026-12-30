import Ionicons from "@expo/vector-icons/Ionicons";
import type { ColorValue, StyleProp, TextStyle, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import {
	RPG_ICON_NODES,
	type RpgIconName,
} from "@/components/icons/rpg-icon-data";
import type { IconName } from "./entities";
import { OWN_ICONS, type OwnIconName } from "./own-icons";

/** Nomes comuns que já têm desenho próprio. Setas, + e × seguem no traço simples. */
const drawn: Partial<Record<IconName, RpgIconName | OwnIconName>> = {
	"bag-outline": "OwnBag",
	"book-outline": "RpgTome",
	"calendar-clear-outline": "OwnCalendar",
	"calendar-outline": "OwnCalendar",
	"desktop-outline": "OwnDesktop",
	"document-text-outline": "RpgQuest",
	"flash-outline": "OwnBolt",
	"image-outline": "RpgGallery",
	"mail-outline": "OwnLetter",
	"map-outline": "RpgMap",
	"people-outline": "RpgParty",
	"person-outline": "RpgHero",
	"sparkles-outline": "OwnMagic",
	diamond: "OwnGem",
	dice: "OwnDice",
	"dice-outline": "OwnDice",
	flame: "OwnMagic",
	"flame-outline": "OwnMagicEmpty",
	flash: "OwnBolt",
	heart: "OwnHeart",
	search: "OwnSearch",
	shield: "OwnShield",
	"shield-outline": "OwnShieldEmpty",
	sparkles: "OwnMagic",
};

const isRpg = (name: string): name is RpgIconName => name in RPG_ICON_NODES;
const isOwn = (name: string): name is OwnIconName => name in OWN_ICONS;

/** Os ícones próprios do Arkhiveon; só o que não tem desenho cai no Ionicons. */
export function Icon({
	name,
	size,
	color,
	style,
	accessibilityLabel,
}: {
	name: IconName;
	size: number;
	color: ColorValue;
	style?: StyleProp<ViewStyle>;
	accessibilityLabel?: string;
}) {
	const own = drawn[name] ?? name;
	const frame = {
		accessible: Boolean(accessibilityLabel),
		accessibilityLabel,
		height: size,
		style,
		viewBox: "0 0 24 24",
		width: size,
	};
	if (isOwn(own))
		return (
			<Svg {...frame}>
				{OWN_ICONS[own].map((d) => (
					<Path key={d} d={d} fill={color} fillRule="evenodd" />
				))}
			</Svg>
		);
	if (isRpg(own))
		return (
			<Svg {...frame}>
				{RPG_ICON_NODES[own].map(([, attrs]) => {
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
	return (
		<Ionicons
			accessibilityLabel={accessibilityLabel}
			color={color}
			name={name as keyof typeof Ionicons.glyphMap}
			size={size}
			style={style as StyleProp<TextStyle>}
		/>
	);
}
