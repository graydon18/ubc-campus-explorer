// src/query/types.ts
import { InsightDataset, InsightDatasetKind } from "../controller/IInsightFacade";

export interface Class {
	uuid: string;
	id: string;
	title: string;
	instructor: string;
	dept: string;
	year: number;
	avg: number;
	pass: number;
	fail: number;
	audit: number;
}

export interface Building {
	fullname: string;
	shortname: string;
	address: string;
	lat: number;
	lon: number;
	href: string;
}

export interface Room extends Building {
	fullname: string;
	shortname: string;
	number: string;
	name: string;
	address: string;
	lat: number;
	lon: number;
	seats: number;
	type: string;
	furniture: string;
	href: string;
}

export interface GeoResponse {
	lat?: number;
	lon?: number;
	error?: string;
}

export interface ClassDataset extends InsightDataset {
	id: string;
	kind: InsightDatasetKind;
	numRows: number;
	classes: Class[];
}

export interface RoomDataset extends InsightDataset {
	id: string;
	kind: InsightDatasetKind;
	numRows: number;
	rooms: Room[];
}

export type Dataset = ClassDataset | RoomDataset;

export type Section = Class;

export type MKey = "avg" | "pass" | "fail" | "audit" | "year" | "lat" | "lon" | "seats";
export type SKey =
	| "dept"
	| "id"
	| "instructor"
	| "title"
	| "uuid"
	| "fullname"
	| "shortname"
	| "number"
	| "name"
	| "address"
	| "type"
	| "furniture"
	| "href";

export type Comparator =
	| { GT: Record<string, number> }
	| { LT: Record<string, number> }
	| { EQ: Record<string, number> }
	| { IS: Record<string, string> };

export type Filter =
	| { AND: Filter[] }
	| { OR: Filter[] }
	| { NOT: Filter }
	| { GT: MComparator }
	| { LT: MComparator }
	| { EQ: MComparator }
	| { IS: SComparator };

export type MComparator = { [k in keyof (Section | Room)]?: number };
export type SComparator = { [k in keyof (Section | Room)]?: string };

export interface ApplyRule {
	[applykey: string]: {
		[token: string]: string;
	};
}

export interface Transformations {
	GROUP: string[];
	APPLY: ApplyRule[];
}

export interface Options {
	COLUMNS: string[];
	ORDER?: string | { dir: "UP" | "DOWN"; keys: string[] };
}

export interface Query {
	WHERE: Filter;
	OPTIONS: Options;
	TRANSFORMATIONS?: Transformations;
}

export type SortDir = "UP" | "DOWN";

export interface OrderObject {
	dir: SortDir;
	keys: string[]; // non-empty, all strings
}

export type DataRow = Section | Room;
