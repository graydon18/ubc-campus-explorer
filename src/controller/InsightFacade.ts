// src/controller/InsightFacade.ts

import {
	IInsightFacade,
	InsightDataset,
	InsightDatasetKind,
	InsightError,
	NotFoundError,
	InsightResult,
	ResultTooLargeError,
} from "./IInsightFacade";
import { Class, ClassDataset, RoomDataset, DataRow, Building, Room, GeoResponse, Dataset } from "../query/types";
import { validate, extractDatasetID, executeQuery } from "../query/validator";
import { ParseWrap } from "./ParseWrap";

import { parse as parse5 } from "parse5";
import * as fs from "fs-extra";
import JSZip from "jszip";

const CLASSPERSIST = "./data/classpersist.json";
const ROOMPERSIST = "./data/roompersist.json";

export default class InsightFacade implements IInsightFacade {
	// Loads any saved class data information for addDataset, removeDataset, and listDatasets to work with
	private static async loadClassData(): Promise<ClassDataset[]> {
		try {
			return await fs.readJson(CLASSPERSIST);
		} catch {
			// there is nothing to load; ie. new save file of this application
			return [];
		}
	}

	// Loads any saved room data information for addDataset, removeDataset, and listDatasets to work with
	private static async loadRoomData(): Promise<RoomDataset[]> {
		try {
			return await fs.readJson(ROOMPERSIST);
		} catch {
			// there is nothing to load; ie. new save file of this application
			return [];
		}
	}

	// Combined data loader for performQuery - loads both class and room datasets
	private static async loadData(): Promise<Dataset[]> {
		const cData = await InsightFacade.loadClassData();
		const rData = await InsightFacade.loadRoomData();
		return [...cData, ...rData];
	}

	// Checks that a section instance has all of its query keys (validity check)
	private static checkForFields(sect: any): boolean {
		return (
			!sect.hasOwnProperty("Subject") ||
			!sect.hasOwnProperty("Course") ||
			!sect.hasOwnProperty("Avg") ||
			!sect.hasOwnProperty("Professor") ||
			!sect.hasOwnProperty("Title") ||
			!sect.hasOwnProperty("Pass") ||
			!sect.hasOwnProperty("Fail") ||
			!sect.hasOwnProperty("Audit") ||
			!sect.hasOwnProperty("id") ||
			!sect.hasOwnProperty("Year")
		);
	}

	// Given an array of stringified JSON files, return a list of classes
	private static parseClasses(files: string[]): Class[] {
		const classes: Class[] = [];
		const overallDefault = 1900;

		for (const file of files) {
			try {
				const parsed = JSON.parse(file);
				if (!parsed.result || !Array.isArray(parsed.result)) {
					continue;
				}
				for (const sect of parsed.result) {
					if (InsightFacade.checkForFields(sect)) {
						continue;
					}

					const uuid = String(sect.id);
					const id = String(sect.Course);
					const title = String(sect.Title);
					const instructor = String(sect.Professor);
					const dept = String(sect.Subject);
					const year = sect.Section === "overall" ? overallDefault : parseInt(sect.Year, 10);
					const avg = parseFloat(sect.Avg);
					const pass = parseInt(sect.Pass, 10);
					const fail = parseInt(sect.Fail, 10);
					const audit = parseInt(sect.Audit, 10);

					classes.push({ uuid, id, title, instructor, dept, year, avg, pass, fail, audit } as Class);
				}
			} catch (_err) {
				continue;
			}
		}
		return classes;
	}

	// Loads the courses in the given zip file, parsing it into a list of classes
	private static async loadClasses(content: string): Promise<Class[]> {
		let classes: Class[] = [];
		const jszip = new JSZip();
		const collection: Array<Promise<string>> = [];

		try {
			const zipContent = await jszip.loadAsync(content, { base64: true });

			if (!zipContent.files["courses/"]) {
				throw new InsightError("Missing courses");
			}

			const files = Object.values(zipContent.files);
			for (const file of files) {
				if (!file.dir && file.name.startsWith("courses/")) {
					const fileString = file.async("string");
					collection.push(fileString);
				}
			}

			classes = InsightFacade.parseClasses(await Promise.all(collection));
		} catch (_err) {
			throw new InsightError("Load classes error");
		}

		if (classes.length === 0) {
			throw new InsightError("No sections"); // no valid sections existed in the course folder
		}

		return classes;
	}

	private static async fetchGeo(address: string): Promise<GeoResponse> {
		try {
			const fetched = await fetch(`http://cs310.students.cs.ubc.ca:11316/api/v1/project_team142/${address}`);
			const jsonParse = await fetched.json();
			return jsonParse;
		} catch (_err) {
			return { error: "Fetch fail or invalid JSON" };
		}
	}

	private static async parseBuildings(file: string): Promise<Building[]> {
		const wrapped = new ParseWrap(parse5(file));
		return wrapped.extractAllBuildings(InsightFacade.fetchGeo);
	}

