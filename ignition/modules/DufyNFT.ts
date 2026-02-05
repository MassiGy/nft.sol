import  {buildModule} from "@nomicfoundation/hardhat-ignition/modules";



module.exports = buildModule("DufyNFTModule", (m) => {
  const name = m.getParameter("name", "Dufy Illustrations");
  const symbol = m.getParameter("symbol", "DUFY");
  const royaltyReceiver = m.getParameter(
    "royaltyReceiver",
    "0x70997970c51812dc3a010c7d01b50e0d17dc79c8" // second account from hardhat local network
  );
  const royaltyBasisPoints = m.getParameter("royaltyBasisPoints", 5000n);

  const dufyNFT = m.contract("DufyNFT", [
    name,
    symbol,
    royaltyReceiver,
    royaltyBasisPoints,
  ]);

  return { dufyNFT };
});
