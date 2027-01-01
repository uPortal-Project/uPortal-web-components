# Configurez les composants de uPortal localement

## Prérequis

1.  [Git][]
2.  [Node.js][] 24, par exemple avec [fnm][] ou [mise][] (voir ci-dessous)

## Node.js

_.node-version_ contient la version de [Node.js][] pour tout le dépôt. [fnm][] lit ce fichier : après la
[configuration du shell][fnm shell], exécutez ceci à la racine du projet.

```bash
fnm install
fnm use
```

Avec `--use-on-cd` dans la configuration du shell, fnm change de version quand vous entrez dans le répertoire.

[mise][] est une alternative. Il ne lit le fichier qu'après avoir été configuré une fois :

```bash
mise settings add idiomatic_version_file_enable_tools node
mise install
```

## Installation

1.  Depuis un terminal ou une ligne de commande
2.  `git clone https://github.com/uPortal-contrib/uPortal-web-components`
3.  cd uPortal-web-composants
4.  `npm ci`

## Exécution locale d'un composant

1.  `cd` dans le dossier des composants
2.  `npm start`

## Tests

1.  De la racine du projet
2.  `npm test`

[git]: https://git-scm.com/download
[node.js]: https://nodejs.org/en/download/
[fnm]: https://github.com/Schniz/fnm#readme
[mise]: https://mise.jdx.dev/lang/node.html
[fnm shell]: https://github.com/Schniz/fnm#shell-setup
