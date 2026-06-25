import test from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { Catalog } from "../src/agentic-system/catalog";
import { routeUserRequest } from "../src/agentic-system/router";

const root = process.cwd();
const catalog = Catalog.load(path.join(root, "config", "use_cases.json"));

test("catalog contains all business domains and use cases", () => {
  assert.deepEqual([...catalog.domainIds].sort(), ["edd", "relationship", "xshipDownload", "xshipReport"]);
  assert.equal(catalog.useCases.length, 17);
  assert.ok(catalog.byUseCaseId.has("eddExportDetailInternal"));
  assert.ok(catalog.byUseCaseId.has("XShipFee"));
  assert.ok(catalog.byUseCaseId.has("xshipDownloadActivityAbaRollup"));
  assert.ok(catalog.byUseCaseId.has("xshiFileABAGroup"));
});

test("routes EDD detail export", () => {
  const routed = routeUserRequest(
    {
      question: "Please export the EDD detail report for 2026 Q1 as csv.",
      requester: { userId: "u-1" },
      period: "2026-Q1",
      format: "csv"
    },
    catalog
  );

  assert.equal(routed.requiresUserInput, false);
  assert.equal((routed.routing as { domainId: string }).domainId, "edd");
  assert.equal((routed.routing as { useCaseId: string }).useCaseId, "eddExportDetailReport");
});

test("routes XShip Activity ABA rollup download", () => {
  const decision = catalog.classify("Create the XShip activity ABA rollup download for May.", {
    requester: { userId: "u-1" },
    period: "2026-05",
    format: "xlsx"
  });

  assert.equal(decision.useCase.domainId, "xshipDownload");
  assert.equal(decision.useCase.id, "xshipDownloadActivityAbaRollup");
  assert.equal(decision.useCase.orchestrationRequired, true);
});

test("routes Relationship ABA group", () => {
  const decision = catalog.classify("I need the Relationship xshi file ABA group report.", {
    requester: { userId: "u-1" }
  });

  assert.equal(decision.useCase.domainId, "relationship");
  assert.equal(decision.useCase.id, "xshiFileABAGroup");
});

test("detects missing required parameters", () => {
  const decision = catalog.classify("Export EDD summary report as csv.", {
    requester: { userId: "u-1" }
  });

  assert.equal(decision.useCase.id, "eddExportSummaryReport");
  assert.deepEqual(decision.missingParameters, ["period", "format"]);
});
