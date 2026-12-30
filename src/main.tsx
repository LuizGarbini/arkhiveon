import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

// Import the generated route tree
import { routeTree } from "./routeTree.gen";

import "./styles.css";
import { reportError } from "./lib/error-reporting";
import { applyVisualPreview } from "./lib/visual-preview";
import reportWebVitals from "./reportWebVitals.ts";

applyVisualPreview();

// Create a new router instance
const router = createRouter({
	routeTree,
	context: {},
	defaultPreload: "intent",
	scrollRestoration: true,
	defaultStructuralSharing: true,
	defaultPreloadStaleTime: 0,
	// Falhas que chegam ao GlobalError da raiz (o layout inteiro quebrou).
	defaultOnCatch: (error, errorInfo) => {
		reportError({
			error,
			source: "root",
			pathname: window.location.pathname,
			componentStack: errorInfo.componentStack,
		});
	},
});

router.subscribe("onBeforeRouteMount", ({ toLocation }) => {
	applyVisualPreview(toLocation.pathname, toLocation.searchStr);
});

// Register the router instance for type safety
declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

import { ToastProvider } from "./components/ui/toast";
import { AuthProvider } from "./lib/auth";
import { installChunkReload } from "./lib/chunk-reload";

// Aba com a versão antiga aberta depois de um deploy: recarrega sozinha em vez
// de mostrar "'text/html' is not a valid JavaScript MIME type".
installChunkReload(
	window,
	(() => {
		try {
			return window.sessionStorage;
		} catch {
			return null;
		}
	})(),
	() => window.location.reload(),
);

// Render the app
const rootElement = document.getElementById("app");
if (rootElement && !rootElement.innerHTML) {
	const root = ReactDOM.createRoot(rootElement);
	root.render(
		<StrictMode>
			<ToastProvider>
				<AuthProvider>
					<RouterProvider router={router} />
				</AuthProvider>
			</ToastProvider>
		</StrictMode>,
	);
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
