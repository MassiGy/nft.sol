import { useState, useEffect } from "react";
import { formatEther } from "viem";
import { useReadContract } from "wagmi";
import { dufyNftAbi } from "../abi";
import computeFingerprintFromMetadata from "../helpers/crypto";


export default function TokenCard({
    tokenId,
    contractAddress,
    userAddress,
    onCancelListing,
    onBuy,
    isCancelPending,
    isBuyPending,
  }: {
    tokenId: bigint;
    contractAddress: `0x${string}`;
    userAddress: `0x${string}`;
    onCancelListing: (tokenId: bigint) => void;
    onBuy: (tokenId: bigint, priceWei: bigint) => void;
    isCancelPending: boolean;
    isBuyPending: boolean;
  }) {
    const { data: owner, error: ownerError } = useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "ownerOf",
      args: [tokenId],
    });
    const { data: listing } = useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "listings",
      args: [tokenId],
    });
    const { data: fingerprint } = useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "getTokenFingerprint",
      args: [tokenId],
    });
    const { data: uri } = useReadContract({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "tokenURI",
      args: [tokenId],
    });
  
    const [fingerprintCheck, setFingerprintCheck] = useState<"ok" | "invalid" | "error" | null>(null);
  
    useEffect(() => {
      if (!uri || typeof uri !== "string" || !uri.trim() || fingerprint === undefined) {
        setFingerprintCheck(null);
        return;
      }
      setFingerprintCheck(null);
      let cancelled = false;
      (async () => {
        try {
          console.log("***");
          console.log("About to fetch off-chain data through the tokenURI...");
          const res = await fetch(uri.trim());
  
          if (!res.ok) {
            console.log("Fetching off-chain data resulted in an error. Aborting...");
            console.log("Error set to: ", await res.text());
            throw new Error(`HTTP ${res.status}`);
          }
  
          console.log("Parsing the fetched off-chain data...");
          const json = (await res.json()).record as { name?: unknown; description?: unknown; image?: unknown };
  
          console.log("Recomputing the off-chain data hash/fingerprint...");
          const computed = computeFingerprintFromMetadata(json);
  
          console.log("Comparing on-chain & off-chain fingerprints...");
          const onChain = String(fingerprint).toLowerCase();
          const match = computed.toLowerCase() === onChain;
          if (!cancelled) setFingerprintCheck(match ? "ok" : "invalid");
  
          console.log("***");
  
        } catch {
          if (!cancelled) setFingerprintCheck("error");
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [uri, fingerprint]);
  
    if (ownerError || owner === undefined) return null;
    const isOwnedByUser = owner && (owner as string).toLowerCase() === userAddress.toLowerCase();
    const isListed = listing && Array.isArray(listing) && (listing as [string, bigint])[1] > 0n;
    const priceWei = listing && Array.isArray(listing) ? (listing as [string, bigint])[1] : 0n;
    const seller = listing && Array.isArray(listing) ? (listing as [string, bigint])[0] : undefined;
    const isSeller = !!seller && String(seller).toLowerCase() === userAddress.toLowerCase();
  
    return (
      <div
        style={{
          padding: 16,
          background: "#fff",
          borderRadius: 12,
          border: "1px solid #ddd",
          minWidth: 220,
          color: "#1a1a1a",
        }}
      >
        <div style={{ fontSize: 12, color: "#555" }}>Token #{String(tokenId)}</div>
        {uri != null && String(uri).length > 0 ? (
          <div style={{ marginTop: 8 }}>
            <a href={String(uri)} target="_blank" rel="noreferrer" style={{ fontSize: 14, color: "#1565c0" }}>
              Métadonnées
            </a>
          </div>
        ) : null}
        {fingerprint != null ? (
          <div style={{ marginTop: 4, fontSize: 11, wordBreak: "break-all", color: "#555" }}>
            Empreinte: {String(fingerprint).slice(0, 18)}…
          </div>
        ) : null}
        {fingerprintCheck === "ok" ? (
          <div style={{ marginTop: 4, fontSize: 12, color: "#0d7d0d", fontWeight: 500 }}>Empreinte vérifié !</div>
        ) : fingerprintCheck === "invalid" ? (
          <div style={{ marginTop: 4, fontSize: 12, color: "#b52a2a", fontWeight: 500 }}>Empreinte invalide !</div>
        ) : fingerprintCheck === "error" ? (
          <div style={{ marginTop: 4, fontSize: 12, color: "#666" }}>Empreinte: non vérifiable.</div>
        ) : fingerprint != null && uri ? (
          <div style={{ marginTop: 4, fontSize: 12, color: "#888" }}>Vérification empreinte…</div>
        ) : null}
        <div style={{ marginTop: 8, fontSize: 12, color: "#333" }}>
          Propriétaire: {owner != null ? `${String(owner).slice(0, 6)}…${String(owner).slice(-4)}` : "—"}
        </div>
        {isListed ? <div style={{ marginTop: 4, color: "#0d7d0d", fontWeight: 500 }}>En vente: {formatEther(priceWei)} ETH</div> : null}
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
          {isSeller && isListed ? (
            <button
              onClick={() => onCancelListing(tokenId)}
              disabled={isCancelPending}
              style={{ padding: 8, borderRadius: 6, border: "1px solid #a44", background: "#c44", color: "#fff", fontSize: 12 }}
            >
              Annuler la vente
            </button>
          ) : null}
          {isOwnedByUser && !isListed ? (
            <span style={{ fontSize: 12, color: "#555" }}>Vous possédez ce token. Mettez-le en vente ci‑dessus.</span>
          ) : null}
          {!isOwnedByUser && isListed ? (
            <button
              onClick={() => onBuy(tokenId, priceWei)}
              disabled={isBuyPending}
              style={{ padding: 8, borderRadius: 6, border: "1px solid #2a5a2a", background: "#2a5a2a", color: "#fff", fontSize: 12 }}
            >
              Acheter ({formatEther(priceWei)} ETH)
            </button>
          ) : null}
        </div>
      </div>
    );
  }

