import "@nomicfoundation/hardhat-ethers-chai-matchers";
import { expect } from "chai";
import { network } from "hardhat";

// Plugins (ethers, networkHelpers) are attached at runtime by Hardhat
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { ethers, networkHelpers } = (await network.connect()) as any;

async function deployFixture() {
  const [owner, royaltyReceiver, seller, buyer] = await ethers.getSigners();
  const nft = await ethers.deployContract("DufyNFT", [
    "Dufy Illustrations",
    "DUFY",
    royaltyReceiver.address,
    500n, // 5%
  ]);
  return { nft, owner, royaltyReceiver, seller, buyer };
}

describe("DufyNFT", function () {
  describe("Deployment", function () {
    it("Should set name and symbol", async function () {
      const { nft } = await networkHelpers.loadFixture(deployFixture);
      expect(await nft.name()).to.equal("Dufy Illustrations");
      expect(await nft.symbol()).to.equal("DUFY");
    });

    it("Should set royalty receiver and basis points", async function () {
      const { nft, royaltyReceiver } = await networkHelpers.loadFixture(deployFixture);
      const [receiver, amount] = await nft.royaltyInfo(0, 10000n);
      expect(receiver).to.equal(royaltyReceiver.address);
      expect(amount).to.equal(500n); // 5% of 10000
    });
  });

  describe("Mint", function () {
    it("Should mint only by owner", async function () {
      const { nft, owner, seller } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.keccak256(ethers.toUtf8Bytes("name|desc|image"));
      await nft.mint(seller.address, "https://example.com/1", fp);
      expect(await nft.ownerOf(0n)).to.equal(seller.address);
      expect(await nft.tokenURI(0n)).to.equal("https://example.com/1");
      expect(await nft.tokenFingerprint(0n)).to.equal(fp);
    });

    it("Should reject mint by non-owner", async function () {
      const { nft, seller, buyer } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.keccak256(ethers.toUtf8Bytes("meta"));
      await (expect(
        nft.connect(buyer).mint(seller.address, "https://x.com/1", fp)
      ) as unknown as { to: { be: { revertedWithCustomError: (c: unknown, name: string) => Promise<void> } } }).to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount");
    });

    it("Should store fingerprint", async function () {
      const { nft, owner, seller } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.keccak256(ethers.toUtf8Bytes("a|b|c"));
      await nft.mint(seller.address, "uri", fp);
      expect(await nft.getTokenFingerprint(0n)).to.equal(fp);
    });
  });

  describe("ERC-721", function () {
    it("Should report balanceOf and ownerOf", async function () {
      const { nft, owner, seller } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      expect(await nft.balanceOf(seller.address)).to.equal(1n);
      expect(await nft.ownerOf(0n)).to.equal(seller.address);
    });
  });

  describe("Royalties", function () {
    it("Should return correct royaltyInfo for existing token", async function () {
      const { nft, owner, royaltyReceiver, seller } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      const [receiver, amount] = await nft.royaltyInfo(0n, 1000n);
      expect(receiver).to.equal(royaltyReceiver.address);
      expect(amount).to.equal(50n); // 5% of 1000
    });
  });

  describe("List and buy", function () {
    it("Should list and buy, paying seller and royalty", async function () {
      const { nft, owner, royaltyReceiver, seller, buyer } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);

      await nft.connect(seller).listForSale(0n, 1000n);
      expect(await nft.getListingPrice(0n)).to.equal(1000n);
      expect(await nft.ownerOf(0n)).to.equal(await nft.getAddress());

      const sellerBefore = await ethers.provider.getBalance(seller.address);
      const royaltyBefore = await ethers.provider.getBalance(royaltyReceiver.address);

      await nft.connect(buyer).buy(0n, { value: 1000n });

      expect(await nft.ownerOf(0n)).to.equal(buyer.address);
      expect(await nft.getListingPrice(0n)).to.equal(0n);

      const sellerAfter = await ethers.provider.getBalance(seller.address);
      const royaltyAfter = await ethers.provider.getBalance(royaltyReceiver.address);
      // Seller gets 1000 - 50 = 950 (minus gas)
      expect(sellerAfter - sellerBefore).to.equal(950n);
      expect(royaltyAfter - royaltyBefore).to.equal(50n);
    });

    it("Should reject buy with wrong price", async function () {
      const { nft, seller, buyer } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      await nft.connect(seller).listForSale(0n, 1000n);
      await (expect(
        nft.connect(buyer).buy(0n, { value: 999n })
      ) as unknown as { to: { be: { revertedWithCustomError: (c: unknown, name: string) => Promise<void> } } }).to.be.revertedWithCustomError(nft, "WrongPrice");
    });

    it("Should reject buy when not listed", async function () {
      const { nft, owner, seller, buyer } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      await (expect(
        nft.connect(buyer).buy(0n, { value: 1000n })
      ) as unknown as { to: { be: { revertedWithCustomError: (c: unknown, name: string) => Promise<void> } } }).to.be.revertedWithCustomError(nft, "NotListed");
    });

    it("Should cancel listing", async function () {
      const { nft, seller } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      await nft.connect(seller).listForSale(0n, 1000n);
      expect(await nft.ownerOf(0n)).to.equal(await nft.getAddress());
      await nft.connect(seller).cancelListing(0n);
      expect(await nft.ownerOf(0n)).to.equal(seller.address);
      expect(await nft.getListingPrice(0n)).to.equal(0n);
    });

    it("Should reject listForSale by non-owner of token", async function () {
      const { nft, seller, buyer } = await networkHelpers.loadFixture(deployFixture);
      const fp = ethers.zeroPadBytes("0x00", 32);
      await nft.mint(seller.address, "u", fp as `0x${string}`);
      await (expect(
        nft.connect(buyer).listForSale(0n, 1000n)
      ) as unknown as { to: { be: { revertedWithCustomError: (c: unknown, name: string) => Promise<void> } } }).to.be.revertedWithCustomError(nft, "NotTokenOwner");
    });
  });

  describe("Royalty default", function () {
    it("Should return default royalty for any tokenId (including non-minted)", async function () {
      const { nft, royaltyReceiver } = await networkHelpers.loadFixture(deployFixture);
      const [receiver, amount] = await nft.royaltyInfo(999n, 1000n);
      expect(receiver).to.equal(royaltyReceiver.address);
      expect(amount).to.equal(50n);
    });
  });
});
