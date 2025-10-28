// src/query/validator.ts
import { InsightError, ResultTooLargeError } from "../controller/IInsightFacade";
import { Query, Options, OrderObject, DataRow, Transformations } from "./types";
import { InsightResult } from "../controller/IInsightFacade";
import {
	getFieldType,
	makePredicate,
	project,
	makeCmp,
	performGrouping,
	performApply,
	isValidField,
} from "./query-helpers";

const RESULT_LIMIT = 5000;

function asObject(x: unknown, ctx: string): Record<string, unknown> {
	if (typeof x !== "object" || x === null || Array.isArray(x)) {
		throw new InsightError(ctx);
	}
	return x as Record<string, unknown>;
}

function assertPattern(p: string): void {
	// Allow "*" alone
	if (p === "*") {
		return;
	}

	const head = p.startsWith("*");
	const tail = p.endsWith("*");
	const mid = p.slice(head ? 1 : 0, tail ? -1 : p.length);

	// Check for wildcards in the middle
	if (mid.includes("*")) {
		throw new InsightError("'*' only allowed at ends");
	}
}

const ID_RX = /^([A-Za-z][\w]*)_/;

export function validate(q: unknown): asserts q is Query {
	const obj = asObject(q, "Query must be an object");

	const { WHERE, OPTIONS, TRANSFORMATIONS, ...extra } = obj;
	if (Object.keys(extra).length) throw new InsightError("Unknown top-level key");

	checkWhere(WHERE);
	checkOptions(OPTIONS);

	if (TRANSFORMATIONS !== undefined) {
		checkTransformations(TRANSFORMATIONS);
		validateTransformationsWithOptions(TRANSFORMATIONS, OPTIONS);
	}

	extractDatasetID(obj);
}

function validateFilterContent(tag: string, content: any): void {
	switch (tag) {
		case "AND":
		case "OR":
			if (!Array.isArray(content) || content.length === 0) {
				throw new InsightError(`${tag} needs non-empty array`);
			}
			content.forEach(checkWhere);
			break;
		case "NOT":
			if (content === undefined || content === null || Object.keys(content).length === 0) {
				throw new InsightError("NOT must have content");
			}
			checkWhere(content);
			break;
		case "GT":
		case "LT":
		case "EQ":
			checkNumComp(content);
			break;
		case "IS":
			checkStrComp(content);
			break;
		default:
			throw new InsightError(`Unknown filter ${tag}`);
	}
}

function checkWhere(w: unknown): void {
	const o = asObject(w, "Missing WHERE");
	if (Object.keys(o).length === 0) return; // empty WHERE legal

	// Must have exactly one filter type
	if (Object.keys(o).length !== 1) {
		throw new InsightError("WHERE must have exactly one filter");
	}

	const tag = Object.keys(o)[0];
	const content = (o as any)[tag];
	validateFilterContent(tag, content);
}

function checkNumComp(c: unknown): void {
	const o = asObject(c, "Comparator must be object");
	const entries = Object.entries(o);

	// Must have exactly one key-value pair
	if (entries.length !== 1) {
		throw new InsightError("Comparator must have exactly one key");
	}

	const [k, v] = entries[0];
	if (typeof k !== "string") {
		throw new InsightError("Comparator key must be string");
	}
	if (typeof v !== "number") {
		throw new InsightError("Numeric comparator needs number");
	}

	// Validate that the key is a valid field
	if (!isValidField(k)) {
		throw new InsightError("Invalid field name");
	}

	// Validate that it's a numeric field
	const fieldType = getFieldType(k);
	if (fieldType !== "number") {
		throw new InsightError("Cannot use numeric comparator on string field");
	}
}

