import { DefaultTreeAdapterMap } from "parse5";
import { Building, Room, GeoResponse } from "../query/types";

type Node = DefaultTreeAdapterMap["node"];
type TextNode = DefaultTreeAdapterMap["textNode"];
type Element = DefaultTreeAdapterMap["element"];

export class ParseWrap {
	constructor(private node: Node) {}

	public getText(): string {
		const element = this.node as Element;
		const text = (element.childNodes[0] as TextNode).value.trim();
		return text;
	}

	public getAttributes(): Record<string, string> {
		const attributes: Record<string, string> = {};
		(this.node as Element).attrs?.forEach((attr) => {
			attributes[attr.name] = attr.value;
		});
		return attributes;
	}

	public getElementsByTag(tag: string): ParseWrap[] {
		const results: ParseWrap[] = [];

		const traverse = (node: Node): void => {
			if ("tagName" in node && node.tagName === tag) {
				results.push(new ParseWrap(node));
			}
			if ("childNodes" in node) {
				for (const child of node.childNodes) {
					traverse(child);
				}
			}
		};

		traverse(this.node);
		return results;
	}

	public getElementsByClass(className: string): ParseWrap[] {
		const results: ParseWrap[] = [];

		const traverse = (node: Node): void => {
			if ("tagName" in node) {
				const element = node as Element;
				const classAttr = element.attrs?.find((a) => a.name === "class");
				if (classAttr?.value.split(" ").includes(className)) {
					results.push(new ParseWrap(node));
				}
			}
			if ("childNodes" in node) {
				for (const child of node.childNodes) {
					traverse(child);
				}
			}
		};

		traverse(this.node);
		return results;
	}

	public findBuildingTable(): ParseWrap | null {
		const tables = this.getElementsByTag("table");
		return (
			tables.find((table) => {
				return table.getElementsByClass("views-field-field-building-code").length > 0;
			}) || null
		);
	}

	public findRoomTable(): ParseWrap | null {
		const tables = this.getElementsByTag("table");
		return (
			tables.find((table) => {
				return table.getElementsByClass("views-field-field-room-number").length > 0;
			}) || null
		);
	}

	public async extractBuildingFromRow(fetchGeo: (address: string) => Promise<GeoResponse>): Promise<Building | null> {
		try {
			const titleElements = this.getElementsByClass("views-field-title");
			const addressElements = this.getElementsByClass("views-field-field-building-address");
			const codeElements = this.getElementsByClass("views-field-field-building-code");

			if (titleElements.length === 0 || addressElements.length === 0 || codeElements.length === 0) {
				return null;
			}

			const title = titleElements[0];
			const address = addressElements[0].getText();
			const geo: GeoResponse = await fetchGeo(address);

			if (geo.error) {
				return null;
			}

			const aElements = title.getElementsByTag("a");
			if (aElements.length === 0) {
				return null;
			}

			const fullname = aElements[0].getText();
			const shortname = codeElements[0].getText();
			const lat = parseFloat(String(geo.lat));
			const lon = parseFloat(String(geo.lon));
			const href = aElements[0].getAttributes().href;

			// Validate required fields
			if (!fullname || !shortname || !address || isNaN(lat) || isNaN(lon) || !href) {
				return null;
			}

			return { fullname, shortname, address, lat, lon, href };
		} catch {
			return null;
		}
	}

	public async extractAllBuildings(fetchGeo: (address: string) => Promise<GeoResponse>): Promise<Building[]> {
		const buildings: Building[] = [];

		try {
			const bTable = this.findBuildingTable();
			if (!bTable) {
				throw new Error("No building table found");
			}

			const tbody = bTable.getElementsByTag("tbody")[0];
			const trs = tbody.getElementsByTag("tr");

			const results = await Promise.all(trs.map(async (tr) => tr.extractBuildingFromRow(fetchGeo)));

			for (const b of results) {
				if (b !== null) {
					buildings.push(b);
				}
			}
		} catch (_err) {
			throw new Error("Index.htm parsing error");
		}

		if (buildings.length === 0) {
			throw new Error("No buildings");
		}

		return buildings;
	}

	public extractRoomFromRow(building: Building): Room {
		const numberElements = this.getElementsByClass("views-field-field-room-number");
		if (numberElements.length === 0) {
			throw new Error("No room number found");
		}

		const numberNode = numberElements[0];
		const aElements = numberNode.getElementsByTag("a");
		if (aElements.length === 0) {
			throw new Error("No room number link found");
		}

		const number = aElements[0].getText();

		// Ensure proper room name format
		const name = `${building.shortname}_${number}`;

		const seatsElements = this.getElementsByClass("views-field-field-room-capacity");
		const typeElements = this.getElementsByClass("views-field-field-room-type");
		const furnitureElements = this.getElementsByClass("views-field-field-room-furniture");

		if (seatsElements.length === 0 || typeElements.length === 0 || furnitureElements.length === 0) {
			throw new Error("Missing required room fields");
		}

		return {
			fullname: building.fullname,
			shortname: building.shortname,
			number,
			name,
			address: building.address,
			lat: building.lat,
			lon: building.lon,
			seats: parseInt(seatsElements[0].getText(), 10) || 0,
			type: typeElements[0].getText(),
			furniture: furnitureElements[0].getText(),
			href: aElements[0].getAttributes().href,
		};
	}

	public extractAllRoomsFromBuilding(building: Building): Room[] {
		try {
			const rTable = this.findRoomTable();
			if (!rTable) {
				return [];
			}

			const tbody = rTable.getElementsByTag("tbody")[0];
			const trs = tbody.getElementsByTag("tr");

			return trs.map((tr) => tr.extractRoomFromRow(building));
		} catch (_err) {
			throw new Error("Room parsing failed");
		}
	}
}
