import {
	IInsightFacade,
	InsightDatasetKind,
	InsightError,
	InsightResult,
	NotFoundError,
	ResultTooLargeError,
} from "../../src/controller/IInsightFacade";
import InsightFacade from "../../src/controller/InsightFacade";
import { clearDisk, getContentFromArchives, loadTestQuery } from "../TestUtil";
import testC2 from "./c2.spec";

import { expect, use } from "chai";
import chaiAsPromised from "chai-as-promised";

use(chaiAsPromised);

export interface ITestQuery {
	title?: string;
	input: unknown;
	errorExpected: boolean;
	expected: any;
}

describe("InsightFacade", function () {
	describe("AddDataset", function () {
		describe("idTests", () => {
			let facade: IInsightFacade;
			let sections: string;

			before(async function () {
				sections = await getContentFromArchives("myCourses.zip");
			});

			beforeEach(async function () {
				await clearDisk();
				facade = new InsightFacade();
			});

			it("should successfully add a dataset", async () => {
				try {
					const result = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc"]);
				} catch (_error) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should successfully add a dataset - special character", async () => {
				try {
					const result = await facade.addDataset("ubc-school", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc-school"]);
				} catch (_error) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should successfully add a dataset - special character 2", async () => {
				try {
					const result = await facade.addDataset("ubc!", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc!"]);
				} catch (_error) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should successfully add multiple datasets", async () => {
				try {
					await facade.addDataset("u", sections, InsightDatasetKind.Sections);
					await facade.addDataset("b", sections, InsightDatasetKind.Sections);
					const result = await facade.addDataset("c", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["u", "b", "c"]);
				} catch (_error) {
					expect.fail("Datasets should have been added successfully");
				}
			});

			it("should successfully add back a deleted dataset", async () => {
				try {
					const r1 = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(r1).to.have.members(["ubc"]);
					await facade.removeDataset("ubc");
					const r2 = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(r2).to.have.members(["ubc"]);
				} catch (_error) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should reject with an empty dataset id", async () => {
				try {
					await facade.addDataset("", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - empty string");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a whitespace dataset id", async () => {
				try {
					await facade.addDataset("  ", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - whitespace");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a whitespace (new line) dataset id", async () => {
				try {
					await facade.addDataset("\n", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - whitespace");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 1 dataset id", async () => {
				try {
					await facade.addDataset("_ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 2 dataset id", async () => {
				try {
					await facade.addDataset("ubc_", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 3 dataset id", async () => {
				try {
					await facade.addDataset("u_b_c", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 4 dataset id", async () => {
				try {
					await facade.addDataset("_ubc_", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 5 dataset id", async () => {
				try {
					await facade.addDataset("_im_just_trying_to_pass_the_tests_", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a underscore 6 dataset id", async () => {
				try {
					await facade.addDataset("_", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - underscore");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject with a duplicate dataset id", async () => {
				try {
					const result = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc"]);
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - duplicate");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});
		});

		describe("contentTests", async () => {
			let facade: IInsightFacade;
			let sections: string;
			let sect1: string;
			let sect2: string;
			let sect3: string;

			beforeEach(async function () {
				await clearDisk();
				facade = new InsightFacade();
			});

			it("should add successfully - one valid section", async () => {
				sections = await getContentFromArchives("oneValidSection.zip");
				try {
					const result = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc"]);
				} catch (_err) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should add successfully - at LEAST one valid section", async () => {
				sections = await getContentFromArchives("oneInvalidOneValid.zip");
				try {
					const result = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc"]);
				} catch (_err) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should add successfully - empty string for subject", async () => {
				sections = await getContentFromArchives("validEmptySubjectField.zip");
				try {
					const result = await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect(result).to.have.members(["ubc"]);
				} catch (_err) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should add successfully - multiple sections", async () => {
				sect1 = await getContentFromArchives("biol121.zip");
				sect2 = await getContentFromArchives("cpsc310.zip");
				sect3 = await getContentFromArchives("japn100.zip");

				try {
					const res1 = await facade.addDataset("biol", sect1, InsightDatasetKind.Sections);
					expect(res1).to.have.members(["biol"]);
					const res2 = await facade.addDataset("cpsc", sect2, InsightDatasetKind.Sections);
					expect(res2).to.have.members(["biol", "cpsc"]);
					const res3 = await facade.addDataset("japn", sect3, InsightDatasetKind.Sections);
					expect(res3).to.have.members(["biol", "cpsc", "japn"]);
				} catch (_err) {
					expect.fail("Dataset should have been added successfully");
				}
			});

			it("should reject due to invalid content string", async () => {
				try {
					await facade.addDataset("ubc", "invalid lol", InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - invalid string");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to invalid (empty) content string", async () => {
				try {
					await facade.addDataset("ubc", "", InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - invalid string");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to no courses", async () => {
				sections = await getContentFromArchives("noCourses.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no courses");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to no courses folder", async () => {
				sections = await getContentFromArchives("noCoursesFolder.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no courses folder (courses is mispelled as corses)");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to no sections - the course AANB500", async () => {
				sections = await getContentFromArchives("noSections.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no sections");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to no sections - multiple empty courses", async () => {
				sections = await getContentFromArchives("multipleNoSections.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no sections");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to no result tag", async () => {
				sections = await getContentFromArchives("noResultTag.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no sections");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to missing query fields", async () => {
				sections = await getContentFromArchives("missingQueryFields.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - no sections");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to invalid JSON format", async () => {
				sections = await getContentFromArchives("invalidJSON.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - invalid JSON");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to an empty file", async () => {
				sections = await getContentFromArchives("emptyFile.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - empty file");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});

			it("should reject due to an empty zip", async () => {
				sections = await getContentFromArchives("emptyZip.zip");
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
					expect.fail("Error should have been thrown - empty zip");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});
		});

		describe("kindTests", async () => {
			let facade: IInsightFacade;
			let sections: string;

			before(async function () {
				sections = await getContentFromArchives("myCourses.zip");
			});

			beforeEach(async function () {
				await clearDisk();
				facade = new InsightFacade();
			});

			it("should reject due to invalid kind", async () => {
				try {
					await facade.addDataset("ubc", sections, InsightDatasetKind.Rooms);
					expect.fail("Error should have been thrown - invalid JSON");
				} catch (err) {
					expect(err).to.be.instanceOf(InsightError);
				}
			});
		});
	});

	describe("RemoveDataset", function () {
		let facade: IInsightFacade;
		let sections: string;

		before(async function () {
			sections = await getContentFromArchives("myCourses.zip");
		});

		beforeEach(async function () {
			await clearDisk();
			facade = new InsightFacade();
		});

		it("should successfully remove the dataset", async () => {
			try {
				await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
				await facade.addDataset("sfu", sections, InsightDatasetKind.Sections);
				const result = await facade.removeDataset("ubc");
				expect(result).to.be.equal("ubc");
			} catch (_error) {
				expect.fail("Dataset should have been removed successfully");
			}
		});

		it("should reject deletion of non-existent dataset", async () => {
			try {
				await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
				await facade.removeDataset("sfu");
				expect.fail("Error should have been thrown - non-existent dataset removed");
			} catch (err) {
				expect(err).to.be.instanceOf(NotFoundError);
			}
		});

		it("should reject empty deletion input", async () => {
			try {
				await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
				await facade.removeDataset("");
				expect.fail("Error should have been thrown - empty deletion input");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
			}
		});

		it("should reject whitespace deletion input", async () => {
			try {
				await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
				await facade.removeDataset(" ");
				expect.fail("Error should have been thrown - whitespace deletion input");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
			}
		});

		it("should reject underscore deletion input", async () => {
			try {
				await facade.addDataset("ubc", sections, InsightDatasetKind.Sections);
				await facade.removeDataset("ubc_");
				expect.fail("Error should have been thrown - underscore deletion input");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
			}
		});
	});

	describe("ListDatasets", function () {
		let sect1: string;
		let sect2: string;
		let sect3: string;
		let invalidSect: string;
		let facade: IInsightFacade;

		before(async function () {
			sect1 = await getContentFromArchives("cpsc310.zip");
			sect2 = await getContentFromArchives("japn100.zip");
			sect3 = await getContentFromArchives("biol121.zip");
			invalidSect = await getContentFromArchives("noCourses.zip");
		});

		beforeEach(async function () {
			await clearDisk();
			facade = new InsightFacade();
		});

		it("should list empty dataset", async () => {
			try {
				expect(facade.listDatasets()).to.become([]);
			} catch (_error) {
				expect.fail("Dataset should have been listed successfully");
			}
		});

		it("should list multiple datasets", async () => {
			try {
				await facade.addDataset("cpsc", sect1, InsightDatasetKind.Sections);
				await facade.addDataset("japn", sect2, InsightDatasetKind.Sections);
				await facade.addDataset("biol", sect3, InsightDatasetKind.Sections);
				expect(facade.listDatasets()).to.become([
					{
						id: "cpsc",
						kind: InsightDatasetKind.Sections,
						numRows: 39,
					},
					{
						id: "japn",
						kind: InsightDatasetKind.Sections,
						numRows: 164,
					},
					{
						id: "biol",
						kind: InsightDatasetKind.Sections,
						numRows: 104,
					},
				]);
			} catch (_error) {
				expect.fail("Datasets should have been listed successfully");
			}
		});

		it("should list multiple datasets - one is removed before the list call", async () => {
			try {
				await facade.addDataset("cpsc", sect1, InsightDatasetKind.Sections);
				await facade.addDataset("japn", sect2, InsightDatasetKind.Sections);
				await facade.addDataset("biol", sect3, InsightDatasetKind.Sections);
				await facade.removeDataset("cpsc");
				expect(facade.listDatasets()).to.become([
					{
						id: "japn",
						kind: InsightDatasetKind.Sections,
						numRows: 164,
					},
					{
						id: "biol",
						kind: InsightDatasetKind.Sections,
						numRows: 104,
					},
				]);
			} catch (_error) {
				expect.fail("Datasets should have been listed successfully");
			}
		});

		it("should list empty dataset - invalid addDataset (underscore id)", async () => {
			try {
				await facade.addDataset("cp_sc", sect1, InsightDatasetKind.Sections);
				expect.fail("addDataset should have thrown an error");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
				expect(facade.listDatasets()).to.become([]);
			}
		});

		it("should list empty dataset - invalid addDataset (invalid section)", async () => {
			try {
				await facade.addDataset("cpsc", invalidSect, InsightDatasetKind.Sections);
				expect.fail("addDataset should have thrown an error");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
				expect(facade.listDatasets()).to.become([]);
			}
		});

		it("should list multiple datasets - one is an invalid addDataset", async () => {
			try {
				await facade.addDataset("japn", sect2, InsightDatasetKind.Sections);
				await facade.addDataset("biol", sect3, InsightDatasetKind.Sections);
				await facade.addDataset("cp_sc", invalidSect, InsightDatasetKind.Sections);
				expect.fail("addDataset should have thrown an error");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
				expect(facade.listDatasets()).to.become([
					{
						id: "japn",
						kind: InsightDatasetKind.Sections,
						numRows: 164,
					},
					{
						id: "biol",
						kind: InsightDatasetKind.Sections,
						numRows: 104,
					},
				]);
			}
		});

		it("should list multiple datasets - doesnt add duplicate", async () => {
			try {
				await facade.addDataset("cpsc", sect1, InsightDatasetKind.Sections);
				await facade.addDataset("japn", sect2, InsightDatasetKind.Sections);
				await facade.addDataset("biol", sect3, InsightDatasetKind.Sections);
				expect(facade.listDatasets()).to.become([
					{
						id: "cpsc",
						kind: InsightDatasetKind.Sections,
						numRows: 39,
					},
					{
						id: "japn",
						kind: InsightDatasetKind.Sections,
						numRows: 164,
					},
					{
						id: "biol",
						kind: InsightDatasetKind.Sections,
						numRows: 104,
					},
				]);
				await facade.addDataset("cpsc", sect1, InsightDatasetKind.Sections);
				expect.fail("addDataset should have failed with duplicate dataset id");
			} catch (err) {
				expect(err).to.be.instanceOf(InsightError);
				expect(facade.listDatasets()).to.become([
					{
						id: "cpsc",
						kind: InsightDatasetKind.Sections,
						numRows: 39,
					},
					{
						id: "japn",
						kind: InsightDatasetKind.Sections,
						numRows: 164,
					},
					{
						id: "biol",
						kind: InsightDatasetKind.Sections,
						numRows: 104,
					},
				]);
			}
		});
	});

	describe("PerformQuery", function () {
		let facade: IInsightFacade;
		let sections: string;
		let courses: string;

		/**
		 * Loads the TestQuery specified in the test name and asserts the behaviour of performQuery.
		 *
		 * Note: the 'this' parameter is automatically set by Mocha and contains information about the test.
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
			facade = new InsightFacade();
			sections = await getContentFromArchives("pair.zip");
			courses = await getContentFromArchives("myCourses.zip");

			// Add the datasets to InsightFacade once.
			// Will *fail* if there is a problem reading ANY dataset.
			const loadDatasetPromises: Promise<string[]>[] = [
				facade.addDataset("sections", sections, InsightDatasetKind.Sections),
				facade.addDataset("courses", courses, InsightDatasetKind.Sections),
			];

			try {
				await Promise.all(loadDatasetPromises);
			} catch (err) {
				throw new Error(`In PerformQuery Before hook, dataset(s) failed to be added. \n${err}`);
			}
		});

		after(async function () {
			await clearDisk();
		});

		// Examples demonstrating how to test performQuery using the JSON Test Queries.
		// The relative path to the query file must be given in square brackets.
		it("[valid/complexQuery.json] complexQuery", checkQuery);
		it("[valid/doubleWildcard.json] doubleWildcard", checkQuery);
		it("[valid/exact1.json] exact1", checkQuery);
		it("[valid/exact5000.json] exact5000", checkQuery);
		it("[valid/leftWildcard.json] leftWildcard", checkQuery);
		it("[valid/logicOperators.json] logicOperators", checkQuery);
		it("[valid/noOrder.json] noOrder", checkQuery);
		it("[valid/noResults.json] noResults", checkQuery);
		it("[valid/oneColumn.json] oneColumn", checkQuery);
		it("[valid/orderByDept.json] orderByDept", checkQuery);
		it("[valid/rightWildcard.json] rightWildcard", checkQuery);
		it("[valid/simple.json] SELECT dept, avg WHERE avg > 97", checkQuery);

		it("[invalid/aloneWildcard.json] aloneWildcard", checkQuery);
		it("[invalid/andIsObject.json] andIsObject", checkQuery);
		it("[invalid/andTooManyKeys.json] andTooManyKeys", checkQuery);
		it("[invalid/emptyAnd.json] emptyAnd", checkQuery);
		it("[invalid/emptyColumns.json] emptyColumns", checkQuery);
		it("[invalid/emptyComparisonKey.json] emptyComparisonKey", checkQuery);
		it("[invalid/emptyEquals.json] emptyEquals", checkQuery);
		it("[invalid/emptyInput.json] emptyInput", checkQuery);
		it("[invalid/exact5001.json] exact5001", checkQuery);
		it("[invalid/inputIsNotObject.json] inputIsNotObject", checkQuery);
		it("[invalid/invalid.json] Query missing WHERE", checkQuery);
		it("[invalid/invalidColumn.json] invalidColumn", checkQuery);
		it("[invalid/invalidOrder.json] invalidOrder", checkQuery);
		it("[invalid/invalidQueryField.json] invalidQueryField", checkQuery);
		it("[invalid/lowercaseAnd.json] lowercaseAnd", checkQuery);
		it("[invalid/middleWildcard.json] middleWildcard", checkQuery);
		it("[invalid/multipleDatasets.json] multipleDatasets", checkQuery);
		it("[invalid/noOptions.json] noOptions", checkQuery);
		it("[invalid/notAddedDataset.json] notAddedDataset", checkQuery);
		it("[invalid/numForString.json] numForString", checkQuery);
		it("[invalid/resultTooLarge.json] resultTooLarge", checkQuery);
		it("[invalid/resultTooLargeNoConditions.json] resultTooLargeNoConditions", checkQuery);
		it("[invalid/stringForNum.json] stringForNum", checkQuery);
		it("[invalid/tripleWildcard.json] tripleWildcard", checkQuery);
	});
});
describe("C2 Tests", function () {
	testC2();
});
