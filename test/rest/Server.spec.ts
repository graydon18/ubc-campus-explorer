import { expect } from "chai";
import request from "supertest";
import { StatusCodes } from "http-status-codes";
import { Log } from "@ubccpsc310/project-support";
import Server from "../../src/rest/Server";
import { clearDisk } from "../TestUtil";

const fs = require("fs-extra");
const HOSTCODE = 4321;
const SERVER_URL = "http://localhost:4321";

describe("Facade C3", function () {
	let sections: string;
	let campus: string;
	let server: Server;

	before(async function () {
		sections = fs.readFileSync("test/resources/archives/pair.zip");
		campus = fs.readFileSync("test/resources/archives/campus.zip");
		server = new Server(HOSTCODE);
		await server.start();
	});

	after(async function () {
		await server.stop();
	});

	beforeEach(async function () {
		await clearDisk();
	});

	afterEach(function () {
		// might want to add some process logging here to keep track of what is going on
	});

	it("Correct PUT test for classes dataset", async function () {
		const ENDPOINT_URL = "/dataset/sections/sections";

		try {
			const res = await request(SERVER_URL)
				.put(ENDPOINT_URL)
				.send(sections)
				.set("Content-Type", "application/x-zip-compressed");

			expect(res.status).to.be.equal(StatusCodes.OK);
			// TODO add assertions that check res.body
		} catch (err) {
			Log.error(err);
			expect.fail();
		}
	});

	it("Failing PUT test for classes dataset", async function () {
		const ENDPOINT_URL = "/dataset/sections/sections";

		try {
			const res = await request(SERVER_URL)
				.put(ENDPOINT_URL)
				.send(sections)
				.set("Content-Type", "application/x-zip-compressed");

			expect(res.status).to.be.equal(StatusCodes.OK);
			// TODO add assertions that check res.body
		} catch (err) {
			Log.error(err);
			expect.fail();
		}
	});

	it("Correct PUT test for rooms dataset", async function () {
		const ENDPOINT_URL = "/dataset/rooms/rooms";

		try {
			const res = await request(SERVER_URL)
				.put(ENDPOINT_URL)
				.send(campus)
				.set("Content-Type", "application/x-zip-compressed");

			expect(res.status).to.be.equal(StatusCodes.OK);
			// TODO add assertions that check res.body
		} catch (err) {
			Log.error(err);
			expect.fail();
		}
	});

	// Sample on how to format PUT requests
	/*
	it("Test sample", async function () {
		const SERVER_URL = "TBD";
		const ENDPOINT_URL = "TBD";
		const ZIP_FILE_DATA = "TBD";

		try {
			const res = await request(SERVER_URL)
				.put(ENDPOINT_URL)
				.send(ZIP_FILE_DATA)
				.set("Content-Type", "application/x-zip-compressed");

			expect(res.status).to.be.equal(StatusCodes.OK);
			// TODO add assertions that check res.body
		} catch (err) {
			Log.error(err);
			expect.fail();
		}
	});
    */

	// The other endpoints work similarly. You should be able to find all instructions in the supertest documentation
});
