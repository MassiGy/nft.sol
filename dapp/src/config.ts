import { createConfig, http } from "wagmi";
import { defineChain } from "viem";

export const localhostChain = defineChain({
  id: 31337,
  name: "Hardhat Local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["http://127.0.0.1:8545"] },
  },
});

export const wagmiConfig = createConfig({
  chains: [localhostChain],
  transports: {
    [localhostChain.id]: http("http://127.0.0.1:8545"),
  },
});

export const contractAddress = (import.meta.env?.VITE_CONTRACT_ADDRESS ?? "") as `0x${string}`;
