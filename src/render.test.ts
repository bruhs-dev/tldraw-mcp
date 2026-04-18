import { existsSync, statSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { createDiagram } from "./render.js";
import { createDiagramInputSchema } from "./types.js";

describe("createDiagram", () => {
	it("renders a two-box diagram to a PNG file", async () => {
		const input = createDiagramInputSchema.parse({
			format: "png",
			shapes: [
				{
					type: "geo",
					id: "shape:a",
					x: 100,
					y: 100,
					w: 160,
					h: 60,
					props: { geo: "rectangle", text: "handler.ts", color: "blue", fill: "solid" },
				},
				{
					type: "geo",
					id: "shape:b",
					x: 400,
					y: 100,
					w: 160,
					h: 60,
					props: { geo: "rectangle", text: "service.ts", color: "green", fill: "solid" },
				},
				{
					type: "arrow",
					id: "shape:e",
					x: 0,
					y: 0,
					props: {
						color: "grey",
						start: { boundShapeId: "shape:a" },
						end: { boundShapeId: "shape:b" },
					},
				},
			],
		});

		const result = await createDiagram(input);

		expect(result.format).toBe("png");
		expect(existsSync(result.path)).toBe(true);
		expect(statSync(result.path).size).toBeGreaterThan(0);
		expect(result.path.endsWith(".png")).toBe(true);
	}, 60_000);

	it("renders frames containing children", async () => {
		const input = createDiagramInputSchema.parse({
			format: "png",
			shapes: [
				{
					type: "frame",
					id: "shape:f1",
					x: 0,
					y: 0,
					w: 400,
					h: 200,
					props: { name: "API" },
				},
				{
					type: "geo",
					id: "shape:f1c",
					x: 30,
					y: 60,
					w: 150,
					h: 60,
					parentId: "shape:f1",
					props: { geo: "rectangle", text: "child", color: "blue", fill: "solid" },
				},
			],
		});

		const result = await createDiagram(input);
		expect(existsSync(result.path)).toBe(true);
		expect(statSync(result.path).size).toBeGreaterThan(0);
	}, 60_000);

	it("renders to SVG when requested", async () => {
		const input = createDiagramInputSchema.parse({
			format: "svg",
			shapes: [
				{
					type: "text",
					id: "shape:t",
					x: 0,
					y: 0,
					props: { text: "hello", color: "black" },
				},
			],
		});

		const result = await createDiagram(input);

		expect(result.format).toBe("svg");
		expect(existsSync(result.path)).toBe(true);
		expect(result.path.endsWith(".svg")).toBe(true);
	}, 60_000);
});

describe("createDiagramInputSchema", () => {
	it("rejects empty shape arrays", () => {
		const result = createDiagramInputSchema.safeParse({ shapes: [] });
		expect(result.success).toBe(false);
	});

	it("rejects malformed shape ids", () => {
		const result = createDiagramInputSchema.safeParse({
			shapes: [
				{
					type: "geo",
					id: "not-a-valid-id",
					x: 0,
					y: 0,
					w: 100,
					h: 100,
					props: { geo: "rectangle", text: "x" },
				},
			],
		});
		expect(result.success).toBe(false);
	});

	it("applies sensible defaults", () => {
		const parsed = createDiagramInputSchema.parse({
			shapes: [
				{
					type: "geo",
					id: "shape:a",
					x: 0,
					y: 0,
					props: { text: "hi" },
				},
			],
		});

		expect(parsed.format).toBe("png");
		expect(parsed.background).toBe(true);
		expect(parsed.padding).toBe(32);
	});
});
