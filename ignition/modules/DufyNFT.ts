import  {buildModule} from "@nomicfoundation/hardhat-ignition/modules";



module.exports = buildModule("DufyNFTModule", (m) => {
  const name = m.getParameter("name", "Dufy Illustrations");
  const symbol = m.getParameter("symbol", "DUFY");
  const royaltyReceiver = m.getParameter(
    "royaltyReceiver",
    "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
  );
  const royaltyBasisPoints = m.getParameter("royaltyBasisPoints", 500n);

  const dufyNFT = m.contract("DufyNFT", [
    name,
    symbol,
    royaltyReceiver,
    royaltyBasisPoints,
  ]);

  return { dufyNFT };
});
