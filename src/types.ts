import { z } from "zod";

/**
 * Simplified shape input. The MCP accepts these and translates them to
 * tldraw shape records before rendering. This keeps the contract small and
 * forgiving for callers that don't know the full tldraw schema.
 */

export const colorSchema = z
	.enum([
		"black",
		"grey",
		"light-violet",
		"violet",
		"blue",
		"light-blue",
		"yellow",
		"orange",
		"green",
		"light-green",
		"light-red",
		"red",
		"white",
	])
	.default("black");

export const sizeSchema = z.enum(["s", "m", "l", "xl"]).default("m");
export const fillSchema = z.enum(["none", "semi", "solid", "pattern"]).default("none");
export const dashSchema = z.enum(["draw", "solid", "dashed", "dotted"]).default("solid");

const baseShape = z.object({
	id: z
		.string()
		.regex(/^shape:[a-zA-Z0-9_-]+$/, "id must look like 'shape:my-id'")
		.describe("Stable identifier prefixed with 'shape:'."),
	x: z.number().default(0),
	y: z.number().default(0),
	parentId: z
		.string()
		.optional()
		.describe("Parent shape id (e.g., a frame containing this shape)."),
});

export const geoShape = baseShape.extend({
	type: z.literal("geo"),
	w: z.number().default(120),
	h: z.number().default(60),
	props: z
		.object({
			geo: z
				.enum([
					"rectangle",
					"ellipse",
					"diamond",
					"triangle",
					"hexagon",
					"oval",
					"cloud",
					"star",
				])
				.default("rectangle"),
			text: z.string().default(""),
			color: colorSchema,
			fill: fillSchema,
			size: sizeSchema,
			dash: dashSchema,
		})
		.default({}),
});

export const frameShape = baseShape.extend({
	type: z.literal("frame"),
	w: z.number().default(400),
	h: z.number().default(300),
	props: z
		.object({
			name: z.string().default(""),
		})
		.default({}),
});

export const textShape = baseShape.extend({
	type: z.literal("text"),
	props: z
		.object({
			text: z.string(),
			color: colorSchema,
			size: sizeSchema,
		})
		.default({ text: "" }),
});

export const noteShape = baseShape.extend({
	type: z.literal("note"),
	props: z
		.object({
			text: z.string().default(""),
			color: colorSchema,
			size: sizeSchema,
		})
		.default({}),
});

const arrowEnd = z
	.object({
		boundShapeId: z.string().describe("Id of the shape this arrow end is bound to."),
	})
	.describe("An arrow endpoint bound to another shape by id.");

export const arrowShape = baseShape.extend({
	type: z.literal("arrow"),
	props: z
		.object({
			color: colorSchema,
			dash: dashSchema,
			size: sizeSchema,
			text: z.string().default(""),
			start: arrowEnd,
			end: arrowEnd,
		})
		.describe("start and end describe which shapes this arrow connects."),
});

export const shapeSchema = z.discriminatedUnion("type", [
	geoShape,
	frameShape,
	textShape,
	noteShape,
	arrowShape,
]);

export type Shape = z.infer<typeof shapeSchema>;

export const createDiagramInputSchema = z.object({
	shapes: z
		.array(shapeSchema)
		.min(1, "At least one shape is required.")
		.describe("Array of simplified tldraw shapes."),
	format: z.enum(["png", "svg"]).default("png").describe("Output image format."),
	width: z.number().int().positive().optional().describe("Canvas width in px (default: auto-fit)."),
	height: z
		.number()
		.int()
		.positive()
		.optional()
		.describe("Canvas height in px (default: auto-fit)."),
	background: z
		.boolean()
		.default(true)
		.describe("Render with the canvas background. Set false for transparent PNG."),
	padding: z.number().int().min(0).default(32).describe("Padding around shapes in px."),
});

export type CreateDiagramInput = z.infer<typeof createDiagramInputSchema>;

export type CreateDiagramOutput = {
	path: string;
	format: "png" | "svg";
};
