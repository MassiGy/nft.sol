import { useState } from "react";
import { useReadContract } from "wagmi";
import { dufyNftAbi } from "../abi";
import TokenCard from "./TokenCard";

export default function TokenList({
    userAddress,
    contractAddress,
    onCancelListing,
    onBuy,
    isCancelPending,
    isBuyPending,
  }: {
    userAddress: `0x${string}`;
    contractAddress: `0x${string}`;
    onCancelListing: (tokenId: bigint) => void;
    onBuy: (tokenId: bigint, priceWei: bigint) => void;
    isCancelPending: boolean;
    isBuyPending: boolean;
  }) {
    const [tokenIds, setTokenIds] = useState<bigint[]>([]);
    const [nextId, setNextId] = useState(0);
  
    useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "balanceOf",
      args: [userAddress],
    });
  
    const { data: nextTokenId } = useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "nextTokenId",
    });
    
    const loadTokens = () => {
      const mintedTokensCount = Number(nextTokenId ?? 0);
      const ids: bigint[] = [];
      for (let i = 0; i < mintedTokensCount; i++) ids.push(BigInt(i));
      setTokenIds(ids);
      setNextId(Number(nextTokenId));
    };
  
    return (
      <div>
        <button
          onClick={loadTokens}
          style={{ marginBottom: 16, padding: "8px 16px", borderRadius: 8, border: "1px solid #888", background: "#333", color: "#fff" }}
        >
          Charger les tokens
        </button>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          {tokenIds.map((tokenId) => (
            <TokenCard
              key={String(tokenId)}
              tokenId={tokenId}
              contractAddress={contractAddress}
              userAddress={userAddress}
              onCancelListing={onCancelListing}
              onBuy={onBuy}
              isCancelPending={isCancelPending}
              isBuyPending={isBuyPending}
            />
          ))}
        </div>
      </div>
    );
  }
  