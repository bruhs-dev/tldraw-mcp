# tldraw-mcp

Model Context Protocol server that renders [tldraw](https://tldraw.com) shapes to PNG/SVG images. Designed for AI agents (Claude, Cursor, etc.) that need to produce architecture diagrams, flowcharts, or any visual that can be expressed as boxes + arrows.

Built as the rendering backend for the [`bruhs`](https://github.com/bryantleft/bruhs) plugin's `/bruhs:doodle` command.

## Install

```sh
# Add to Claude Code globally
claude mcp add --scope user --transport stdio tldraw -- npx -y tldraw-mcp
```

Or for a single project:

```sh
claude mcp add --scope project --transport stdio tldraw -- npx -y tldraw-mcp
```

Verify it's registered:

```sh
claude mcp list
```

## Tools

### `create_diagram`

Render a list of simplified tldraw shapes to a PNG or SVG file.

**Input:**

```ts
{
  shapes: Shape[],          // 1+ shapes (see catalog below)
  format?: "png" | "svg",   // default "png"
  width?: number,           // canvas width, defaults to auto-fit
  height?: number,          // canvas height, defaults to auto-fit
  background?: boolean,     // default true; false = transparent PNG
  padding?: number,         // default 32 px
}
```

**Output:**

```ts
{
  path: string,             // absolute path to the rendered image
  format: "png" | "svg"
}
```

### `tldraw_format_reference`

Returns the supported shape catalog with example values for each field. Call this before `create_diagram` if you're unsure which shape props are valid.

## Shape Catalog

All shapes share `id` (must match `^shape:[a-zA-Z0-9_-]+$`), `x`, `y`, and an optional `parentId`.

| Type | Required props | Notes |
|------|----------------|-------|
| `geo` | `w`, `h`, `props.geo` | Rectangles, ellipses, diamonds, triangles, hexagons, ovals, clouds, stars |
| `frame` | `w`, `h`, `props.name` | Container — children set `parentId` to nest |
| `text` | `props.text` | Free-floating text |
| `note` | `props.text` | Sticky note |
| `arrow` | `props.start.boundShapeId`, `props.end.boundShapeId` | Connector between two shapes |

**Allowed values:**

- **Colors:** `black`, `grey`, `light-violet`, `violet`, `blue`, `light-blue`, `yellow`, `orange`, `green`, `light-green`, `light-red`, `red`, `white`
- **Sizes:** `s`, `m`, `l`, `xl`
- **Fills:** `none`, `semi`, `solid`, `pattern`
- **Dashes:** `draw`, `solid`, `dashed`, `dotted`

## Example

Two boxes inside a frame, connected by an arrow:

```json
{
  "shapes": [
    { "type": "frame", "id": "shape:f1", "x": 0, "y": 0, "w": 600, "h": 200,
      "props": { "name": "API Layer" } },

    { "type": "geo", "id": "shape:a", "x": 50, "y": 70, "w": 160, "h": 60,
      "parentId": "shape:f1",
      "props": { "geo": "rectangle", "text": "handler.ts", "color": "blue", "fill": "solid" } },

    { "type": "geo", "id": "shape:b", "x": 380, "y": 70, "w": 160, "h": 60,
      "parentId": "shape:f1",
      "props": { "geo": "rectangle", "text": "service.ts", "color": "green", "fill": "solid" } },

    { "type": "arrow", "id": "shape:e", "x": 0, "y": 0,
      "props": {
        "color": "grey",
        "start": { "boundShapeId": "shape:a" },
        "end":   { "boundShapeId": "shape:b" }
      } }
  ],
  "format": "png"
}
```

## How it works

1. Receives shape JSON via MCP `create_diagram`.
2. Translates simplified shapes into tldraw store records.
3. Writes a `.tldr` file to a temp directory.
4. Hands it to [`@kitschpatrol/tldraw-cli`](https://github.com/kitschpatrol/tldraw-cli), which spins up a headless Chromium, loads tldraw, and exports the canvas to PNG/SVG.
5. Returns the file path.

All rendering happens locally; no diagram data leaves your machine.

## Development

```sh
pnpm install
pnpm build       # tsup → dist/
pnpm test        # vitest
pnpm typecheck   # tsc --noEmit
pnpm lint        # biome check
pnpm format      # biome format --write
```

Run the dev server against Claude Code by pointing the MCP entry at the local build:

```sh
claude mcp add --scope user --transport stdio tldraw-dev -- node /absolute/path/to/tldraw-mcp/dist/index.js
```

## License

MIT
