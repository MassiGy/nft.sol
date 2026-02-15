# Documentation du Smart Contract DufyNFT

## Objectif

Le contrat **DufyNFT** permet de créer et vendre des NFT représentant des illustrations dans le style de Raoul Dufy. Chaque œuvre est unique et authentifiée par une **empreinte numérique** (hash des métadonnées) enregistrée on-chain. Un **système de royalties** (EIP-2981) garantit qu’une commission est versée à l’artiste ou à ses ayants droit à chaque vente ou revente. Les ventes et reventes peuvent s’effectuer directement via le contrat (mise en vente et achat en ETH).

## Rôles

- **Owner** : adresse qui a déployé le contrat. Seul l’owner peut appeler `mint`.
- **Bénéficiaire des royalties** : adresse passée au constructeur (`royaltyReceiver_`). Elle reçoit un pourcentage (en basis points) du prix à chaque appel à `buy`.

## Fonctions principales

### Mint

- **`mint(address to, string uri, bytes32 fingerprint)`** (réservée à l’owner)  
  Crée un nouveau token et l’attribue à `to`, avec l’URI de métadonnées `uri` et l’empreinte `fingerprint`. L’empreinte doit être le hash (par ex. `keccak256`) des métadonnées JSON utilisées pour ce token (voir format ci‑dessous).

### Ventes on-chain

- **`listForSale(uint256 tokenId, uint256 priceInWei)`**  
  Le propriétaire du token le met en vente au prix `priceInWei` (en wei). Le token est transféré en escrow au contrat.

- **`cancelListing(uint256 tokenId)`**  
  Le vendeur (celui qui a listé) annule la vente et récupère son token.

- **`buy(uint256 tokenId)`** (payable)  
  L’acheteur envoie exactement le prix listé en ETH. Le contrat envoie (prix − royalty) au vendeur, la royalty au bénéficiaire EIP-2981, puis transfère le NFT à l’acheteur.

### Lecture

- **`royaltyInfo(uint256 tokenId, uint256 salePrice)`**  
  Retourne `(receiver, royaltyAmount)` pour un prix de vente donné (EIP-2981). Utilisé par le contrat dans `buy` et par les marketplaces.

- **`getTokenFingerprint(uint256 tokenId)`**  
  Retourne l’empreinte numérique enregistrée pour le token.

- **`getListingPrice(uint256 tokenId)`**  
  Retourne le prix de vente actuel (0 si le token n’est pas en vente).

## Format de l’empreinte numérique

L’empreinte est un **hash des métadonnées JSON** du token. Pour ce projet, le JSON contient au minimum les champs :

- **`name`** (string)  
- **`description`** (string)  
- **`image`** (string, URL de l’image)

Algorithme recommandé : construire l’objet JSON (par ex. `{ "name": "...", "description": "...", "image": "..." }`), le sérialiser en chaîne, puis calculer son hash avec **keccak256** (ou équivalent). Ce hash est passé en `fingerprint` à `mint` et stocké on-chain. Il permet de vérifier côté client que les métadonnées n’ont pas été altérées.

Exemple (hors chaîne) :  
`fingerprint = keccak256(JSON.stringify({ name, description, image }))`

## Royalties (EIP-2981)

- Les royalties sont définies **globalement** au déploiement via `royaltyBasisPoints_` (ex. 500 = 5 %).
- Le dénominateur est 10000 (basis points).  
  `royaltyAmount = (salePrice * royaltyBasisPoints) / 10000`
- À chaque `buy`, le contrat calcule cette part et la verse au `royaltyReceiver` ; le reste est envoyé au vendeur.

## Lecture (suite)

- **`nextTokenId()`**  
  Retourne le prochain tokenId qui sera attribué (égal au nombre de tokens déjà mintés). Utile pour la dapp pour ne charger que les tokens existants.

## Événements

- `ListedForSale(tokenId, seller, price)`  
- `ListingCancelled(tokenId)`  
- `Sold(tokenId, from, to, price)`  
- `RoyaltyPaid(tokenId, receiver, amount)` — émis à chaque `buy` lorsque une royalty est versée.
- `Minted(tokenId, to, uri, fingerprint)`

## Erreurs personnalisées

- `NotListed(tokenId)` : achat ou annulation pour un token non listé.
- `WrongPrice(tokenId, expected, sent)` : montant envoyé à `buy` différent du prix listé (ou `listForSale` avec prix 0).
- `NotSeller(tokenId)` : annulation par quelqu’un d’autre que le vendeur.
- `NotTokenOwner(tokenId)` : mise en vente par quelqu’un d’autre que le propriétaire du token.
- `TransferFailed()` : échec du transfert ETH (vendeur ou bénéficiaire des royalties).

## Cycle de vie d'un token (schéma)

```mermaid
flowchart TB
  Start([*]) --> Minté
  Minté -->|listForSale owner| EnVente
  EnVente -->|cancelListing seller| Minté
  EnVente -->|buy buyer| Minté
```

- **Minté** : NFT détenu par un compte.
- **En vente** : NFT détenu par le contrat (escrow).
