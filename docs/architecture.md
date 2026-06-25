# Production AWS Bedrock Agentic System

## Goals

The system accepts natural-language user questions, maps them to one of four
business domains, selects the exact use case, performs one or more API tasks,
analyzes the results, transforms the analysis into a final report, and sends the
report back to the user.

The implementation uses TypeScript Lambda functions and Terraform-managed AWS
infrastructure. The design follows current Amazon Bedrock capabilities: Agents can orchestrate
foundation models, APIs, knowledge bases, and user conversations; action groups
define the API operations an agent can invoke; action group fulfillment can use
Lambda or return-control; Flows connect prompt, agent, Lambda, condition,
iterator/collector, S3, and output nodes; deployed flows and agents should use
immutable versions behind aliases.

AWS references used while creating this scaffold:

- https://docs.aws.amazon.com/bedrock/latest/userguide/agents.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/agents-action-create.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/agents-api-schema.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/agents-lambda.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/flows.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/flows-nodes.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/flows-deploy.html
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/bedrockagent_agent
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/bedrockagent_agent_action_group
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/bedrockagent_agent_collaborator
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/bedrockagent_flow

## Agent Responsibilities

### RequestSupervisorAgent

Owns the conversation and routes requests. It never calls domain APIs directly.

Responsibilities:

- Classify the request into `EDD`, `XShipReport`, `XShipDownload`, or
  `Relationship`.
- Select the specific use case from `config/use_cases.json`.
- Ask for missing required parameters.
- Decide whether a single API call is enough or whether the use case requires a
  task orchestration plan.
- Delegate execution to the correct domain agent.
- Pass raw results to analytics and reporting.

Terraform deploys this agent with `agent_collaboration = "SUPERVISOR_ROUTER"`
and registers the four domain agents as Bedrock collaborators.

### Domain Task Agents

Each domain agent owns only one business surface:

- `EddTaskAgent`
- `XShipReportTaskAgent`
- `XShipDownloadTaskAgent`
- `RelationshipTaskAgent`

Responsibilities:

- Select the action group operation for the target use case.
- Preserve user filters, periods, entity IDs, output format, and requester
  metadata.
- Execute single-step or multi-step task plans through the shared action
  dispatcher Lambda.
- Return structured task results, warnings, data quality notes, and trace IDs.

### AnalyticsAgent

Transforms raw domain results into report-ready insights.

Responsibilities:

- Validate task result completeness.
- Merge multiple task results for orchestrated use cases.
- Calculate metrics, counts, deltas, anomalies, totals, and summaries.
- Produce a structured `analytics_result` payload.

### ReportDeliveryAgent

Formats and delivers final user-facing output.

Responsibilities:

- Render reports in Markdown, JSON, CSV manifest, or downloadable artifact form.
- Store long reports or generated files in S3.
- Send delivery notifications through email, portal callback, or API integration.
- Return delivery metadata to the caller.

## Flow

`UserRequestOrchestrationFlow` decouples the end-to-end process:

1. `FlowInputNode` receives the user request object.
2. `NormalizeAndRoute` Lambda normalizes the prompt and classifies the target
   domain/use case using the catalog.
3. `RequestSupervisorAgent` receives routing context and delegates to the correct
   collaborator domain agent.
4. The selected domain agent invokes the matching action group operation.
5. `AnalyticsProcessor` Lambda produces report-ready insights.
6. `ReportPublisher` Lambda renders and delivers the final report.
7. `FlowOutputNode` returns delivery status and the final report summary.

For multi-turn cases, domain agents can pause the flow to request missing user
input before execution continues.

## Orchestration Rules

The source of truth for orchestration is `config/use_cases.json`.

Each use case declares:

- `domainId`
- `useCaseId`
- exact user-facing `name`
- routing keywords
- required and optional parameters
- action group operation ID
- API path
- analytics profile
- report template
- whether orchestration is required
- orchestration steps, when applicable

Examples:

- `eddExportSummaryReport` runs summary retrieval before export packaging.
- `eddExportDetailReport` runs detail retrieval before export packaging.
- `eddExportDetailInternal` adds an internal-enrichment step before export.
- `XShipFee` composes fee detail and fee summary results.
- `currentQuarter` resolves quarter metadata before fetching quarter-sensitive
  fee summary data.
- `xshipDownloadActivityAbaRollup` validates period criteria, downloads ABA
  activity, then performs rollup.
- `xshiFileABAGroup` resolves the ABA group before retrieving ABA relationship
  files.

## Production Concerns

### Security

- Use least-privilege IAM roles for Bedrock agents, Bedrock flows, and Lambdas.
- Restrict Lambda action group invocation to the owning Bedrock agent ARN.
- Encrypt report artifacts and execution data with a customer managed KMS key.
- Keep API credentials in Secrets Manager or Parameter Store.
- Apply Bedrock Guardrails to prompt and report generation paths.
- Audit every request with `correlationId`, `requester.userId`, and `sessionId`.

### Reliability

- Use idempotency keys for export/download/report-generation requests.
- Store execution state and task results in DynamoDB for retry and traceability.
- Send long-running jobs through Step Functions or asynchronous Bedrock flow
  executions.
- Put all generated artifacts in S3 and return signed URLs only when authorized.
- Emit CloudWatch metrics for classification confidence, task latency, API
  errors, report failures, and user reprompts.

### Observability

- Enable Bedrock trace while testing and targeted production diagnostics.
- Propagate `correlationId` through Bedrock, Lambda, API calls, analytics, and
  report delivery.
- Log structured JSON, never raw confidential report contents unless explicitly
  allowed by compliance policy.

### Release Strategy

- Test against the Bedrock `TSTALIASID` and draft flow during development.
- Publish immutable agent and flow versions for release candidates.
- Route production traffic through aliases.
- Roll back by repointing aliases to a previous version.

## Deployment

Terraform lives in `infra/terraform` and deploys:

- Node.js 20 Lambda functions compiled from `src/**/*.ts`.
- IAM roles for Lambda, Bedrock agents, and Bedrock flows.
- Four domain Bedrock agents with OpenAPI action groups.
- A supervisor Bedrock agent with four collaborator agents.
- A Bedrock flow that invokes router, supervisor, analytics, publisher, and
  output nodes.

Build and deploy:

```powershell
npm install
npm run build
cd infra/terraform
terraform init
terraform plan -var-file terraform.tfvars
terraform apply -var-file terraform.tfvars
```
