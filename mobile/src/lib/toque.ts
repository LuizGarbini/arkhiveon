import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const nativo = Platform.OS !== "web";

export const toque = {
	leve: () => nativo && void Haptics.selectionAsync(),
	medio: () =>
		nativo && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
	sucesso: () =>
		nativo &&
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
	falha: () =>
		nativo &&
		void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};
