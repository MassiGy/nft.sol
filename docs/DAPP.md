# Documentation de l’application décentralisée (Dapp)

La dapp permet de se connecter au contrat **DufyNFT** déployé sur le réseau local Hardhat, d’afficher les NFTs (tokenURI, empreinte), de minter (en tant qu’owner), de mettre en vente, d’acheter et d’annuler une vente. Elle vérifie l’empreinte numérique pour chaque token affiché et affiche un retour (OK / invalide / non vérifiable). Les erreurs du contrat sont décodées et affichées en français. Toutes les transactions sont signées via **MetaMask**.

## Prérequis

- Node.js (recommandé : nvm)
- Un nœud Hardhat local (`npm run node` à la racine du projet)
- Le contrat DufyNFT déployé sur ce nœud (`npm run deploy` à la racine)
- MetaMask installé et configuré pour le réseau local

## Configuration du réseau (Hardhat + MetaMask + Dapp)

Pour que tout fonctionne ensemble, **Hardhat**, **MetaMask** et la **dapp (wagmi)** doivent utiliser le même RPC et le même **chainId**.

1. **Lancer le nœud Hardhat** (à la racine du projet) :
   ```bash
   npm run node
   ```
   Le serveur JSON-RPC écoute sur `http://127.0.0.1:8545`. Le chainId utilisé est en général **31337**.

2. **Configurer MetaMask** :
   - Ajouter un réseau personnalisé :
     - **Nom** : Hardhat Local (ou au choix)
     - **URL RPC** : `http://127.0.0.1:8545`
     - **Chain ID** : `31337`
   - Importer un compte de test (clés privées affichées au lancement de `npm run node`) pour disposer d’ETH et interagir.

3. **Configurer la dapp** :
   - La dapp est prévue pour la chaîne avec chainId 31337 et RPC `http://127.0.0.1:8545`. Aucune modification n’est nécessaire si vous utilisez les valeurs par défaut de Hardhat.

4. **Adresse du contrat** :
   - Après `npm run deploy`, noter l’adresse déployée (affichée dans le terminal).
   - Dans le dossier `dapp/`, créer un fichier `.env` à partir de `.env.example` et définir :
     ```
     VITE_CONTRACT_ADDRESS=0x...  # adresse du contrat déployé
     ```

## Lancement de la dapp

Depuis le dossier **dapp** :

```bash
cd dapp
npm install
npm run dev
```

L’interface est accessible sur `http://localhost:5173` (ou le port indiqué par Vite).

## Utilisation de l’interface

- **Connexion** : bouton « Connecter MetaMask ». Vérifier que le réseau sélectionné dans MetaMask est bien Hardhat Local (chainId 31337).
- **Réseau** : l’interface affiche le chainId ; si ce n’est pas le réseau local, un message rappelle de passer sur Hardhat Local.
- **Solde NFT** : affiché pour l’adresse connectée.
- **Minter** (réservé à l’owner du contrat) : formulaire Nom / Description / Image URL / Token URI, puis bouton « Minter ». L’empreinte est calculée côté client à partir du JSON `{ name, description, image }`.
- **Mettre en vente** : saisir le Token ID et le prix en ETH, puis « Mettre en vente ». La transaction transfère le token au contrat (escrow).
- **Acheter** : saisir le Token ID, cliquer sur « Acheter » et indiquer le prix en ETH lorsque demandé. La transaction envoie l’ETH au contrat ; le vendeur et le bénéficiaire des royalties sont payés, puis le token est transféré à l’acheteur.
- **Liste des tokens** : « Charger les tokens » affiche les cartes (token URI, empreinte, propriétaire, statut en vente). Depuis chaque carte, « Annuler la vente » ou « Acheter » selon le cas.

Les états des transactions (pending / confirmé / erreur) sont gérés par wagmi et peuvent apparaître dans l’interface ou dans MetaMask.

## Vérification de l'empreinte numérique

Pour chaque token affiché, la dapp récupère le JSON via le `tokenURI`, recalcule le hash des champs `name`, `description` et `image`, et le compare à l'empreinte stockée on-chain (`getTokenFingerprint`). Le résultat est affiché sur la carte du token :

- **Empreinte OK** : le hash des métadonnées off-chain correspond à la fingerprint on-chain.
- **Empreinte invalide** : les données à l'URL ne correspondent pas (données modifiées ou URL incorrecte).
- **Empreinte : non vérifiable** : impossible de récupérer le JSON (CORS, 404, erreur réseau).

## Annuler la vente

Le bouton « Annuler la vente » apparaît pour les tokens **que vous avez mis en vente** (vous êtes le vendeur), et non pour le « propriétaire » on-chain : lorsqu'un token est en vente, il est détenu par le contrat (escrow), donc le vendeur est identifié via le listing (`listings(tokenId).seller`).

## Messages d'erreur

Les erreurs personnalisées du contrat (NotTokenOwner, NotListed, WrongPrice, NotSeller, TransferFailed) sont décodées côté client et affichées en français sous les formulaires concernés (Minter, Mettre en vente, Acheter, Annuler la vente).

## Flux utilisateur (schéma)

```mermaid
flowchart LR
  A[Connexion MetaMask] --> B{Owner ?}
  B -->|Oui| C[Minter]
  B -->|Non| D[Consulter]
  C --> E[Mettre en vente]
  E --> F[Contrat escrow]
  F --> G[Vendeur : Annuler la vente]
  F --> H[Acheteur : Acheter]
  H --> I[Royalty + vendeur payés]
  D --> J[Charger les tokens]
  J --> K[Vérif. empreinte]
```

## Dépannage


- **« Wrong network »** : s’assurer que MetaMask est sur le réseau avec chainId 31337 et RPC `http://127.0.0.1:8545`.
- **Échec des appels au contrat** : vérifier que `VITE_CONTRACT_ADDRESS` correspond bien à l’adresse du contrat déployé sur le nœud auquel MetaMask est connecté.
- **Pas d’ETH** : utiliser un des comptes fournis par `npm run node` (importer la clé privée dans MetaMask) pour avoir des fonds de test.
