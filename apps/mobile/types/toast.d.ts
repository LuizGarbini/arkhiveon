// A loja do site avisa por um componente web. O app só usa os tipos dela, então
// basta a assinatura: assim a checagem não depende dos pacotes do site.
export function showToast(
	variant: "info" | "error" | "success",
	toast: {
		title: string;
		description?: string;
		action?: { label: string; onClick: () => void };
	},
): void;
