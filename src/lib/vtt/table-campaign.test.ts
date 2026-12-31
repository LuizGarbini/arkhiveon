import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Campaign } from "@/lib/store/types";
import { enterTableCampaign, leaveTableCampaign } from "./table-campaign";

const campaign = (id: string) => ({ id, name: id, worldId: "w" }) as Campaign;
const initial = useRPGStore.getState();

describe("campanha da mesa aberta pelo endereço", () => {
	const switchCampaign = vi.fn(async (_id: string) => {});

	beforeEach(() => {
		switchCampaign.mockClear();
		useRPGStore.setState({
			campaigns: [campaign("dnd"), campaign("ordem")],
			activeCampaignId: "dnd",
			hasLoadedCampaigns: true,
			switchCampaign,
		});
	});
	afterEach(() => {
		leaveTableCampaign();
		useRPGStore.setState(initial, true);
	});

	it("troca para a campanha da mesa quando a ativa é outra", () => {
		enterTableCampaign("ordem");
		expect(switchCampaign).toHaveBeenCalledExactlyOnceWith("ordem");
	});

	it("não troca quando a mesa já é da campanha ativa", () => {
		enterTableCampaign("dnd");
		expect(switchCampaign).not.toHaveBeenCalled();
	});

	it("não troca para uma campanha da qual a pessoa não participa", () => {
		enterTableCampaign("alheia");
		expect(switchCampaign).not.toHaveBeenCalled();
	});

	it("página aberta direto na mesa: espera as campanhas chegarem e troca uma vez", () => {
		useRPGStore.setState({ campaigns: [], hasLoadedCampaigns: false });
		enterTableCampaign("ordem");
		expect(switchCampaign).not.toHaveBeenCalled();
		useRPGStore.setState({
			campaigns: [campaign("dnd"), campaign("ordem")],
			hasLoadedCampaigns: true,
		});
		expect(switchCampaign).toHaveBeenCalledExactlyOnceWith("ordem");
		useRPGStore.setState({ userPlan: "pro" });
		expect(switchCampaign).toHaveBeenCalledTimes(1);
	});

	it("sair da mesa antes da carga cancela a troca", () => {
		useRPGStore.setState({ campaigns: [], hasLoadedCampaigns: false });
		enterTableCampaign("ordem");
		leaveTableCampaign();
		useRPGStore.setState({
			campaigns: [campaign("dnd"), campaign("ordem")],
			hasLoadedCampaigns: true,
		});
		expect(switchCampaign).not.toHaveBeenCalled();
	});

	it("outra mesa aberta em seguida substitui a espera anterior", () => {
		useRPGStore.setState({ campaigns: [], hasLoadedCampaigns: false });
		enterTableCampaign("ordem");
		enterTableCampaign("dnd");
		useRPGStore.setState({
			campaigns: [campaign("dnd"), campaign("ordem")],
			activeCampaignId: "ordem",
			hasLoadedCampaigns: true,
		});
		expect(switchCampaign).toHaveBeenCalledExactlyOnceWith("dnd");
	});
});
