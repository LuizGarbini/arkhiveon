import { Share, Smartphone } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { UpdateNotice } from "@/components/update-notice";
import { isAndroidApp } from "@/lib/apk-update";
import {
	clearInstallPrompt,
	getInstallPrompt,
	installOfferMode,
	isStandaloneDisplay,
	PWA_INSTALL_SNOOZE_KEY,
	PWA_INSTALL_SNOOZE_MS,
	PWA_INSTALLED_KEY,
	parseSnoozedUntil,
	subscribeInstallPrompt,
} from "@/lib/pwa-install";

function readStorage(key: string) {
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

/**
 * Convite para fixar o Arkhiveon na tela inicial. Fica só na casca do app
 * logado: quem chega aqui já criou conta e passou pelo onboarding, então o
 * pedido vem depois do momento de mais atrito, não antes. Fechar adia por
 * uma semana.
 */
export function InstallAppNotice() {
	const prompt = useSyncExternalStore(
		subscribeInstallPrompt,
		getInstallPrompt,
		() => null,
	);
	const [closed, setClosed] = useState(false);

	if (closed) return null;

	const mode = installOfferMode({
		hasPrompt: prompt !== null,
		userAgent: navigator.userAgent,
		maxTouchPoints: navigator.maxTouchPoints,
		isStandalone: isStandaloneDisplay(),
		isNativeApp: isAndroidApp(),
		isInstalled: readStorage(PWA_INSTALLED_KEY) === "true",
		snoozedUntil: parseSnoozedUntil(readStorage(PWA_INSTALL_SNOOZE_KEY)),
		now: Date.now(),
	});

	if (!mode) return null;

	const later = () => {
		try {
			window.localStorage.setItem(
				PWA_INSTALL_SNOOZE_KEY,
				String(Date.now() + PWA_INSTALL_SNOOZE_MS),
			);
		} catch {
			// armazenamento bloqueado: some só até recarregar
		}
		setClosed(true);
	};

	const install = async () => {
		if (!prompt) return;
		await prompt.prompt();
		const { outcome } = await prompt.userChoice;
		clearInstallPrompt();
		if (outcome === "dismissed") later();
		else setClosed(true);
	};

	if (mode === "ios") {
		return (
			<UpdateNotice
				label="Arkhiveon na tela de início"
				title="Arkhiveon na tela de início"
				icon={Smartphone}
				description={
					<>
						Toque em{" "}
						<Share className="inline size-3.5 align-text-bottom" aria-hidden />{" "}
						Compartilhar e depois em “Adicionar à Tela de Início”. Ele passa a
						abrir direto, em tela cheia.
					</>
				}
				actions={
					<Button
						size="sm"
						variant="ghost"
						className="min-h-[44px]"
						onClick={later}
					>
						Entendi
					</Button>
				}
			/>
		);
	}

	return (
		<UpdateNotice
			label="Instalar o Arkhiveon"
			title="Arkhiveon na tela inicial"
			icon={Smartphone}
			description="Instale para abrir direto, em tela cheia, como um app."
			actions={
				<>
					<Button size="sm" className="min-h-[44px]" onClick={install}>
						Instalar
					</Button>
					<Button
						size="sm"
						variant="ghost"
						className="min-h-[44px]"
						onClick={later}
					>
						Agora não
					</Button>
				</>
			}
		/>
	);
}
