import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	CallToolRequestSchema,
	ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";

import { createDiagram } from "./render.js";
import { createDiagramInputSchema } from "./types.js";

const SERVER_NAME = "tldraw-mcp";
const SERVER_VERSION = "0.1.0";

const server = new Server(
	{ name: SERVER_NAME, version: SERVER_VERSION },
	{ capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, () => ({
	tools: [
		{
			name: "create_diagram",
			description:
				"Render an array of tldraw shapes (geo, frame, text, note, arrow) to a PNG or SVG file. " +
				"Returns the absolute path of the rendered image. Use this to produce architecture diagrams, " +
				"flowcharts, or any visual that can be expressed as boxes + arrows.",
			inputSchema: zodToJsonSchema(createDiagramInputSchema, {
				$refStrategy: "none",
				target: "openApi3",
			}),
		},
		{
			name: "tldraw_format_reference",
			description:
				"Return the supported shape catalog with example values for each field. " +
				"Call this BEFORE create_diagram if you're unsure which shape props are valid.",
			inputSchema: { type: "object", properties: {}, additionalProperties: false },
		},
	],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	switch (request.params.name) {
		case "create_diagram": {
			const parsed = createDiagramInputSchema.safeParse(request.params.arguments ?? {});
			if (!parsed.success) {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Invalid input: ${parsed.error.issues
								.map((i) => `${i.path.join(".")}: ${i.message}`)
								.join("; ")}`,
						},
					],
				};
			}

			try {
				const result = await createDiagram(parsed.data);
				return {
					content: [
						{
							type: "text",
							text: JSON.stringify(result, null, 2),
						},
					],
				};
			} catch (err) {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Render failed: ${err instanceof Error ? err.message : String(err)}`,
						},
					],
				};
			}
		}

		case "tldraw_format_reference":
			return {
				content: [
					{
						type: "text",
						text: FORMAT_REFERENCE,
					},
				],
			};

		default:
			return {
				isError: true,
				content: [{ type: "text", text: `Unknown tool: ${request.params.name}` }],
			};
	}
});

const FORMAT_REFERENCE = `\
Shape catalog (input to create_diagram.shapes):

All shapes share:
  id        — string, must match /^shape:[a-zA-Z0-9_-]+$/
  x, y      — number coordinates (top-left of shape)
  parentId  — optional string, id of containing shape (e.g., a frame)

Colors: black | grey | light-violet | violet | blue | light-blue | yellow |
        orange | green | light-green | light-red | red | white
Sizes:  s | m | l | xl
Fills:  none | semi | solid | pattern
Dashes: draw | solid | dashed | dotted

geo (rectangles, ellipses, polygons):
  type: "geo"
  w, h: number
  props.geo: rectangle | ellipse | diamond | triangle | hexagon | oval | cloud | star
  props.text: string label
  props.color, props.fill, props.size, props.dash

frame (container shape — children use parentId to nest):
  type: "frame"
  w, h: number
  props.name: string label

text (free-floating text):
  type: "text"
  props.text: string (required)
  props.color, props.size

note (sticky note):
  type: "note"
  props.text: string
  props.color, props.size

arrow (connector):
  type: "arrow"
  props.start.boundShapeId: string — id of source shape
  props.end.boundShapeId:   string — id of target shape
  props.text: optional label
  props.color, props.dash, props.size

Example: two boxes connected by an arrow, both inside a frame:

  [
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
  ]
`;

async function main() {
	const transport = new StdioServerTransport();
	await server.connect(transport);
	process.stderr.write(`${SERVER_NAME} v${SERVER_VERSION} ready (stdio)\n`);
}

main().catch((err) => {
	process.stderr.write(`Fatal: ${err instanceof Error ? err.stack : String(err)}\n`);
	process.exit(1);
});
