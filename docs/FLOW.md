# Flux du projet NFT Dufy

Ce document décrit les flux principaux du projet à l'aide de diagrammes Mermaid : mise en place (setup), cycle de vente, et vérification de l'empreinte numérique.

## 1. Mise en place (setup)

Séquence pour démarrer le backend, déployer le contrat et lancer la dapp.

```mermaid
sequenceDiagram
  participant Dev as Développeur
  participant Hardhat as Hardhat (compile, test, node)
  participant RPC as Nœud RPC (127.0.0.1:8545)
  participant Deploy as Ignition deploy
  participant Dapp as Dapp (Vite)
  participant MM as MetaMask

  Dev->>Hardhat: npm run compile
  Hardhat-->>Dev: Contrats compilés
  Dev->>Hardhat: npm test
  Hardhat-->>Dev: Tests OK
  Dev->>Hardhat: npm run node
  Hardhat->>RPC: Démarre nœud local (chainId 31337)
  Dev->>Deploy: npm run deploy (réseau localhost)
  Deploy->>RPC: Déploie DufyNFT
  RPC-->>Deploy: Adresse du contrat
  Deploy-->>Dev: Affiche adresse
  Dev->>Dev: Copie adresse dans dapp/.env (VITE_CONTRACT_ADDRESS)
  Dev->>Dapp: cd dapp && npm run dev
  Dapp-->>Dev: http://localhost:5173
  Dev->>MM: Configure réseau (RPC, chainId 31337)
  Dev->>MM: Importe comptes Hardhat (clés privées)
  Dev->>Dapp: Ouvre la dapp dans le navigateur
  Dapp->>MM: Connecter MetaMask
  MM-->>Dapp: Adresse connectée
  Dapp->>RPC: Lecture contrat (owner, balance, etc.)
```

## 2. Cycle de vente (mint → list → buy)

Flux d'une vente complète : le propriétaire du contrat mint un NFT, le met en vente, un acheteur paie ; le contrat verse le vendeur et les royalties.

```mermaid
sequenceDiagram
  participant Owner as Owner (Account#0)
  participant Contrat as Contrat DufyNFT
  participant Buyer as Acheteur
  participant RoyaltyR as Bénéficiaire royalties

  Owner->>Contrat: mint(to, tokenURI, fingerprint)
  Contrat->>Contrat: _nextTokenId++, _safeMint, _setTokenURI, tokenFingerprint[id]
  Contrat-->>Owner: Token créé (id 0)

  Owner->>Contrat: listForSale(0, priceWei)
  Contrat->>Contrat: listings[0] = (owner, price)
  Contrat->>Contrat: transferFrom(owner, contrat, 0)
  Contrat-->>Owner: ListedForSale(0, owner, price)
  Note over Contrat: NFT détenu par le contrat (escrow)

  Buyer->>Contrat: buy(0) + value = priceWei
  Contrat->>Contrat: royaltyInfo(0, price) → (receiver, royaltyAmount)
  Contrat->>Contrat: toSeller = price - royaltyAmount
  Contrat->>Contrat: _update(buyer, 0, 0) — NFT → buyer
  Contrat->>Contrat: delete listings[0]
  Contrat->>Owner: call{value: toSeller} (vendeur)
  Contrat->>RoyaltyR: call{value: royaltyAmount}
  Contrat->>Contrat: emit Sold, emit RoyaltyPaid
  Contrat-->>Buyer: NFT transféré, vendeur et royalty payés
```

## 3. Annulation de vente

Le vendeur peut retirer son token de la vente avant qu'un acheteur ne l'achète.

```mermaid
sequenceDiagram
  participant Seller as Vendeur
  participant Contrat as Contrat DufyNFT

  Note over Contrat: Token déjà en vente (listings[id] = (seller, price), NFT au contrat)
  Seller->>Contrat: cancelListing(tokenId)
  Contrat->>Contrat: Vérifie msg.sender == listings[id].seller
  Contrat->>Contrat: delete listings[id]
  Contrat->>Contrat: _update(seller, tokenId, 0) — NFT retour au vendeur
  Contrat-->>Seller: ListingCancelled(tokenId), NFT récupéré
```

## 4. Vérification de l'empreinte (dapp)

Pour chaque token affiché, la dapp vérifie que les métadonnées off-chain correspondent à l'empreinte on-chain.

```mermaid
flowchart LR
  A["tokenURI + getTokenFingerprint"] --> B["fetch(tokenURI)"]
  B --> C{"JSON récupéré ?"}
  C -->|Non| D["Empreinte : non vérifiable"]
  C -->|Oui| E["Extraire name, description, image"]
  E --> F["keccak256 toHex JSON.stringify"]
  F --> G{"Hash = fingerprint ?"}
  G -->|Oui| H["Empreinte OK"]
  G -->|Non| I["Empreinte invalide"]
```

## 5. Vue d'ensemble des acteurs et des états

```mermaid
flowchart TB
  subgraph Acteurs
    Owner[Owner contrat]
    User[Utilisateur / Vendeur]
    Buyer[Acheteur]
    Contract[Contrat DufyNFT]
  end

  subgraph États_token
    Minté[Minté : détenu par un compte]
    EnVente[En vente : détenu par le contrat]
  end

  Owner -->|mint| Minté
  User -->|listForSale| EnVente
  EnVente -->|cancelListing par vendeur| Minté
  Buyer -->|buy + ETH| EnVente
  EnVente -->|buy| Minté
  Contract -->|escrow| EnVente
```
