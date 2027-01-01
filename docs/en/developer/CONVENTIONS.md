# Conventions for uPortal Components

## Overview

Each component in uPortal Components has it's own subproject/folder under the _@uportal_ folder. Those written with Lit 3 are
together in _webcomponents_, which has a [README](../../../webcomponents/README.md) of its own.

## Folder Structure

- Files shared by all sub-projects are at the top level
- _docs_ holds the documentation hosted on github pages
- _@uportal_ holds packages that are each released to npm
- _webcomponents_ holds the components written with Lit 3, and makes one npm package for each

## Code Style

This project follows the [Google JavaScript code style](https://google.github.io/styleguide/jsguide.html).

## Commit Message Style

This project follows the [conventional commit standard](https://conventionalcommits.org/).