	private static parseRoomsInBuilding(file: string, building: Building): Room[] {
		const wrapped = new ParseWrap(parse5(file));
		return wrapped.extractAllRoomsFromBuilding(building);
	}

	private static async roomsInBuilding(zipContent: JSZip, building: Building): Promise<Room[]> {
		const buildingPath = building.href.split("./").pop();
		const buildingFile = zipContent.file(buildingPath || "");

		if (!buildingFile) {
			return [];
		}

		const file = await buildingFile.async("string");
		return InsightFacade.parseRoomsInBuilding(file, building);
	}

	private static async loadRooms(content: string): Promise<Room[]> {
		let rooms: Room[][] = [];
		const jszip = new JSZip();

		try {
			const zipContent = await jszip.loadAsync(content, { base64: true });

			if (!zipContent.file("index.htm")) {
				throw new InsightError("Missing index file");
			}

			if (!zipContent.folder("campus/discover/buildings-and-classrooms/")) {
				throw new InsightError("Missing buildings and rooms folder");
			}

			const files = await zipContent.files["index.htm"].async("string");
			const buildings = await InsightFacade.parseBuildings(files);

			const roomPromises = buildings.map(async (building) => InsightFacade.roomsInBuilding(zipContent, building));
			rooms = await Promise.all(roomPromises);

			const flatRooms = rooms.flat();
			if (flatRooms.length === 0) {
				throw new InsightError("No rooms");
			}

			return flatRooms;
		} catch (err) {
			throw err;
		}
	}

	public async addDataset(id: string, content: string, kind: InsightDatasetKind): Promise<string[]> {
		const cData: ClassDataset[] = await InsightFacade.loadClassData();
		const rData: RoomDataset[] = await InsightFacade.loadRoomData();

		if (
			id.trim() === "" ||
			id.includes("_") ||
			cData.some((dataset) => dataset.id === id) ||
			rData.some((dataset) => dataset.id === id)
		) {
			throw new InsightError("Invalid id");
		}
		if (!(kind === InsightDatasetKind.Sections || kind === InsightDatasetKind.Rooms)) {
			throw new InsightError("Invalid kind");
		}

		if (kind === InsightDatasetKind.Sections) {
			const classes: Class[] = await InsightFacade.loadClasses(content);
			cData.push({ id, kind, numRows: classes.length, classes });
		} else {
			const rooms: Room[] = await InsightFacade.loadRooms(content);
			rData.push({ id, kind, numRows: rooms.length, rooms });
		}

		await fs.outputJSON(CLASSPERSIST, cData);
		await fs.outputJSON(ROOMPERSIST, rData);

		const ids = [...cData.map((dataset) => dataset.id), ...rData.map((dataset) => dataset.id)];
		return ids;
	}

	public async removeDataset(id: string): Promise<string> {
		let cData: ClassDataset[] = await InsightFacade.loadClassData();
		let rData: RoomDataset[] = await InsightFacade.loadRoomData();

		if (id.trim() === "" || id.includes("_")) {
			throw new InsightError("Invalid id");
		} else if (!cData.some((dataset) => dataset.id === id) && !rData.some((dataset) => dataset.id === id)) {
			throw new NotFoundError("Dataset not found");
		}

		if (cData.some((dataset) => dataset.id === id)) {
			cData = cData.filter((dataset) => dataset.id !== id);
			await fs.outputJSON(CLASSPERSIST, cData);
		} else {
			rData = rData.filter((dataset) => dataset.id !== id);
			await fs.outputJSON(ROOMPERSIST, rData);
		}

		return id;
	}

	public async performQuery(query: unknown): Promise<InsightResult[]> {
		try {
			validate(query);
			const dsId = extractDatasetID(query);

			const data = await InsightFacade.loadData();
			const ds = data.find((d) => d.id === dsId);
			if (!ds) throw new InsightError("Dataset not added");

			let rows: DataRow[];
			if ("classes" in ds) {
				rows = ds.classes;
			} else if ("rooms" in ds) {
				rows = ds.rooms;
			} else {
				throw new InsightError("Invalid dataset structure");
			}

			return executeQuery(query as any, rows);
		} catch (err) {
			if (err instanceof ResultTooLargeError || err instanceof InsightError) {
				throw err;
			}
			throw new InsightError((err as Error).message);
		}
	}

	public async listDatasets(): Promise<InsightDataset[]> {
		const cData: ClassDataset[] = await InsightFacade.loadClassData();
		const rData: RoomDataset[] = await InsightFacade.loadRoomData();

		const formatted: InsightDataset[] = [];
		for (const d of cData) {
			formatted.push({ id: d.id, kind: d.kind, numRows: d.numRows });
		}

		for (const d of rData) {
			formatted.push({ id: d.id, kind: d.kind, numRows: d.numRows });
		}

		return formatted;
	}
}
