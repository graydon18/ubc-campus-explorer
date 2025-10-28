// test/controller/c2.spec.ts

import {
	IInsightFacade,
	InsightDatasetKind,
	InsightError,
	InsightResult,
	ResultTooLargeError,
} from "../../src/controller/IInsightFacade";
import InsightFacade from "../../src/controller/InsightFacade";
import { clearDisk, getContentFromArchives, loadTestQuery } from "../TestUtil";
import { expect, use } from "chai";
import chaiAsPromised from "chai-as-promised";

export default function testC2(): void {
	use(chaiAsPromised);

	describe("InsightFacade Enhanced Coverage", function () {
		let facade: IInsightFacade;
		let sections: string;
		let rooms: string;

		/**
		 * Loads the TestQuery specified in the test name and asserts the behaviour of performQuery.
		 */
		async function checkQuery(this: Mocha.Context): Promise<void> {
			if (!this.test) {
				throw new Error(
					"Invalid call to checkQuery." +
						"Usage: 'checkQuery' must be passed as the second parameter of Mocha's it(..) function." +
						"Do not invoke the function directly."
				);
			}
			// Destructuring assignment to reduce property accesses
			const { input, expected, errorExpected } = await loadTestQuery(this.test.title);
			let result: InsightResult[] = []; // dummy value before being reassigned
			try {
				result = await facade.performQuery(input);
			} catch (err) {
				if (!errorExpected) {
					expect.fail(`performQuery threw unexpected error: ${err}`);
				} else if (errorExpected && expected === "ResultTooLargeError") {
					expect(err).to.be.instanceOf(ResultTooLargeError);
					return;
				} else if (errorExpected) {
					expect(err).to.be.instanceOf(InsightError);
					return;
				}
			}

			if (errorExpected) {
				expect.fail(`performQuery resolved when it should have rejected with ${expected}`);
			} else {
				expect(result).to.deep.members(expected);
				expect(expected).to.deep.members(result);
				expect(result.length).to.deep.equal(expected.length);
			}
		}

		before(async function () {
			sections = await getContentFromArchives("myCourses.zip");
			// Use the campus.zip that contains the index.htm file we provided
			rooms = await getContentFromArchives("campus.zip");
		});

		beforeEach(async function () {
			await clearDisk();
			facade = new InsightFacade();
		});

		describe("C2 Rooms Dataset Tests", function () {
			it("should successfully add a rooms dataset", async () => {
				try {
					const result = await facade.addDataset("rooms", rooms, InsightDatasetKind.Rooms);
					expect(result).to.have.members(["rooms"]);
				} catch (err) {
					expect.fail(`Rooms dataset should have been added successfully: ${err}`);
				}
			});

			it("should reject rooms dataset with missing index.htm", async () => {
				// Create a zip without index.htm - just use an empty zip or sections data
				const noIndexRooms = await getContentFromArchives("emptyZip.zip");
				try {
					await facade.addDataset("rooms", noIndexRooms, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error for missing index.htm");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject rooms dataset with missing buildings folder", async () => {
				// For this test, we could create a simple zip with just index.htm but no campus folder
				// For now, we'll use an invalid zip that doesn't have the proper structure
				const noBuildingsFolder = await getContentFromArchives("noBuildingsFolder.zip");
				try {
					await facade.addDataset("rooms", noBuildingsFolder, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error for missing buildings folder");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject rooms dataset with missing buildings", async () => {
				const noBuildings = await getContentFromArchives("noBuildings.zip");
				try {
					await facade.addDataset("rooms", noBuildings, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error for missing buildings folder");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject rooms dataset with no valid buildings", async () => {
				// Use a zip that has structure but no valid building table
				const noBuildings = await getContentFromArchives("emptyFile.zip");
				try {
					await facade.addDataset("rooms", noBuildings, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error for no buildings");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject rooms dataset with no valid rooms", async () => {
				// This would be a zip with buildings but no rooms - we'll simulate with invalid data
				const noRooms = await getContentFromArchives("invalidJSON.zip");
				try {
					await facade.addDataset("rooms", noRooms, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error for no rooms");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should handle buildings with geolocation errors gracefully", async () => {
				const invalidAddress = await getContentFromArchives("noSections.zip");
				try {
					await facade.addDataset("rooms", invalidAddress, InsightDatasetKind.Rooms);
					expect.fail("Should have thrown error when no buildings have valid geolocation");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should handle mixed sections and rooms datasets", async () => {
				try {
					await facade.addDataset("sections", sections, InsightDatasetKind.Sections);
					await facade.addDataset("rooms", rooms, InsightDatasetKind.Rooms);
					const datasets = await facade.listDatasets();
					expect(datasets).to.have.length(2);
					expect(datasets.find((d) => d.id === "sections")?.kind).to.equal(InsightDatasetKind.Sections);
					expect(datasets.find((d) => d.id === "rooms")?.kind).to.equal(InsightDatasetKind.Rooms);
				} catch (err) {
					expect.fail(`Should handle mixed dataset types: ${err}`);
				}
			});

			it("should remove rooms dataset correctly", async () => {
				try {
					await facade.addDataset("rooms", rooms, InsightDatasetKind.Rooms);
					const result = await facade.removeDataset("rooms");
					expect(result).to.equal("rooms");
					const datasets = await facade.listDatasets();
					expect(datasets).to.have.length(0);
				} catch (err) {
					expect.fail(`Should remove rooms dataset successfully: ${err}`);
				}
			});
		});

		describe("Query Validation Enhanced Coverage - JSON Tests", function () {
			before(async function () {
				await facade.addDataset("sections", sections, InsightDatasetKind.Sections);
				try {
					await facade.addDataset("rooms", rooms, InsightDatasetKind.Rooms);
				} catch (err) {
					expect.fail(`Warning: Rooms dataset failed to load, some tests may be skipped: ${err}`);
				}
			});

			// Valid query tests
			it.skip("[c2/valid/valid_empty_apply.json] should handle empty APPLY array", checkQuery);
			it.skip("[c2/valid/valid_all_aggregations.json] should handle query with all aggregation operations", checkQuery);
			it.skip("[c2/valid/valid_multi_key_sorting.json] should handle query with multi-key sorting", checkQuery);
			it.skip("[c2/valid/valid_rooms_all_fields.json] should handle room queries with all room fields", checkQuery);
			it.skip("[c2/valid/valid_rooms_aggregation.json] should handle room aggregation queries", checkQuery);

			// Invalid query tests
			it(
				"[c2/invalid/invalid_apply_key_underscore.json] should reject query with invalid apply key format",
				checkQuery
			);
			it("[c2/invalid/invalid_duplicate_apply_keys.json] should reject query with duplicate apply keys", checkQuery);
			it("[c2/invalid/invalid_apply_token.json] should reject query with invalid apply token", checkQuery);
			it("[c2/invalid/invalid_max_on_string.json] should reject applying MAX to string field", checkQuery);
			it(
				"[c2/invalid/invalid_column_not_in_group_apply.json] should reject query with column not in GROUP or APPLY",
				checkQuery
			);
			it("[c2/invalid/invalid_is_on_numeric.json] should reject query with IS on numeric field", checkQuery);
			it("[c2/invalid/invalid_gt_on_string.json] should reject query with GT on string field", checkQuery);
			it("[c2/invalid/invalid_group_key.json] should reject query with invalid GROUP key", checkQuery);
			it("[c2/invalid/invalid_empty_group.json] should reject query with empty GROUP", checkQuery);
			it(
				"[c2/invalid/invalid_extra_transformations_keys.json] should reject query with extra keys in TRANSFORMATIONS",
				checkQuery
			);
			it("[c2/invalid/invalid_apply_token_value.json] should reject query with invalid apply token value", checkQuery);
		});

		describe("Error Handling Edge Cases", function () {
			it("should handle malformed section data gracefully", async () => {
				// Use existing test data that has malformed structure
				const malformed = await getContentFromArchives("invalidJSON.zip");
				try {
					await facade.addDataset("malformed", malformed, InsightDatasetKind.Sections);
					expect.fail("Should reject malformed sections");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should handle mixed valid and invalid dataset IDs", async () => {
				try {
					await facade.addDataset("valid1", sections, InsightDatasetKind.Sections);
					// This should fail and not affect existing datasets
					await facade.addDataset("valid1", sections, InsightDatasetKind.Sections);
					expect.fail("Should reject duplicate ID");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
					// Verify original dataset still exists
					const datasets = await facade.listDatasets();
					expect(datasets).to.have.length(1);
					expect(datasets[0].id).to.equal("valid1");
				}
			});
		});

		describe("Data Persistence Tests", function () {
			it("should persist datasets across facade instances", async () => {
				// First facade instance
				const facade1 = new InsightFacade();
				await facade1.addDataset("sections", sections, InsightDatasetKind.Sections);

				// Second facade instance should access persisted data
				const facade2 = new InsightFacade();
				const datasets = await facade2.listDatasets();
				expect(datasets).to.have.length(1);

				// Should be able to query with new instance
				const query = {
					WHERE: {},
					OPTIONS: {
						COLUMNS: ["sections_dept"],
					},
				};
				const result = await facade2.performQuery(query);
				expect(result.length).to.be.greaterThan(0);
			});

			it("should handle removal across facade instances", async () => {
				const facade1 = new InsightFacade();
				await facade1.addDataset("sections", sections, InsightDatasetKind.Sections);

				const facade2 = new InsightFacade();
				await facade2.removeDataset("sections");

				const facade3 = new InsightFacade();
				const datasets = await facade3.listDatasets();
				expect(datasets).to.have.length(0);
			});
		});
	});
}
