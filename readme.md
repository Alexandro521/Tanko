# Tanko

![NPM Downloads](https://img.shields.io/npm/dw/tanko?style=for-the-badge)
![GitHub Repo stars](https://img.shields.io/github/stars/Alexandro521/Tanko?style=for-the-badge)
[![npm version](https://img.shields.io/npm/v/tanko.svg?style=for-the-badge)](https://www.npmjs.com/package/tanko)
![GitHub Issues or Pull Requests](https://img.shields.io/github/issues/Alexandro521/Tanko?style=for-the-badge)
![GitHub Issues or Pull Requests](https://img.shields.io/github/issues-pr/Alexandro521/Tanko?style=for-the-badge)
[![license](https://img.shields.io/npm/l/tanko.svg?style=for-the-badge)](https://github.com/Alexandro521/tanko/LICENSE)
---

Tanko is a CLI tool for reading and downloading manga directly from your terminal.

![yomu preview](https://i.imgur.com/wftXbEC.png)
![yomu preview](https://i.imgur.com/E7hiBhG.jpeg)

## Features

- Download chapters in `PDF`, `ZIP`, `CBZ`, and individual image formats
- Local reading history
- Local reading progress tracking
- Basic integration with Anilist (WIP)
- Reading lists
- CLI
- Support for graphics protocols: `Kitty`, `Sixel`, `iTerm2`, and ASCII rendering
- Available languages:
  - `Spanish`
  - `English`
  - `French` by [Penicilline28](https://github.com/Penicilline28)

### Available sources: 
Starting with version 3.0, providers are no longer included in the installation; you can download them from within the application under `Configuration > Clients > get more providers`.
To view a list of available providers, [click here](https://github.com/Alexandro521/Tanko-providers)

## Install Tanko

### Using pnpm / npm

```bash
pnpm install -g tanko
```

### From source

```bash
# Make sure you have TypeScript and pnpm installed on your system.
# pnpm install -g typescript
git clone https://github.com/Alexandro521/Tanko.git
cd ./Tanko && pnpm install && pnpm run install:dev
```

## Install a Browser

> [!NOTE]
> Some sources require a web browser to scrape manga, but this step is not mandatory; you can use Tanko with sources that do not require a browser.

```bash
#firefox
npx playwright install firefox
#chromium
npx playwright install chromium
#webkit
npx playwright install webkit
#Running the command without arguments will install the default browsers
npx playwright install
```

### Install dependencies required to run the browser

System dependencies can get installed automatically. This is useful for CI environments.

```bash
npx playwright install-deps
```

You can also install the dependencies for a single browser by passing it as an argument:

```bash
npx playwright install-deps chromium
```

It's also possible to combine install-deps with install so that the browsers and OS dependencies are installed with a single command.

```bash
npx playwright install --with-deps chromium
```

See [system requirements](https://playwright.dev/docs/intro#system-requirements) for officially supported operating systems.

[Playwright documentation](https://playwright.dev/docs/browsers)

## Run Tanko

```bash
# installed
tanko
# --*from source*--
#with pnpm
pnpm run dev
#with bun
bun run dev:bun
#from ./dist
pnpm run start
```

> [!NOTE]
> **Download Directory:** Downloaded chapters are currently saved in `$HOME/tanko/downloads/`.
> On Windows, it uses the `USERPROFILE` environment variable if defined. Otherwise, it defaults to the path of the current user's profile directory.

### Recommended Terminals
>
> [!NOTE]
> **Visual Experience:** To enjoy reading manga with real, high-quality images, we highly recommend using a terminal emulator that supports modern image protocols.

For an optimal experience with high-resolution images, use one of the following terminals:

| Emulator    | Supported Image Protocols           | Platforms                      | Download                                                                                   |
| ----------- | ----------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------ |
| **Kitty**   | Kitty Graphics Protocol             | Linux, macOS                   | [Download](https://sw.kovidgoyal.net/kitty/binary/)                                        |
| **WezTerm** | Kitty, iTerm2, Sixel                | Linux, macOS, Windows          | [Download](https://wezterm.org/installation.html)                                          |
| **iTerm2**  | iTerm2 Inline Image Protocol, Sixel | macOS                          | [Download](https://iterm2.com/downloads.html)                                              |
| **Ghostty** | Kitty Graphics Protocol             | Linux, macOS                   | [Download](https://ghostty.org/download)                                                   |
| **Foot**    | Sixel                               | Linux (Wayland)                | [Download](https://codeberg.org/dnkl/foot/releases)                                        |
| **Konsole** | Sixel, iTerm2                       | Linux                          | [Download](https://apps.kde.org/konsole/)                                                  |
| **Xterm**   | Sixel                               | Linux, macOS                   | [Download](https://www.google.com/search?q=https://invisible-island.net/xterm/%23download) |
| **mlterm**  | Sixel, Jtterm                       | Linux, Windows                 | [Download](https://sourceforge.net/projects/mlterm/files/)                                 |
| **Contour** | Sixel                               | Linux, macOS, Windows          | [Download](https://github.com/contour-terminal/contour/releases)                           |
| **Rio**     | Kitty, iTerm2                       | Linux, macOS, Windows, FreeBSD | [Download](https://rioterm.com/docs/install)                                               |

>[!NOTE]
 In standard or basic terminals (such as Windows CMD or the VS Code integrated terminal), images will fallback and render as **ASCII Art**.

## Tanko CLI

Starting with version 3.0, a command-line interface is available.

**commands:**

| name | format | description |
| :--- | :--- | :--- |
| search | `search [options] <search>` | search mangas by name |
| chapter | `chapter [options] <manga id>` | Get a list of chapters using the manga ID |
| help | `help [command]` | display help for command |

**commands options:**

| short | long | description |
| :--- | :--- | :--- |
| `-p` | `--provider <string>` | The manga provider to use, default: `"mangadex"`) |
| `-l` | `--limit <number>` | limit the number of results (default: `9999`) |
| `-s` | `--sort <string>` | order of results (choices: `"asc"`, `"desc"`, default: `"desc"`) |
| `-o` | `--offset <number>` | initial offset in the results list (default: `0`) |
| `-t` | `--lang <string>` | preferred language (default: `"en"`) |
| `-d` | `--download` | download the results |
| `-f` | `--format <string>` | download format (choices: `"pdf"`, `"cbz"`, `"zip"`, `"images"`, default: `"pdf"`) |
| `-x` | `--output <path>` | save path (default: `"~/tanko/downloads/"`) |
| `-h` | `--help` | display help for command |

**use example**

```bash
## searching for "mayonaka heart" using the MangaDex provider and limiting the number of results to 3

~ ❯ tanko search "Mayonaka heart" -p mangadex -l 3

1 | Mayonaka Heart Tune | 0a4bdf95-dc11-4011-937e-7bdc4dd6e786
2 | Mayonaka Heart Tune (Fan Colored) | 1a80f14d-2a12-4f5f-8ce1-e6c4b2e50dbd
3 | Monkey Strip | e40f1f18-efa2-4317-8624-6d78807b8093

# Copy the ID of the first result from the previous search
# the `l` option limits the number of chapters to retrieve to 3
# the `o` option applies an offset of 10 to the results
# the `t` option forces a specific language code (if available)
# the `p` option explicitly defines the provider to be used. These options act as filters for the results. Passing an ID that does not correspond to a specific provider will cause an error.
# The `x` option defines the output path for the downloaded chapters.
# The `f` option specifies the download format.
# the `d` option initializes the download

~ ❯ tanko chapter 0a4bdf95-dc11-4011-937e-7bdc4dd6e786 -l 3 -o 10 -t 'es-la' -p mangadex -x ./download -f cbz -d
title: Mayonaka Heart Tune chapters: 108 
0  |  130  |  Chapter 130: Trapecio De Chocolate 2  |  es-la  |  e242eec6-3414-4bc6-80c7-4b78346c822f
1  |  129  |  Chapter 129: Trapecio De Chocolate 1  |  es-la  |  e4924946-c92c-4093-b371-de95d1a0747d
2  |  128  |  Chapter 128  |  es-la  |  b83388f0-afbe-408d-a1e2-4f805f17b6bc

```

### import history from V2.x.x

Starting with version 3.0, an SQLite database is used to store the reading history; to import the reading history from version 2.x.x, run the following command.

```bash
## --import-history [string]   path to the history json file (default: "./history.json")
tanko --import-history   
# > import successful
```

## Potential issues

- If the terminal scroll stops working when you activate the 'M' (maximized page) mode in the reader, go to `Settings > Reader > alternative buffer` and set it to `false`