function checkStrComp(c: unknown): void {
	const o = asObject(c, "Comparator must be object");
	const entries = Object.entries(o);

	// Must have exactly one key-value pair
	if (entries.length !== 1) {
		throw new InsightError("Comparator must have exactly one key");
	}

	const [k, v] = entries[0];
	if (typeof k !== "string") {
		throw new InsightError("Comparator key must be string");
	}
	if (typeof v !== "string") {
		throw new InsightError("IS needs string");
	}

	// Validate that the key is a valid field
	if (!isValidField(k)) {
		throw new InsightError("Invalid field name");
	}

	// Validate that it's a string field
	const fieldType = getFieldType(k);
	if (fieldType !== "string") {
		throw new InsightError("Cannot use IS comparator on numeric field");
	}

	assertPattern(v);
}

function checkTransformations(t: unknown): void {
	const o = asObject(t, "TRANSFORMATIONS must be object");
	const { GROUP, APPLY, ...extra } = o;

	if (Object.keys(extra).length) throw new InsightError("Unknown key in TRANSFORMATIONS");

	if (!Array.isArray(GROUP)) throw new InsightError("GROUP must be array");
	if (GROUP.length === 0) throw new InsightError("GROUP must be non-empty");
	if (!GROUP.every((key) => typeof key === "string")) {
		throw new InsightError("GROUP must contain only strings");
	}

	// Validate GROUP keys
	for (const key of GROUP) {
		if (!isValidField(key)) {
			throw new InsightError(`Invalid GROUP key: ${key}`);
		}
	}

	if (!Array.isArray(APPLY)) throw new InsightError("APPLY must be array");
	// Note: APPLY can be empty array - this is valid

	// Check APPLY rules only if there are any
	const applyKeys = new Set<string>();
	for (const rule of APPLY) {
		checkApplyRule(rule, applyKeys);
	}
}

function validateApplyKey(applyKey: unknown, usedKeys: Set<string>): string {
	if (typeof applyKey !== "string") {
		throw new InsightError("Apply key must be string");
	}
	if (applyKey.includes("_")) {
		throw new InsightError("Apply key cannot contain underscore");
	}
	if (usedKeys.has(applyKey)) {
		throw new InsightError("Apply key must be unique");
	}
	usedKeys.add(applyKey);
	return applyKey;
}

function validateApplyOperation(token: string, targetKey: unknown): string {
	if (!["MAX", "MIN", "AVG", "COUNT", "SUM"].includes(token)) {
		throw new InsightError("Invalid apply token");
	}

	if (typeof targetKey !== "string") {
		throw new InsightError("Apply target must be string");
	}

	if (!isValidField(targetKey)) {
		throw new InsightError("Invalid apply target key");
	}

	// Validate token constraints
	if (["MAX", "MIN", "AVG", "SUM"].includes(token)) {
		const fieldType = getFieldType(targetKey);
		if (fieldType !== "number") {
			throw new InsightError(`${token} can only be applied to numeric fields`);
		}
	}

	return targetKey;
}

function checkApplyRule(rule: unknown, usedKeys: Set<string>): void {
	const o = asObject(rule, "APPLY rule must be object");
	const entries = Object.entries(o);

	if (entries.length !== 1) {
		throw new InsightError("APPLY rule must have exactly one key");
	}

	const [applyKey, applyBody] = entries[0];
	validateApplyKey(applyKey, usedKeys);

	// Validate applyBody
	const bodyObj = asObject(applyBody, "Apply body must be object");
	const bodyEntries = Object.entries(bodyObj);

	if (bodyEntries.length !== 1) {
		throw new InsightError("Apply body must have exactly one operation");
	}

	const [token, targetKey] = bodyEntries[0];
	validateApplyOperation(token, targetKey);
}

function validateTransformationsWithOptions(transformations: unknown, options: unknown): void {
	const transObj = transformations as Transformations;
	const optObj = options as Options;

	const groupKeys = new Set(transObj.GROUP);
	const applyKeys = new Set(transObj.APPLY.map((rule) => Object.keys(rule)[0]));

	// All COLUMNS must be either in GROUP or APPLY
	for (const col of optObj.COLUMNS) {
		if (!groupKeys.has(col) && !applyKeys.has(col)) {
			throw new InsightError("All COLUMNS must be in GROUP or APPLY when using TRANSFORMATIONS");
		}
	}
}

