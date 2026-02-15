import { useAccount, useConnect, useDisconnect, useChainId } from "wagmi";
import { injected } from "wagmi/connectors";
import { localhostChain, contractAddress } from "./config";
import { useReadContract, useWriteContract, useWatchContractEvent } from "wagmi";
import { dufyNftAbi } from "./abi";
import { formatEther, parseEther, keccak256, toHex, decodeErrorResult } from "viem";
import { useState, useEffect } from "react";


/** Same as contract: fingerprint = keccak256(JSON with name, description, image). */
function computeFingerprintFromMetadata(json: { name?: unknown; description?: unknown; image?: unknown }): `0x${string}` {
  const name = json.name != null ? String(json.name) : "";
  const description = json.description != null ? String(json.description) : "";
  const image = json.image != null ? String(json.image) : "";
  return keccak256(toHex(JSON.stringify({ name, description, image })));
}

/** Map decoded contract error to a French message. */
function formatDecodedError(errorName: string, args: unknown[]): string {
  switch (errorName) {
    case "NotTokenOwner":
      return `Vous n'êtes pas le propriétaire du token #${args[0]?.toString() ?? "?"}.`;
    case "NotListed":
      return `Le token #${args[0]?.toString() ?? "?"} n'est pas en vente.`;
    case "NotSeller":
      return `Vous n'êtes pas le vendeur du token #${args[0]?.toString() ?? "?"}.`;
    case "WrongPrice":
      return `Prix incorrect pour le token #${args[0]?.toString() ?? "?"} (attendu: ${args[1]?.toString() ?? "?"}, reçu: ${args[2]?.toString() ?? "?"}).`;
    case "TransferFailed":
      return "Le transfert d'ETH a échoué.";
    default:
      return `${errorName}${args?.length ? `: ${args.join(", ")}` : ""}`;
  }
}

/** Decode contract revert data into a readable French message. */
function getReadableError(err: unknown): string {
  console.log("getReadableError: ", err);
  if (err == null) return "";
  const e = err as {
    cause?: { data?: unknown; raw?: `0x${string}`; errorName?: string; args?: unknown[] };
    data?: { data?: `0x${string}`; errorName?: string; args?: unknown[] };
    raw?: `0x${string}`;
    shortMessage?: string;
    message?: string;
  };

  // 1) Use already-decoded error (viem ContractFunctionRevertedError.data)
  const decoded = e.data ?? (e.cause as { errorName?: string; args?: unknown[] } | undefined);
  if (decoded?.errorName && Array.isArray(decoded.args)) {
    const msg = formatDecodedError(decoded.errorName, decoded.args);
    if (msg) return msg;
  }

  // 2) Raw revert data: from .raw or .cause.raw or .data.data
  const raw =
    (e as { raw?: `0x${string}` }).raw ??
    (e.cause as { raw?: `0x${string}` } | undefined)?.raw ??
    (e.data as { data?: `0x${string}` } | undefined)?.data ??
    (e.cause as { data?: `0x${string}` } | undefined)?.data;
  if (raw && typeof raw === "string" && raw.startsWith("0x") && raw.length > 10) {
    try {
      const result = decodeErrorResult({
        abi: dufyNftAbi as readonly unknown[] as import("viem").Abi,
        data: raw as `0x${string}`,
      });
      return formatDecodedError(result.errorName, result.args ?? []);
    } catch {
      // decode failed, fall through
    }
  }

  // 3) Friendly fallback when node only returns "Internal error"
  const msg = e.shortMessage ?? (e as { message?: string }).message ?? "";
  if (typeof msg === "string" && msg.includes("Internal error")) {
    return "Le contrat a refusé l'appel. Vérifiez que vous êtes le propriétaire du token pour « Mettre en vente », ou que le token est en vente et que le prix est correct pour « Acheter ».";
  }

  return msg || String(err);
}




