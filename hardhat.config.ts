import { defineConfig } from "hardhat/config";
import HardhatIgnitionEthersPlugin from "@nomicfoundation/hardhat-ignition-ethers";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatTypechain from "@nomicfoundation/hardhat-typechain";
import hardhatMocha from "@nomicfoundation/hardhat-mocha";
import hardhatEthersChaiMatchers from "@nomicfoundation/hardhat-ethers-chai-matchers";
import hardhatNetworkHelpers from "@nomicfoundation/hardhat-network-helpers";


export default defineConfig({
  plugins: [
    HardhatIgnitionEthersPlugin,
    hardhatEthers,
    hardhatTypechain,
    hardhatMocha,
    hardhatEthersChaiMatchers,
    hardhatNetworkHelpers,
  ],
  solidity: {
    version: "0.8.28",
  },
  networks: {
    hardhat: {
      chainId: 31337,
      type: "edr-simulated",
      chainType: "l1",
      blockGasLimit: 30_000_000,   // au moins 21M pour accepter la transaction
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
      type: "http",
      chainType: "l1",
    },
  },
});
