# AWS Bedrock Agentic Reporting System

Production TypeScript scaffold for a Bedrock-based agentic system that routes user questions
to the correct business use case, orchestrates API calls when needed, analyzes the
results, and returns final reports to the user.

## Business Domains

The system supports four top-level request types:

- `EDD`
- `XShipReport`
- `XShipDownload`
- `Relationship`

Their exact use case names are captured in [config/use_cases.json](config/use_cases.json).

## Architecture

The design decouples responsibilities into separate Bedrock agents and Lambda
tasks:

- `RequestSupervisorAgent` classifies the user request, validates required
  parameters, and routes work to collaborator domain agents.
- `EddTaskAgent`, `XShipReportTaskAgent`, `XShipDownloadTaskAgent`, and
  `RelationshipTaskAgent` own domain-specific tool/action selection.
- `AnalyticsAgent` converts raw task results into metrics, findings, quality
  notes, and report sections.
- `ReportDeliveryAgent` formats and sends the final report.
- `UserRequestOrchestrationFlow` wires intake, routing, task execution,
  analytics, rendering, and delivery through Bedrock Flow nodes.

See [docs/architecture.md](docs/architecture.md) for the full production design.

## Repository Layout

```text
bedrock/
  action-groups/       OpenAPI schemas for Bedrock Agent action groups
  agents/              Agent definitions and instructions
  flows/               Bedrock Flow definition
config/
  use_cases.json       Canonical business catalog and orchestration map
infra/
  terraform/           Terraform deployment for Lambda, IAM, Bedrock agents, and flow
src/
  agentic-system/      Shared TypeScript routing, dispatch, analytics, and report code
  lambdas/             TypeScript Lambda entrypoints
tests/                 TypeScript unit tests for catalog, routing, and dispatch behavior
```

## Local Validation

Install Node.js 20+ and npm, then run:

```powershell
npm install
npm test
```

The Terraform files can be formatted locally with:

```powershell
terraform fmt -recursive infra/terraform
```

## Deployment Notes

Terraform is intentionally parameterized. Before deploying, provide production
values for model IDs, KMS keys, API base URLs, and report delivery configuration.

```powershell
npm install
npm run build
cd infra/terraform
terraform init
terraform plan -var-file terraform.tfvars
terraform apply -var-file terraform.tfvars
```

The Bedrock definitions are built around current platform concepts: agents with
action groups, Lambda fulfillment, supervisor/collaborator routing, Bedrock Flow
nodes, and aliases for production traffic.
