import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying PraiseBoard with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  const PraiseBoardFactory = await ethers.getContractFactory("PraiseBoard");
  const praiseBoard = await PraiseBoardFactory.deploy();
  await praiseBoard.waitForDeployment();

  const deployedAddress = await praiseBoard.getAddress();
  const deploymentTx = praiseBoard.deploymentTransaction();
  const currentBlock = await ethers.provider.getBlockNumber();

  console.log("----------------------------------------------------");
  console.log("PraiseBoard deployed successfully!");
  console.log("Contract Address:", deployedAddress);
  console.log("Transaction Hash:", deploymentTx?.hash);
  console.log("Deployed at Block:", currentBlock);
  console.log("----------------------------------------------------");
  console.log("Set NEXT_PUBLIC_PRAISE_BOARD_ADDRESS in your .env file:");
  console.log(`NEXT_PUBLIC_PRAISE_BOARD_ADDRESS=${deployedAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
