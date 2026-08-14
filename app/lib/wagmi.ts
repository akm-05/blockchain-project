import { createConfig, http } from "wagmi";
import { sepolia, hardhat } from "wagmi/chains";
import { createPublicClient } from "viem";

const rpcUrl = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || "https://rpc.ankr.com/eth_sepolia";

export const wagmiConfig = createConfig({
  chains: [sepolia, hardhat],
  transports: {
    [sepolia.id]: http(rpcUrl),
    [hardhat.id]: http("http://127.0.0.1:8545"),
  },
});

export const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(rpcUrl),
});
