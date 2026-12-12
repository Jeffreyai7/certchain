import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "dotenv/config";

const {
  SEPOLIA_RPC_URL = "",
  BASE_SEPOLIA_RPC_URL = "https://sepolia.base.org",
  PRIVATE_KEY,
  ETHERSCAN_API_KEY = "",
} = process.env;

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  networks: {
    hardhat: {},
    sepolia: { url: SEPOLIA_RPC_URL, accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [] },
    baseSepolia: { url: BASE_SEPOLIA_RPC_URL, chainId: 84532, accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [] },
  },
  etherscan: { apiKey: ETHERSCAN_API_KEY },
  gasReporter: { enabled: process.env.REPORT_GAS === "true" },
};
export default config;