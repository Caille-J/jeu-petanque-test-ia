# Pétanque — jeu navigateur

Petit jeu de pétanque jouable à la souris, déployé comme Mistral App (module FastAPI servant une page 100 % statique).

## Jouer

**En ligne : https://caille-j.github.io/jeu-petanque-test-ia/**

- **Visez** avec la souris, **maintenez le clic gauche** pour charger la puissance, **relâchez** pour lancer.
- **Pointer** (placement près du cochonnet) ou **Tirer** (déloger l'adversaire) : boutons en haut à droite ou clic droit.
- **Mode solo** : vous contre l'IA (3 boules chacun). **Mode à quatre** : 2 contre 2, chacun son tour sur la même souris (3 boules par joueur).
- **4 terrains** : boulodrome (plat, lisse), place du village (dalles, légère pente), camping (herbe, bossu), coin des pins (rapide, forte pente latérale).
- Une équipe marque en fin de mène autant de points qu'elle a de boules mieux placées que la meilleure boule adverse. **Première équipe à 13 points.**

## Développement

```bash
mistral apps install   # dépendances
mistral dev            # stack locale
mistral deploy         # build + déploiement production
```

Structure : scaffold Mistral Apps (`mistral init --caps fastapi,apps`), le jeu vit dans `apps/api/src/api/static/` et est servi à la racine par `apps/api/src/api/main.py`.

## Tests

```bash
node test.js    # physique, collisions, score (harnais Node)
node smoke.js   # partie complète simulée (DOM simulé)
SMOKE_MODE=quad node smoke.js
```
