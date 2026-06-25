import * as fs from "node:fs";
import * as path from "node:path";
import { JsonObject, RoutingDecision, RoutingPayload, UseCase } from "./types";

interface CatalogPayload {
  version?: string;
  domains: Array<{
    id: string;
    name: string;
    agent: string;
    description: string;
    useCases: Array<{
      id: string;
      name: string;
      description: string;
      keywords?: string[];
      requiredParameters?: string[];
      optionalParameters?: string[];
      operationId: string;
      apiPath: string;
      method?: string;
      analyticsProfile: string;
      reportTemplate: string;
      orchestration?: {
        required?: boolean;
        steps?: string[];
      };
    }>;
  }>;
}

export function normalizeIdentifier(value: string): string {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export class Catalog {
  readonly version: string;
  readonly useCases: UseCase[];
  readonly byUseCaseId: Map<string, UseCase>;
  readonly byName: Map<string, UseCase>;
  readonly byOperationId: Map<string, UseCase>;
  readonly byApiPath: Map<string, UseCase>;
  readonly domainIds: Set<string>;

  constructor(payload: CatalogPayload) {
    this.version = payload.version ?? "unknown";
    this.useCases = payload.domains.flatMap((domain) =>
      domain.useCases.map((useCase) => ({
        domainId: domain.id,
        domainName: domain.name,
        domainAgent: domain.agent,
        id: useCase.id,
        name: useCase.name,
        description: useCase.description,
        keywords: useCase.keywords ?? [],
        requiredParameters: useCase.requiredParameters ?? [],
        optionalParameters: useCase.optionalParameters ?? [],
        operationId: useCase.operationId,
        apiPath: useCase.apiPath,
        method: (useCase.method ?? "POST").toUpperCase(),
        analyticsProfile: useCase.analyticsProfile,
        reportTemplate: useCase.reportTemplate,
        orchestrationRequired: Boolean(useCase.orchestration?.required),
        orchestrationSteps: useCase.orchestration?.steps ?? [useCase.id]
      }))
    );
    this.byUseCaseId = new Map(this.useCases.map((useCase) => [useCase.id, useCase]));
    this.byName = new Map(this.useCases.map((useCase) => [useCase.name, useCase]));
    this.byOperationId = new Map(this.useCases.map((useCase) => [useCase.operationId, useCase]));
    this.byApiPath = new Map(this.useCases.map((useCase) => [useCase.apiPath, useCase]));
    this.domainIds = new Set(this.useCases.map((useCase) => useCase.domainId));
  }

  static load(catalogPath = defaultCatalogPath()): Catalog {
    const source = fs.readFileSync(catalogPath, "utf8");
    return new Catalog(JSON.parse(source) as CatalogPayload);
  }

  resolveUseCase(identifier: string): UseCase {
    const direct =
      this.byUseCaseId.get(identifier) ??
      this.byName.get(identifier) ??
      this.byOperationId.get(identifier) ??
      this.byApiPath.get(identifier);
    if (direct) {
      return direct;
    }

    const normalized = normalizeIdentifier(identifier);
    const matched = this.useCases.find((useCase) =>
      [useCase.id, useCase.name, useCase.operationId]
        .map(normalizeIdentifier)
        .includes(normalized)
    );
    if (!matched) {
      throw new Error(`Unknown use case or operation: ${identifier}`);
    }
    return matched;
  }

  resolveApiPath(apiPath: string): UseCase {
    const useCase = this.byApiPath.get(apiPath);
    if (!useCase) {
      throw new Error(`Unknown API path: ${apiPath}`);
    }
    return useCase;
  }

  classify(text: string, request: JsonObject = {}): RoutingDecision {
    if (!text.trim()) {
      throw new Error("Cannot classify an empty request");
    }

    const normalizedText = normalizeIdentifier(text);
    const [score, useCase] = this.useCases
      .map((candidate): [number, UseCase] => [this.score(candidate, normalizedText), candidate])
      .sort((left, right) => right[0] - left[0] || right[1].name.length - left[1].name.length)[0];

    if (score <= 0) {
      throw new Error(`Could not map request to a known use case: ${text}`);
    }

    return {
      useCase,
      confidence: Math.min(0.99, Math.max(0.15, score / 130)),
      missingParameters: this.missingParameters(useCase, request)
    };
  }

  missingParameters(useCase: UseCase, request: JsonObject): string[] {
    return useCase.requiredParameters.filter((parameter) => !this.hasParameter(request, parameter));
  }

  toRoutingPayload(decision: RoutingDecision): RoutingPayload {
    const useCase = decision.useCase;
    return {
      domainId: useCase.domainId,
      domainName: useCase.domainName,
      domainAgent: useCase.domainAgent,
      useCaseId: useCase.id,
      useCaseName: useCase.name,
      operationId: useCase.operationId,
      apiPath: useCase.apiPath,
      method: useCase.method,
      confidence: Number(decision.confidence.toFixed(3)),
      missingParameters: decision.missingParameters,
      orchestrationRequired: useCase.orchestrationRequired,
      orchestrationSteps: useCase.orchestrationSteps,
      analyticsProfile: useCase.analyticsProfile,
      reportTemplate: useCase.reportTemplate
    };
  }

  private score(useCase: UseCase, normalizedText: string): number {
    let score = 0;
    const textTokens = new Set(normalizedText.split(/\s+/).filter(Boolean));
    const nameTokens = new Set(normalizeIdentifier(useCase.name).split(/\s+/).filter(Boolean));
    const keywordTokens = new Set(
      useCase.keywords.flatMap((keyword) => normalizeIdentifier(keyword).split(/\s+/).filter(Boolean))
    );

    for (const name of [useCase.id, useCase.name, useCase.operationId].map(normalizeIdentifier)) {
      if (name && normalizedText.includes(name)) {
        score += 90 + name.split(/\s+/).length;
      }
    }

    const domainName = normalizeIdentifier(useCase.domainName);
    if (domainName && normalizedText.includes(domainName)) {
      score += 15;
    }

    for (const keyword of useCase.keywords.map(normalizeIdentifier)) {
      if (keyword && normalizedText.includes(keyword)) {
        score += 20 + keyword.split(/\s+/).length;
      }
    }

    if (nameTokens.size > 0 && [...nameTokens].every((token) => textTokens.has(token))) {
      score += 70 + nameTokens.size;
    } else {
      score += [...nameTokens].filter((token) => textTokens.has(token)).length * 3;
    }

    for (const token of ["export", "download", "rollup", "internal", "group", "quarter", "summary", "detail"]) {
      if (textTokens.has(token) && nameTokens.has(token)) {
        score += 45;
      } else if (textTokens.has(token) && !nameTokens.has(token) && !keywordTokens.has(token)) {
        score -= 120;
      }
    }

    return score;
  }

  private hasParameter(request: JsonObject, parameter: string): boolean {
    if (hasValue(request[parameter])) {
      return true;
    }
    const filters = request.filters;
    if (isRecord(filters) && hasValue(filters[parameter])) {
      return true;
    }
    const requester = request.requester;
    return parameter === "requester" && isRecord(requester) && Object.keys(requester).length > 0;
  }
}

export function defaultCatalogPath(): string {
  return process.env.USE_CASE_CATALOG_PATH ?? path.resolve(process.cwd(), "config", "use_cases.json");
}

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
}
