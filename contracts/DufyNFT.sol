// SPDX-License-Identifier: GPL-3.0
pragma solidity ^0.8.20;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC721Royalty} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Royalty.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DufyNFT
 * @dev NFT contract for Dufy-style illustrations: ERC-721 with per-token fingerprint (hash of JSON metadata: name, description, image),
 *      EIP-2981 royalties, and on-chain listing/buy with royalty payout on each sale.
 */
contract DufyNFT is ERC721, ERC721URIStorage, ERC721Royalty, Ownable, ReentrancyGuard {
    /// @dev Fingerprint = hash of metadata JSON (at least name, description, image). Stored on-chain for authenticity.
    mapping(uint256 tokenId => bytes32) public tokenFingerprint;

    struct Listing {
        address seller;
        uint256 price;
    }
    mapping(uint256 tokenId => Listing) public listings;

    uint256 private _nextTokenId;

    event ListedForSale(uint256 indexed tokenId, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed tokenId);
    event Sold(uint256 indexed tokenId, address indexed from, address indexed to, uint256 price);
    event Minted(uint256 indexed tokenId, address indexed to, string uri, bytes32 fingerprint);
    event RoyaltyPaid(uint256 indexed tokenId, address indexed receiver, uint256 amount);

    error NotListed(uint256 tokenId);
    error WrongPrice(uint256 tokenId, uint256 expected, uint256 sent);
    error NotSeller(uint256 tokenId);
    error NotTokenOwner(uint256 tokenId);
    error TransferFailed();

    /**
     * @param name_ Collection name (e.g. "Dufy Illustrations")
     * @param symbol_ Token symbol (e.g. "DUFY")
     * @param royaltyReceiver_ Address receiving royalties on each sale (e.g. artist or heirs)
     * @param royaltyBasisPoints_ Royalty in basis points (e.g. 500 = 5%)
     */
    constructor(
        string memory name_,
        string memory symbol_,
        address royaltyReceiver_,
        uint96 royaltyBasisPoints_
    ) ERC721(name_, symbol_) Ownable(msg.sender) {
        _setDefaultRoyalty(royaltyReceiver_, royaltyBasisPoints_);
    }

    /**
     * @notice Mints a new NFT with tokenURI and fingerprint (hash of metadata JSON: name, description, image).
     * @dev Only callable by the contract owner. Fingerprint should be keccak256(JSON.stringify({ name, description, image })).
     * @param to Recipient address
     * @param uri URI for token metadata (e.g. IPFS or HTTP)
     * @param fingerprint keccak256 hash of the metadata JSON used for authenticity verification
     */
    function mint(address to, string calldata uri, bytes32 fingerprint) external onlyOwner {
        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);
        tokenFingerprint[tokenId] = fingerprint;
        emit Minted(tokenId, to, uri, fingerprint);
    }

    /**
     * @notice Puts the token in escrow and lists it for sale.
     * @dev Caller must be the token owner. Token is transferred to this contract until sold or listing is cancelled.
     */
    function listForSale(uint256 tokenId, uint256 priceInWei) external {
        if (ownerOf(tokenId) != msg.sender) revert NotTokenOwner(tokenId);
        if (priceInWei == 0) revert WrongPrice(tokenId, 0, 0);
        listings[tokenId] = Listing(msg.sender, priceInWei);
        emit ListedForSale(tokenId, msg.sender, priceInWei);
        transferFrom(msg.sender, address(this), tokenId);
    }

    /**
     * @notice Cancels listing and returns the token to the seller.
     * @dev Callable only by the address that listed the token.
     */
    function cancelListing(uint256 tokenId) external {
        Listing memory l = listings[tokenId];
        if (l.seller == address(0)) revert NotListed(tokenId);
        if (l.seller != msg.sender) revert NotSeller(tokenId);
        delete listings[tokenId];
        emit ListingCancelled(tokenId);
        address previousOwner = _update(msg.sender, tokenId, address(0));
        (previousOwner);
    }

    /**
     * @notice Buys the listed token. Sends (price - royalty) to seller and royalty to royalty receiver, then transfers NFT to buyer.
     * @dev msg.value must equal the listed price. Royalty is computed via EIP-2981 royaltyInfo. Uses CEI and nonReentrant to prevent reentrancy.
     */
    function buy(uint256 tokenId) external payable nonReentrant {
        Listing memory l = listings[tokenId];
        if (l.seller == address(0)) revert NotListed(tokenId);
        if (msg.value != l.price) revert WrongPrice(tokenId, l.price, msg.value);

        address seller = l.seller;
        delete listings[tokenId];

        (address royaltyReceiver, uint256 royaltyAmount) = royaltyInfo(tokenId, l.price);
        uint256 toSeller = l.price - royaltyAmount;

        // CEI: update state (transfer NFT) before external calls; nonReentrant prevents re-entry
        _update(msg.sender, tokenId, address(0));
        emit Sold(tokenId, seller, msg.sender, l.price);

        if (toSeller > 0) {
            bool okSeller;
            // wake-disable-next-line reentrancy
            (okSeller,) = payable(seller).call{value: toSeller}("");
            if (!okSeller) revert TransferFailed();
        }
        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            bool okRoyalty;
            // wake-disable-next-line reentrancy
            (okRoyalty,) = payable(royaltyReceiver).call{value: royaltyAmount}("");
            if (!okRoyalty) revert TransferFailed();
            emit RoyaltyPaid(tokenId, royaltyReceiver, royaltyAmount);
        }
    }

    /// @dev Returns the fingerprint for a token (hash of metadata JSON: name, description, image).
    function getTokenFingerprint(uint256 tokenId) external view returns (bytes32) {
        _requireOwned(tokenId);
        return tokenFingerprint[tokenId];
    }

    /// @dev Returns listing price for a token (0 if not listed).
    function getListingPrice(uint256 tokenId) external view returns (uint256) {
        return listings[tokenId].price;
    }

    /// @dev Returns the next token ID that will be assigned (equals the number of minted tokens).
    function nextTokenId() external view returns (uint256) {
        return _nextTokenId;
    }

    function _baseURI() internal pure override returns (string memory) {
        return "";
    }

    function tokenURI(uint256 tokenId) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721URIStorage, ERC721Royalty) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
