import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { tldrawToImage } from "@kitschpatrol/tldraw-cli";
import {
	createTLStore,
	defaultBindingUtils,
	defaultShapeUtils,
	type TLRecord,
	toRichText,
} from "tldraw";

import type { CreateDiagramInput, CreateDiagramOutput, Shape } from "./types.js";

/**
 * Render a set of simplified shapes to an image file.
 *
 * Pipeline:
 *   1. Build a tldraw TLStore in-memory (Node-compatible — no DOM needed for the store).
 *   2. Translate simplified shapes into store records (and arrow bindings).
 *   3. Serialize the store to a `.tldr` file in a temp directory.
 *   4. Hand it to tldraw-cli, which spins up a headless browser and exports
 *      the canvas to PNG/SVG.
 *
 * Using the tldraw library to construct records keeps the schema metadata
 * in lock-step with whatever tldraw version the renderer expects.
 */
export async function createDiagram(input: CreateDiagramInput): Promise<CreateDiagramOutput> {
	const workDir = join(tmpdir(), "tldraw-mcp", randomUUID());
	await mkdir(workDir, { recursive: true });

	const tldrPath = join(workDir, "diagram.tldr");
	const tldrDocument = buildTldrDocument(input.shapes);
	await writeFile(tldrPath, JSON.stringify(tldrDocument), "utf8");

	const outputs = await tldrawToImage(tldrPath, {
		format: input.format,
		output: workDir,
		transparent: !input.background,
		padding: input.padding,
		...(input.width !== undefined ? { width: input.width } : {}),
		...(input.height !== undefined ? { height: input.height } : {}),
	});

	const path = Array.isArray(outputs) ? outputs[0] : outputs;
	if (typeof path !== "string") {
		throw new Error("tldraw-cli did not return an output path");
	}

	return { path, format: input.format };
}

const PAGE_ID = "page:page";

function buildTldrDocument(shapes: Shape[]) {
	const store = createTLStore({
		shapeUtils: defaultShapeUtils,
		bindingUtils: defaultBindingUtils,
	});

	const records = buildShapeAndBindingRecords(shapes);
	store.put(records as unknown as TLRecord[]);

	return {
		tldrawFileFormatVersion: 1,
		schema: store.schema.serialize(),
		records: store.allRecords(),
	};
}

/**
 * Build the records array from simplified shapes:
 *   - geo / frame / text / note → tldraw shape records
 *   - arrow → an arrow shape record + two binding records (start, end)
 *
 * The order of record insertion matters: bound shapes must exist before the
 * arrow that references them. We insert non-arrow shapes first, then arrows
 * and their bindings.
 */
function buildShapeAndBindingRecords(shapes: Shape[]): Record<string, unknown>[] {
	const records: Record<string, unknown>[] = [];

	let nextIndexCounter = 0;
	const nextIndex = () => `a${(++nextIndexCounter).toString(36)}`;

	// Non-arrow shapes first
	for (const shape of shapes) {
		if (shape.type === "arrow") continue;
		records.push(toShapeRecord(shape, nextIndex()));
	}

	// Then arrows + their bindings
	for (const shape of shapes) {
		if (shape.type !== "arrow") continue;
		const arrowRecord = toArrowRecord(shape, nextIndex());
		records.push(arrowRecord);

		const arrowId = arrowRecord.id as string;
		records.push(toBindingRecord(arrowId, shape.props.start.boundShapeId, "start"));
		records.push(toBindingRecord(arrowId, shape.props.end.boundShapeId, "end"));
	}

	return records;
}

function toShapeRecord(
	shape: Exclude<Shape, { type: "arrow" }>,
	index: string,
): Record<string, unknown> {
	const base = {
		id: shape.id,
		typeName: "shape",
		x: shape.x,
		y: shape.y,
		rotation: 0,
		index,
		parentId: shape.parentId ?? PAGE_ID,
		isLocked: false,
		opacity: 1,
		meta: {},
	};

	switch (shape.type) {
		case "geo":
			return {
				...base,
				type: "geo",
				props: {
					w: shape.w,
					h: shape.h,
					geo: shape.props.geo,
					color: shape.props.color,
					fill: shape.props.fill,
					dash: shape.props.dash,
					size: shape.props.size,
					font: "draw",
					richText: toRichText(shape.props.text),
					align: "middle",
					verticalAlign: "middle",
					growY: 0,
					url: "",
					labelColor: shape.props.color,
					scale: 1,
				},
			};
		case "frame":
			return {
				...base,
				type: "frame",
				props: {
					w: shape.w,
					h: shape.h,
					name: shape.props.name,
					color: "grey",
				},
			};
		case "text":
			return {
				...base,
				type: "text",
				props: {
					color: shape.props.color,
					size: shape.props.size,
					w: 200,
					font: "draw",
					textAlign: "start",
					autoSize: true,
					scale: 1,
					richText: toRichText(shape.props.text),
				},
			};
		case "note":
			return {
				...base,
				type: "note",
				props: {
					color: shape.props.color,
					size: shape.props.size,
					font: "draw",
					align: "middle",
					verticalAlign: "middle",
					growY: 0,
					url: "",
					richText: toRichText(shape.props.text),
					scale: 1,
					labelColor: "black",
					fontSizeAdjustment: 0,
				},
			};
	}
}

function toArrowRecord(
	shape: Extract<Shape, { type: "arrow" }>,
	index: string,
): Record<string, unknown> {
	return {
		id: shape.id,
		typeName: "shape",
		type: "arrow",
		x: shape.x,
		y: shape.y,
		rotation: 0,
		index,
		parentId: PAGE_ID,
		isLocked: false,
		opacity: 1,
		meta: {},
		props: {
			color: shape.props.color,
			dash: shape.props.dash,
			size: shape.props.size,
			arrowheadStart: "none",
			arrowheadEnd: "arrow",
			font: "draw",
			labelColor: "black",
			bend: 0,
			start: { x: 0, y: 0 },
			end: { x: 100, y: 0 },
			richText: toRichText(shape.props.text),
			scale: 1,
			labelPosition: 0.5,
			fill: "none",
			elbowMidPoint: 0.5,
			kind: "arc",
		},
	};
}

function toBindingRecord(
	arrowId: string,
	targetShapeId: string,
	terminal: "start" | "end",
): Record<string, unknown> {
	return {
		id: `binding:${arrowId.replace(/^shape:/, "")}-${terminal}`,
		typeName: "binding",
		type: "arrow",
		fromId: arrowId,
		toId: targetShapeId,
		meta: {},
		props: {
			isPrecise: false,
			isExact: false,
			normalizedAnchor: { x: 0.5, y: 0.5 },
			snap: "none",
			terminal,
		},
	};
}
