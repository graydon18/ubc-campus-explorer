// src/query/query-helpers.ts
import { InsightError } from "../controller/IInsightFacade";
import { DataRow, ApplyRule } from "./types";
import { InsightResult } from "../controller/IInsightFacade";
import Decimal from "decimal.js";

export const FIELD: Record<string, string> = {
	// Section fields
	sections_dept: "dept",
	sections_id: "id",
	sections_instructor: "instructor",
	sections_title: "title",
	sections_uuid: "uuid",
	sections_avg: "avg",
	sections_pass: "pass",
	sections_fail: "fail",
	sections_audit: "audit",
	sections_year: "year",

	// Room fields
	rooms_fullname: "fullname",
	rooms_shortname: "shortname",
	rooms_number: "number",
	rooms_name: "name",
	rooms_address: "address",
	rooms_lat: "lat",
	rooms_lon: "lon",
	rooms_seats: "seats",
	rooms_type: "type",
	rooms_furniture: "furniture",
	rooms_href: "href",
};

export function getFieldType(key: string): "string" | "number" {
	const parts = key.split("_");
	if (parts.length !== 2) {
		throw new Error("Invalid field format");
	}

	const fieldName = parts[1];
	const numericFields = ["avg", "pass", "fail", "audit", "year", "lat", "lon", "seats"];
	return numericFields.includes(fieldName) ? "number" : "string";
}

export function isValidField(key: string): boolean {
	const parts = key.split("_");
	if (parts.length !== 2) {
		return false;
	}

	const [datasetId, fieldName] = parts;
	const validFields = [
		// Section fields
		"dept",
		"id",
		"instructor",
		"title",
		"uuid",
		"avg",
		"pass",
		"fail",
		"audit",
		"year",
		// Room fields
		"fullname",
		"shortname",
		"number",
		"name",
		"address",
		"lat",
		"lon",
		"seats",
		"type",
		"furniture",
		"href",
	];

	// Dataset ID should not be empty and not contain underscore
	if (!datasetId || datasetId.includes("_")) {
		return false;
	}

	return validFields.includes(fieldName);
}

export function getFieldName(key: string): string {
	const parts = key.split("_");
	if (parts.length !== 2) {
		throw new Error("Invalid field format");
	}
	return parts[1];
}

export function isMatch(pattern: string, value: string): boolean {
	if (!pattern.includes("*")) {
		return pattern.toLowerCase() === value.toLowerCase();
	}

	// Escape all regex special characters except *
	const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	// Replace escaped \* back to .* for wildcard matching
	const regexPattern = escaped.replace(/\\\*/g, ".*");

	return new RegExp(`^${regexPattern}$`, "i").test(value);
}

export function makePredicate(filter: any): (r: DataRow) => boolean {
	if (!filter || Object.keys(filter).length === 0) return () => true;

	if (filter.AND) {
		const parts: Array<(r: DataRow) => boolean> = filter.AND.map(makePredicate);
		return (r) => parts.every((p) => p(r));
	}
	if (filter.OR) {
		const parts: Array<(r: DataRow) => boolean> = filter.OR.map(makePredicate);
		return (r) => parts.some((p) => p(r));
	}
	if (filter.NOT) {
		const p = makePredicate(filter.NOT);
		return (r) => !p(r);
	}
	if (filter.GT || filter.LT || filter.EQ) {
		const cmp = filter.GT ?? filter.LT ?? filter.EQ;
		const [k, v] = Object.entries(cmp)[0] as [string, number];
		const fieldName = getFieldName(k);
		if (filter.GT) return (r) => ((r as any)[fieldName] as number) > v;
		if (filter.LT) return (r) => ((r as any)[fieldName] as number) < v;
		return (r) => ((r as any)[fieldName] as number) === v;
	}
	if (filter.IS) {
		const [k, pat] = Object.entries(filter.IS)[0] as [string, string];
		const fieldName = getFieldName(k);
		return (r) => isMatch(pat, String((r as any)[fieldName]));
	}
	throw new InsightError("Unknown filter type");
}

export function project(row: DataRow, cols: string[]): InsightResult {
	const out: any = {};
	for (const c of cols) {
		const fieldName = getFieldName(c);
		out[c] = (row as any)[fieldName];
	}
	return out as InsightResult;
}

export function makeCmp(order: any): (a: InsightResult, b: InsightResult) => number {
	if (typeof order === "string") {
		return (a, b) => (a[order] > b[order] ? 1 : a[order] < b[order] ? -1 : 0);
	}
	const { dir, keys } = order;
	return (a, b) => {
		for (const k of keys) {
			const cmp = a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0;
			if (cmp !== 0) return dir === "DOWN" ? -cmp : cmp;
		}
		return 0;
	};
}

export function performGrouping(rows: DataRow[], groupKeys: string[]): Map<string, DataRow[]> {
	const groups = new Map<string, DataRow[]>();

	for (const row of rows) {
		const groupKey = groupKeys
			.map((key) => {
				const fieldName = getFieldName(key);
				return String((row as any)[fieldName]);
			})
			.join("|||");
		if (!groups.has(groupKey)) {
			groups.set(groupKey, []);
		}
		groups.get(groupKey)!.push(row);
	}

	return groups;
}

function addGroupKeysToResult(result: InsightResult, groupKeys: string[], group: DataRow[]): void {
	groupKeys.forEach((key) => {
		const fieldName = getFieldName(key);
		const value = (group[0] as any)[fieldName];
		result[key] = value;
	});
}

function applyAggregation(
	result: InsightResult,
	applyKey: string,
	token: string,
	targetKey: string,
	group: DataRow[]
): void {
	const fieldName = getFieldName(targetKey);

	switch (token) {
		case "MAX":
			result[applyKey] = Math.max(...group.map((row) => (row as any)[fieldName] as number));
			break;
		case "MIN":
			result[applyKey] = Math.min(...group.map((row) => (row as any)[fieldName] as number));
			break;
		case "AVG": {
			const values = group.map((row) => new Decimal((row as any)[fieldName] as number));
			const total = values.reduce((sum, val) => sum.add(val), new Decimal(0));
			const avg = total.toNumber() / group.length;
			result[applyKey] = Number(avg.toFixed(2));
			break;
		}
		case "SUM": {
			const sum = group.reduce((total, row) => total + ((row as any)[fieldName] as number), 0);
			result[applyKey] = Number(sum.toFixed(2));
			break;
		}
		case "COUNT": {
			const uniqueValues = new Set(group.map((row) => (row as any)[fieldName]));
			result[applyKey] = uniqueValues.size;
			break;
		}
	}
}

export function performApply(
	groups: Map<string, DataRow[]>,
	applyRules: ApplyRule[],
	groupKeys: string[],
	requestedColumns?: string[]
): InsightResult[] {
	const results: InsightResult[] = [];

	for (const [, group] of groups) {
		const result: InsightResult = {};

		// Add group key values
		addGroupKeysToResult(result, groupKeys, group);

		// Apply operations
		for (const rule of applyRules) {
			const applyKey = Object.keys(rule)[0];
			const operation = rule[applyKey];
			const token = Object.keys(operation)[0];
			const targetKey = operation[token];

			// If requestedColumns is provided, only compute if the apply key is requested
			if (!requestedColumns || requestedColumns.includes(applyKey)) {
				applyAggregation(result, applyKey, token, targetKey, group);
			}
		}

		results.push(result);
	}

	return results;
}
