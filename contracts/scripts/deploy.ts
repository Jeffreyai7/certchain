// Deploys CertChain, optionally registers the deployer as the first issuer,
// and writes the address + ABI into the frontend so it can talk to the contract.
//
//   npx hardhat run scripts/deploy.js --network sepolia
//   npx hardhat run scripts/deploy.js --network localhost   (with `npx hardhat node` running)
import fs from "fs";
import path from "path";
import hre from "hardhat";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const { chainId } = await hre.ethers.provider.getNetwork();
  console.log(`Deploying from ${deployer.address} on chain ${chainId} (${hre.network.name})`);

  const CertChain = await hre.ethers.getContractFactory("CertChain");
  const cert = await CertChain.deploy(deployer.address);
  await cert.waitForDeployment();
  const address = await cert.getAddress();
  console.log(`CertChain deployed to ${address}`);

  const issuerName = process.env.FIRST_ISSUER_NAME;
  if (issuerName) {
    const tx = await cert.addIssuer(deployer.address, issuerName, process.env.FIRST_ISSUER_WEBSITE || "");
    await tx.wait();
    console.log(`Registered ${deployer.address} as issuer "${issuerName}"`);
  }

  // Seed demo data on a local node so the UI has something to show.
  if (hre.network.name === "localhost" || hre.network.name === "hardhat") {
    const [, , student1, student2] = await hre.ethers.getSigners();
    if (!issuerName) await (await cert.addIssuer(deployer.address, "Demo Academy", "")).wait();
    await (
      await cert.batchIssue(
        [student1.address, student2.address],
        ["Ada Eze", "Tunde Bello"],
        ["Ethereum Developer Bootcamp", "Ethereum Developer Bootcamp"],
        ["", ""],
        0
      )
    ).wait();
    console.log("Seeded 2 demo certificates (IDs 1 and 2)");
  }

  // Hand the address and ABI to the frontend.
  const artifact = await hre.artifacts.readArtifact("CertChain");
  const out = path.join(__dirname, "..", "frontend", "src", "contract.json");
  fs.writeFileSync(
    out,
    JSON.stringify({ address, chainId: Number(chainId), abi: artifact.abi }, null, 2)
  );
  console.log(`Wrote ${path.relative(process.cwd(), out)}`);

  if (hre.network.name === "sepolia") {
    console.log("\nVerify on Etherscan with:");
    console.log(`  npx hardhat verify --network sepolia ${address} ${deployer.address}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