function App() {
  const chainId = useChainId();
  const { address, isConnected } = useAccount();
  const { connect, isPending: isConnectPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [mintUri, setMintUri] = useState("");
  const [mintName, setMintName] = useState("");
  const [mintDesc, setMintDesc] = useState("");
  const [mintImage, setMintImage] = useState("");
  const [listPrice, setListPrice] = useState("");
  const [listTokenId, setListTokenId] = useState("");
  const [buyTokenId, setBuyTokenId] = useState("");

  const isLocalhost = chainId === localhostChain.id;
  const hasContract = contractAddress && contractAddress.length === 42;

  const { data: balance } = useReadContract({
    address: hasContract ? contractAddress : undefined,
    abi: dufyNftAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  const { data: owner } = useReadContract({
    address: hasContract ? contractAddress : undefined,
    abi: dufyNftAbi,
    functionName: "owner",
  });

  const isOwner = address && owner && address.toLowerCase() === (owner as string).toLowerCase();

  const { writeContract: mint, isPending: isMintPending, error: mintError } = useWriteContract({
    onError: (error:any) => {
      alert(getReadableError(error));
    },
  });
  const { writeContract: listForSale, isPending: isListPending, error: listError } = useWriteContract();
  const { writeContract: cancelListing, isPending: isCancelPending, error: cancelError } = useWriteContract();
  const { writeContract: buy, isPending: isBuyPending, error: buyError } = useWriteContract();



  useWatchContractEvent({
    address: hasContract ? contractAddress : undefined,
    abi: dufyNftAbi,
    eventName: "Transfer",
    onLogs: () => {},
  });

  useWatchContractEvent({
    address: hasContract ? contractAddress : undefined,
    abi: dufyNftAbi,
    eventName: "Sold",
    onLogs: (logs) => {
      logs.forEach((log) => {
        const args = (log as { args?: { tokenId?: bigint; from?: string; to?: string; price?: bigint } }).args;
        if (!args) return;
        console.log(
          "[Sold]",
          "tokenId:",
          args.tokenId?.toString(),
          "from:",
          args.from,
          "to:",
          args.to,
          "price:",
          args.price != null ? `${formatEther(args.price)} ETH` : ""
        );
      });
    },
  });

  useWatchContractEvent({
    address: hasContract ? contractAddress : undefined,
    abi: dufyNftAbi,
    eventName: "RoyaltyPaid",
    onLogs: (logs) => {
      logs.forEach((log) => {
        const args = (log as { args?: { tokenId?: bigint; receiver?: string; amount?: bigint } }).args;
        if (!args) return;
        console.log(
          "[RoyaltyPaid]",
          "tokenId:",
          args.tokenId?.toString(),
          "receiver:",
          args.receiver,
          "amount:",
          args.amount != null ? `${formatEther(args.amount)} ETH` : ""
        );
      });
    },
  });

  const handleMint = () => {
    if (!hasContract || !mintUri.trim()) return;
    const fingerprint = keccak256(
      toHex(JSON.stringify({ name: mintName, description: mintDesc, image: mintImage }))
    );
    mint({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "mint",
      args: [address!, mintUri.trim(), fingerprint],
      gas: 16000000n,
    });
  };

  const handleList = () => {
    if (!hasContract || listTokenId === "" || listPrice === "") return;
    const tokenId = BigInt(listTokenId);
    const priceWei = parseEther(listPrice);
    listForSale({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "listForSale",
      args: [tokenId, priceWei],
      gas: 16000000n,
    });
  };

  const handleCancelListing = (tokenId: bigint) => {
    if (!hasContract) return;
    cancelListing({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "cancelListing",
      args: [tokenId],
      gas: 16000000n,
    });
  };

  const handleBuy = (tokenId: bigint, priceWei: bigint) => {
    if (!hasContract) return;
    // buy() is payable; wagmi types may not infer value from ABI
    buy({
      address: contractAddress,
      abi: dufyNftAbi,
      functionName: "buy",
      args: [tokenId],
      value: priceWei,
      gas: 16000000n,
    } as never);
  };

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: 24, color: "#1a1a1a" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
        <h1 style={{ margin: 0, fontSize: "1.5rem", color: "#1a1a1a" }}>Dufy NFT</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {chainId !== undefined && (
            <span style={{ fontSize: 14, color: isLocalhost ? "#0d7d0d" : "#c45a00" }}>
              Chain: {chainId} {isLocalhost ? "(Local)" : ""}
            </span>
          )}
          {!isConnected ? (
            <button
              onClick={() => connect({ connector: injected() })}
              disabled={isConnectPending}
              style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #888", background: "#1a1a1a", color: "#fff" }}
            >
              {isConnectPending ? "Connexion…" : "Connecter MetaMask"}
            </button>
          ) : (
            <>
              <span style={{ fontSize: 14, color: "#333" }}>{address?.slice(0, 6)}…{address?.slice(-4)}</span>
              <button
                onClick={() => disconnect()}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #888", background: "#1a1a1a", color: "#fff" }}
              >
                Déconnexion
              </button>
            </>
          )}
        </div>
      </header>

      {!isLocalhost && isConnected && (
        <p style={{ padding: 12, background: "#fff8e6", color: "#5c4a00", border: "1px solid #e6d9a0", borderRadius: 8, marginBottom: 24 }}>
          Passez au réseau Hardhat Local (chainId 31337, RPC http://127.0.0.1:8545) dans MetaMask pour utiliser la dapp.
        </p>
      )}

      {!hasContract && (
        <p style={{ padding: 12, background: "#ffe6e6", color: "#5c2020", border: "1px solid #e6a0a0", borderRadius: 8, marginBottom: 24 }}>
          Définissez VITE_CONTRACT_ADDRESS dans <code>.env</code> avec l’adresse du contrat déployé.
        </p>
      )}

      {isConnected && hasContract && (
        <>
          <p style={{ color: "#333" }}>Votre solde NFT : <strong>{balance !== undefined ? String(balance) : "—"}</strong></p>
          <p style={{ color: "#333", fontSize: 14 }}>
            Propriétaire du contrat (compte déployeur) :{" "}
            <strong>{owner != null ? `${String(owner).slice(0, 6)}…${String(owner).slice(-4)}` : "—"}</strong>
            {owner != null && (
              <span style={{ marginLeft: 8, color: "#666" }} title={String(owner)}>
                ({String(owner)})
              </span>
            )}
          </p>

          {isOwner && (
            <section style={{ marginBottom: 32, padding: 20, background: "#f5f5f5", border: "1px solid #e0e0e0", borderRadius: 12 }}>
              <h2 style={{ marginTop: 0, color: "#1a1a1a" }}>Minter un NFT</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 400 }}>
                <input
                  placeholder="Nom"
                  value={mintName}
                  onChange={(e) => setMintName(e.target.value)}
                  style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a" }}
                />
                <input
                  placeholder="Description"
                  value={mintDesc}
                  onChange={(e) => setMintDesc(e.target.value)}
                  style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a" }}
                />
                <input
                  placeholder="Image URL"
                  value={mintImage}
                  onChange={(e) => setMintImage(e.target.value)}
                  style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a" }}
                />
                <input
                  placeholder="Token URI (ex: https://…)"
                  value={mintUri}
                  onChange={(e) => setMintUri(e.target.value)}
                  style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a" }}
                />
                <button
                  onClick={handleMint}
                  disabled={isMintPending || !mintUri.trim()}
                  style={{ padding: 10, borderRadius: 8, border: "1px solid #2a6b4a", background: "#2a6b4a", color: "#fff" }}
                >
                  {isMintPending ? "Envoi…" : "Minter"}
                </button>
                {mintError && <p style={{ color: "#b52a2a", margin: "8px 0 0 0" }}>{getReadableError(mintError)}</p>}
              </div>
            </section>
          )}

          <section style={{ marginBottom: 32, padding: 20, background: "#f5f5f5", border: "1px solid #e0e0e0", borderRadius: 12 }}>
            <h2 style={{ marginTop: 0, color: "#1a1a1a" }}>Mettre en vente</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                placeholder="Token ID"
                value={listTokenId}
                onChange={(e) => setListTokenId(e.target.value)}
                style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a", width: 100 }}
              />
              <input
                placeholder="Prix (ETH)"
                value={listPrice}
                onChange={(e) => setListPrice(e.target.value)}
                style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a", width: 120 }}
              />
              <button
                onClick={handleList}
                disabled={isListPending}
                style={{ padding: 10, borderRadius: 8, border: "1px solid #2a6b4a", background: "#2a6b4a", color: "#fff" }}
              >
                {isListPending ? "Envoi…" : "Mettre en vente"}
              </button>
            </div>
            {listError && <p style={{ color: "#b52a2a", margin: "8px 0 0 0" }}>{getReadableError(listError)}</p>}
          </section>

          <section style={{ marginBottom: 32, padding: 20, background: "#f5f5f5", border: "1px solid #e0e0e0", borderRadius: 12 }}>
            <h2 style={{ marginTop: 0, color: "#1a1a1a" }}>Acheter</h2>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                placeholder="Token ID"
                value={buyTokenId}
                onChange={(e) => setBuyTokenId(e.target.value)}
                style={{ padding: 8, borderRadius: 6, border: "1px solid #ccc", background: "#fff", color: "#1a1a1a", width: 100 }}
              />
              <button
                onClick={() => {
                  const id = buyTokenId.trim();
                  if (id === "") return;
                  const tokenId = BigInt(id);
                  const price = prompt("Prix en ETH pour ce token ?");
                  if (price) handleBuy(tokenId, parseEther(price));
                }}
                disabled={isBuyPending}
                style={{ padding: 10, borderRadius: 8, border: "1px solid #3a5a2a", background: "#3a5a2a", color: "#fff" }}
              >
                {isBuyPending ? "Envoi…" : "Acheter (saisir prix)"}
              </button>
            </div>
            {buyError && <p style={{ color: "#b52a2a", margin: "8px 0 0 0" }}>{getReadableError(buyError)}</p>}
          </section>
              
          <section style={{ padding: 20, background: "#f5f5f5", border: "1px solid #e0e0e0", borderRadius: 12 }}>
            <h2 style={{ marginTop: 0, color: "#1a1a1a" }}>Liste des tokens</h2>
            {cancelError && <p style={{ color: "#b52a2a", margin: "8px 0 0 0" }}>{getReadableError(cancelError)}</p>}
            <TokenList
              userAddress={address!}
              contractAddress={contractAddress}
              onCancelListing={handleCancelListing}
              onBuy={handleBuy}
              isCancelPending={isCancelPending}
              isBuyPending={isBuyPending}
            />
          </section>
        </>
      )}
    </div>
  );
}

function TokenList({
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

function TokenCard({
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

export default App;
