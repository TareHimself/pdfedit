# PDF Editor

A local PDF editor for desktop (Electron) and the web. Your files never leave your machine.

- Add text, images and fillable form fields
- Fill existing forms
- Insert, reorder and delete pages
- Build a PDF from several PDFs and images
- Print, with draft autosave on desktop

Editing text already in a PDF, XFA forms and scripted forms are not supported.

## Development

Requires Node 22.12 or later and the pnpm version in `package.json`.

```sh
pnpm install
pnpm dev        # desktop
pnpm dev:web    # web
```

| Command | What it does |
|---|---|
| `pnpm typecheck` | Type checks everything |
| `pnpm test` | Runs the unit tests |
| `pnpm e2e` | Builds and tests web and desktop (run `pnpm exec playwright install chromium` first) |
| `pnpm build` | Builds desktop and web into `out/` |
| `pnpm dist:win` | Builds the Windows installer into `release/` |

To run the desktop e2e tests against the packaged app, set `PDFEDIT_E2E_EXECUTABLE` to `release/win-unpacked/PDF Editor.exe`.

The desktop system font test needs Arial.

## License

The code is under the [MIT License](LICENSE). The bundled Inter and Noto Sans fonts are under the SIL Open Font
License 1.1: see [Inter](src/renderer/src/features/fonts/files/OFL-Inter.txt) and
[Noto Sans](src/renderer/src/features/fonts/files/OFL-NotoSans.txt). Other dependencies keep their own licenses.