function checkOptions(x: unknown): asserts x is Options {
	const o = asObject(x, "Missing OPTIONS");
	const { COLUMNS, ORDER, ...extra } = o;
	if (Object.keys(extra).length) throw new InsightError("Unknown key in OPTIONS");

	if (!Array.isArray(COLUMNS) || COLUMNS.length === 0 || !COLUMNS.every((s) => typeof s === "string")) {
		throw new InsightError("COLUMNS must be non-empty string[]");
	}

	// Note: COLUMNS validation against FIELD happens in performQuery after we know if TRANSFORMATIONS exist

	if (ORDER !== undefined) checkOrder(ORDER, COLUMNS);
}

function checkOrder(ord: unknown, cols: string[]): void {
	if (typeof ord === "string") {
		if (!cols.includes(ord)) throw new InsightError("ORDER key not in COLUMNS");
		return;
	}
	const o = asObject(ord, "ORDER must be string or object");
	const { dir, keys, ...extra } = o as OrderObject & Record<string, unknown>;

	if (Object.keys(extra).length) throw new InsightError("Extra key(s) in ORDER");
	if (dir !== "UP" && dir !== "DOWN") throw new InsightError("dir must be UP or DOWN");
	if (!Array.isArray(keys) || keys.length === 0 || !keys.every((s) => typeof s === "string")) {
		throw new InsightError("keys must be non-empty string[]");
	}
	if (keys.some((k) => !cols.includes(k))) {
		throw new InsightError("Every ORDER key must appear in COLUMNS");
	}
}

export function extractDatasetID(tree: unknown): string {
	const ids = new Set<string>();

	function visit(v: any): void {
		if (Array.isArray(v)) {
			v.forEach(visit);
			return;
		}
		if (v && typeof v === "object") {
			for (const [k, val] of Object.entries(v)) {
				const m = ID_RX.exec(k);
				if (m) ids.add(m[1]);
				visit(val);
			}
		}
		if (typeof v === "string") {
			const m = ID_RX.exec(v);
			if (m) ids.add(m[1]);
		}
	}
	visit(tree);

	if (ids.size !== 1) throw new InsightError("Query must reference exactly one dataset");
	return [...ids][0];
}

export function executeQuery(query: Query, rows: DataRow[]): InsightResult[] {
	let results: InsightResult[];

	// 1. Apply WHERE filter first
	const keep = makePredicate(query.WHERE);
	const filteredRows: DataRow[] = rows.filter(keep);

	// 2. Handle TRANSFORMATIONS if present
	if (query.TRANSFORMATIONS) {
		// With transformations, columns are validated in checkTransformations
		const { GROUP, APPLY } = query.TRANSFORMATIONS;

		// Group the data
		const groups = performGrouping(filteredRows, GROUP);

		// Apply aggregations, only including columns that are requested
		results = performApply(groups, APPLY, GROUP, query.OPTIONS.COLUMNS);

		// Check result size limit AFTER transformations
		if (results.length > RESULT_LIMIT) {
			throw new ResultTooLargeError("Result too large");
		}
	} else {
		// 3. Without transformations, validate columns are valid field names
		for (const col of query.OPTIONS.COLUMNS) {
			if (!isValidField(col)) {
				throw new InsightError(`Invalid column: ${col}`);
			}
		}

		// 4. Check result size limit BEFORE projection (only for non-transformations)
		if (filteredRows.length > RESULT_LIMIT) {
			throw new ResultTooLargeError("Result too large");
		}

		// 5. Apply projection (COLUMNS)
		const cols = query.OPTIONS.COLUMNS as string[];
		results = filteredRows.map((r) => project(r, cols));
	}

	// 6. Apply ordering (ORDER)
	if (query.OPTIONS.ORDER !== undefined) {
		results.sort(makeCmp(query.OPTIONS.ORDER));
	}

	return results;
}
