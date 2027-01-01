# Setup uPortal Components Locally

## Prerequisits

1.  [Git][]
2.  [Node.js][] 24, for example with [fnm][] or [mise][] (see below)

## Node.js

_.node-version_ has the version of [Node.js][] for the whole repository. [fnm][] reads it: after its
[shell setup][fnm shell], run this in the root of the project.

```bash
fnm install
fnm use
```

With `--use-on-cd` in the shell setup, fnm switches by itself when you enter the directory.

[mise][] is an alternative. It reads the file only after you turn that on once:

```bash
mise settings add idiomatic_version_file_enable_tools node
mise install
```

## Installation

1.  From a terminal or command line
2.  `git clone https://github.com/uPortal-contrib/uPortal-web-components`
3.  `cd uPortal-web-components`
4.  `npm ci`

## Running a Component Locally

1.  `cd` into component folder
2.  `npm start`

## Testing

1.  From the root of the project
2.  `npm test`

[git]: https://git-scm.com/download
[node.js]: https://nodejs.org/en/download/
[fnm]: https://github.com/Schniz/fnm#readme
[mise]: https://mise.jdx.dev/lang/node.html
[fnm shell]: https://github.com/Schniz/fnm#shell-setup
