/**
 * Every service a project can connect to, described as data: its category, logo, the fields its
 * connection asks for and what a destination writes to. The screens are built from this list, so
 * adding a service means adding an entry here (and its words in the translations).
 */

export type ConnectorCategory =
  | "queues"
  | "aws"
  | "google"
  | "azure"
  | "analytics"
  | "observability"
  | "realtime"
  | "databases"
  | "messaging"
  | "generic";

export const CATEGORIES: readonly ConnectorCategory[] = [
  "queues",
  "aws",
  "google",
  "azure",
  "analytics",
  "observability",
  "realtime",
  "databases",
  "messaging",
  "generic",
];

export type FieldKey =
  | "bootstrapServers"
  | "securityProtocol"
  | "saslMechanism"
  | "username"
  | "password"
  | "apiKey"
  | "apiSecret"
  | "url"
  | "host"
  | "port"
  | "database"
  | "vhost"
  | "tls"
  | "token"
  | "region"
  | "accessKeyId"
  | "secretAccessKey"
  | "gcpProjectId"
  | "serviceAccountJson"
  | "connectionString"
  | "namespace"
  | "accountName"
  | "workspaceUrl"
  | "appId"
  | "cluster"
  | "site"
  | "webhookUrl"
  | "botToken"
  | "chatId"
  | "warehouse"
  | "organization";

export interface FieldSpec {
  type: "text" | "password" | "number" | "select" | "switch" | "textarea";
  /** Secret values are written but never shown again or exported. */
  secret?: boolean;
  required?: boolean;
  placeholder?: string;
  options?: readonly string[];
  defaultValue?: string | number | boolean;
}

/** The fields every service draws from: the same label and control wherever they appear. */
export const FIELDS: Record<FieldKey, FieldSpec> = {
  bootstrapServers: { type: "text", required: true, placeholder: "broker1:9092,broker2:9092" },
  securityProtocol: {
    type: "select",
    options: ["PLAINTEXT", "SSL", "SASL_PLAINTEXT", "SASL_SSL"],
    defaultValue: "SASL_SSL",
  },
  saslMechanism: {
    type: "select",
    options: ["PLAIN", "SCRAM-SHA-256", "SCRAM-SHA-512"],
    defaultValue: "PLAIN",
  },
  username: { type: "text" },
  password: { type: "password", secret: true },
  apiKey: { type: "password", secret: true, required: true },
  apiSecret: { type: "password", secret: true },
  url: { type: "text", required: true, placeholder: "https://" },
  host: { type: "text", required: true, placeholder: "localhost" },
  port: { type: "number" },
  database: { type: "text", required: true },
  vhost: { type: "text", placeholder: "/", defaultValue: "/" },
  tls: { type: "switch", defaultValue: true },
  token: { type: "password", secret: true, required: true },
  region: {
    type: "select",
    options: [
      "us-east-1",
      "us-east-2",
      "us-west-1",
      "us-west-2",
      "sa-east-1",
      "eu-west-1",
      "eu-central-1",
      "ap-southeast-1",
      "ap-northeast-1",
    ],
    defaultValue: "us-east-1",
  },
  accessKeyId: { type: "text", required: true, placeholder: "AKIA…" },
  secretAccessKey: { type: "password", secret: true, required: true },
  gcpProjectId: { type: "text", required: true, placeholder: "mi-proyecto-123" },
  serviceAccountJson: {
    type: "textarea",
    secret: true,
    required: true,
    placeholder: '{ "type": "service_account", … }',
  },
  connectionString: { type: "password", secret: true, required: true },
  namespace: { type: "text", required: true, placeholder: "mi-espacio.servicebus.windows.net" },
  accountName: { type: "text", required: true },
  workspaceUrl: { type: "text", required: true, placeholder: "https://" },
  appId: { type: "text", required: true },
  cluster: { type: "text", required: true, placeholder: "us2" },
  site: {
    type: "select",
    options: ["datadoghq.com", "us3.datadoghq.com", "us5.datadoghq.com", "datadoghq.eu"],
    defaultValue: "datadoghq.com",
  },
  webhookUrl: { type: "password", secret: true, required: true, placeholder: "https://" },
  botToken: { type: "password", secret: true, required: true },
  chatId: { type: "text", required: true },
  warehouse: { type: "text", required: true },
  organization: { type: "text", required: true },
};

/** What a destination of the service writes to, named as the service names it. */
export type TargetKind =
  | "topic"
  | "queue"
  | "stream"
  | "exchange"
  | "subject"
  | "channel"
  | "table"
  | "index"
  | "bucket"
  | "eventBus"
  | "dataSource"
  | "measurement"
  | "collection"
  | "path"
  | "event"
  | "function";

export type Format = "JSON" | "NDJSON" | "CSV" | "AVRO" | "PARQUET";

export interface Connector {
  kind: string;
  /** The service's own name, not translated. */
  name: string;
  category: ConnectorCategory;
  /** Simple Icons slug, or null for the category icon. */
  logo: string | null;
  /** Brand color for the logo on hover. */
  color?: string;
  fields: readonly FieldKey[];
  target: TargetKind;
  targetPlaceholder: string;
  formats: readonly Format[];
  /** Whether events can be grouped by a field's value (Kafka keys, Kinesis partition keys…). */
  partitioned?: boolean;
  /** Whether it sends events in groups instead of one by one. */
  batched?: boolean;
}

const KAFKA_FIELDS: readonly FieldKey[] = [
  "bootstrapServers",
  "securityProtocol",
  "saslMechanism",
  "username",
  "password",
];
const AWS_FIELDS: readonly FieldKey[] = ["region", "accessKeyId", "secretAccessKey"];
const GCP_FIELDS: readonly FieldKey[] = ["gcpProjectId", "serviceAccountJson"];
const SQL_FIELDS: readonly FieldKey[] = ["host", "port", "database", "username", "password", "tls"];
const QUEUE_FORMATS: readonly Format[] = ["JSON", "AVRO", "CSV"];
const FILE_FORMATS: readonly Format[] = ["NDJSON", "CSV", "PARQUET"];

export const CONNECTORS: readonly Connector[] = [
  // Queues and messaging
  {
    kind: "KAFKA",
    name: "Apache Kafka",
    category: "queues",
    logo: "apachekafka",
    fields: KAFKA_FIELDS,
    target: "topic",
    targetPlaceholder: "lecturas",
    formats: QUEUE_FORMATS,
    partitioned: true,
  },
  {
    kind: "CONFLUENT",
    name: "Confluent Cloud",
    category: "queues",
    logo: "apachekafka",
    fields: ["bootstrapServers", "apiKey", "apiSecret"],
    target: "topic",
    targetPlaceholder: "lecturas",
    formats: QUEUE_FORMATS,
    partitioned: true,
  },
  {
    kind: "REDPANDA",
    name: "Redpanda",
    category: "queues",
    logo: null,
    color: "#E2401B",
    fields: KAFKA_FIELDS,
    target: "topic",
    targetPlaceholder: "lecturas",
    formats: QUEUE_FORMATS,
    partitioned: true,
  },
  {
    kind: "RABBITMQ",
    name: "RabbitMQ",
    category: "queues",
    logo: "rabbitmq",
    color: "#FF6600",
    fields: ["host", "port", "vhost", "username", "password", "tls"],
    target: "exchange",
    targetPlaceholder: "eventos",
    formats: QUEUE_FORMATS,
  },
  {
    kind: "NATS",
    name: "NATS",
    category: "queues",
    logo: "natsdotio",
    color: "#27AAE1",
    fields: ["url", "token"],
    target: "subject",
    targetPlaceholder: "sensores.lecturas",
    formats: ["JSON", "AVRO"],
  },
  {
    kind: "REDIS",
    name: "Redis Streams",
    category: "queues",
    logo: "redis",
    color: "#FF4438",
    fields: ["host", "port", "password", "tls"],
    target: "stream",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  {
    kind: "PULSAR",
    name: "Apache Pulsar",
    category: "queues",
    logo: "apachepulsar",
    color: "#188FFF",
    fields: ["url", "token"],
    target: "topic",
    targetPlaceholder: "persistent://public/default/lecturas",
    formats: QUEUE_FORMATS,
    partitioned: true,
  },
  {
    kind: "ACTIVEMQ",
    name: "ActiveMQ",
    category: "queues",
    logo: null,
    fields: ["url", "username", "password"],
    target: "queue",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  {
    kind: "MQTT",
    name: "Broker MQTT",
    category: "queues",
    logo: "mqtt",
    color: "#660066",
    fields: ["url", "username", "password"],
    target: "topic",
    targetPlaceholder: "casa/salon/temperatura",
    formats: ["JSON"],
  },
  {
    kind: "ZEROMQ",
    name: "ZeroMQ",
    category: "queues",
    logo: "zeromq",
    color: "#DF0000",
    fields: ["url"],
    target: "topic",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  // AWS
  {
    kind: "KINESIS",
    name: "Amazon Kinesis",
    category: "aws",
    logo: "amazonwebservices",
    color: "#FF9900",
    fields: AWS_FIELDS,
    target: "stream",
    targetPlaceholder: "lecturas",
    formats: ["JSON", "CSV"],
    partitioned: true,
    batched: true,
  },
  {
    kind: "FIREHOSE",
    name: "Amazon Data Firehose",
    category: "aws",
    logo: "amazonwebservices",
    color: "#FF9900",
    fields: AWS_FIELDS,
    target: "stream",
    targetPlaceholder: "lecturas-a-s3",
    formats: ["JSON", "CSV"],
    batched: true,
  },
  {
    kind: "SQS",
    name: "Amazon SQS",
    category: "aws",
    logo: "amazonsqs",
    color: "#FF4F8B",
    fields: AWS_FIELDS,
    target: "queue",
    targetPlaceholder: "https://sqs.us-east-1.amazonaws.com/123/lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "SNS",
    name: "Amazon SNS",
    category: "aws",
    logo: "amazonwebservices",
    color: "#FF9900",
    fields: AWS_FIELDS,
    target: "topic",
    targetPlaceholder: "arn:aws:sns:us-east-1:123:lecturas",
    formats: ["JSON"],
  },
  {
    kind: "EVENTBRIDGE",
    name: "Amazon EventBridge",
    category: "aws",
    logo: "amazonwebservices",
    color: "#FF9900",
    fields: AWS_FIELDS,
    target: "eventBus",
    targetPlaceholder: "default",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "S3",
    name: "Amazon S3",
    category: "aws",
    logo: "amazons3",
    color: "#569A31",
    fields: AWS_FIELDS,
    target: "bucket",
    targetPlaceholder: "mi-bucket/lecturas/",
    formats: FILE_FORMATS,
    batched: true,
  },
  {
    kind: "LAMBDA",
    name: "AWS Lambda",
    category: "aws",
    logo: "awslambda",
    color: "#FF9900",
    fields: AWS_FIELDS,
    target: "function",
    targetPlaceholder: "procesar-lectura",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "DYNAMODB",
    name: "Amazon DynamoDB",
    category: "aws",
    logo: "amazondynamodb",
    color: "#4053D6",
    fields: AWS_FIELDS,
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  // Google Cloud
  {
    kind: "PUBSUB",
    name: "Google Pub/Sub",
    category: "google",
    logo: "googlepubsub",
    color: "#4285F4",
    fields: GCP_FIELDS,
    target: "topic",
    targetPlaceholder: "lecturas",
    formats: ["JSON", "AVRO"],
    partitioned: true,
    batched: true,
  },
  {
    kind: "BIGQUERY",
    name: "BigQuery",
    category: "google",
    logo: "googlebigquery",
    color: "#669DF6",
    fields: GCP_FIELDS,
    target: "table",
    targetPlaceholder: "analitica.lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "GCS",
    name: "Cloud Storage",
    category: "google",
    logo: "googlecloudstorage",
    color: "#4285F4",
    fields: GCP_FIELDS,
    target: "bucket",
    targetPlaceholder: "mi-bucket/lecturas/",
    formats: FILE_FORMATS,
    batched: true,
  },
  {
    kind: "FIREBASE",
    name: "Firebase Realtime Database",
    category: "google",
    logo: "firebase",
    color: "#DD2C00",
    fields: ["url", "serviceAccountJson"],
    target: "path",
    targetPlaceholder: "/lecturas",
    formats: ["JSON"],
  },
  // Azure
  {
    kind: "EVENT_HUBS",
    name: "Azure Event Hubs",
    category: "azure",
    logo: "microsoftazure",
    color: "#0078D4",
    fields: ["namespace", "connectionString"],
    target: "stream",
    targetPlaceholder: "lecturas",
    formats: ["JSON", "AVRO"],
    partitioned: true,
    batched: true,
  },
  {
    kind: "SERVICE_BUS",
    name: "Azure Service Bus",
    category: "azure",
    logo: "microsoftazure",
    color: "#0078D4",
    fields: ["namespace", "connectionString"],
    target: "queue",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "AZURE_BLOB",
    name: "Azure Blob Storage",
    category: "azure",
    logo: "microsoftazure",
    color: "#0078D4",
    fields: ["accountName", "connectionString"],
    target: "bucket",
    targetPlaceholder: "lecturas/",
    formats: FILE_FORMATS,
    batched: true,
  },
  {
    kind: "AZURE_DATA_EXPLORER",
    name: "Azure Data Explorer",
    category: "azure",
    logo: "azuredataexplorer",
    color: "#0078D4",
    fields: ["url", "database", "connectionString"],
    target: "table",
    targetPlaceholder: "Lecturas",
    formats: ["JSON", "CSV"],
    batched: true,
  },
  // Analytics and time series
  {
    kind: "TINYBIRD",
    name: "Tinybird",
    category: "analytics",
    logo: null,
    color: "#27F795",
    fields: ["url", "token"],
    target: "dataSource",
    targetPlaceholder: "lecturas",
    formats: ["NDJSON"],
    batched: true,
  },
  {
    kind: "CLICKHOUSE",
    name: "ClickHouse",
    category: "analytics",
    logo: "clickhouse",
    color: "#FFCC01",
    fields: ["url", "database", "username", "password"],
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["NDJSON", "CSV"],
    batched: true,
  },
  {
    kind: "INFLUXDB",
    name: "InfluxDB",
    category: "analytics",
    logo: "influxdb",
    color: "#22ADF6",
    fields: ["url", "organization", "token"],
    target: "measurement",
    targetPlaceholder: "temperatura",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "TIMESCALE",
    name: "TimescaleDB",
    category: "analytics",
    logo: "timescale",
    color: "#FDB515",
    fields: SQL_FIELDS,
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "ELASTICSEARCH",
    name: "Elasticsearch",
    category: "analytics",
    logo: "elasticsearch",
    color: "#005571",
    fields: ["url", "apiKey"],
    target: "index",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "OPENSEARCH",
    name: "OpenSearch",
    category: "analytics",
    logo: "opensearch",
    color: "#005EB8",
    fields: ["url", "username", "password"],
    target: "index",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "SNOWFLAKE",
    name: "Snowflake",
    category: "analytics",
    logo: "snowflake",
    color: "#29B5E8",
    fields: ["accountName", "warehouse", "database", "username", "password"],
    target: "table",
    targetPlaceholder: "LECTURAS",
    formats: ["JSON", "CSV"],
    batched: true,
  },
  {
    kind: "DATABRICKS",
    name: "Databricks",
    category: "analytics",
    logo: "databricks",
    color: "#FF3621",
    fields: ["workspaceUrl", "token"],
    target: "table",
    targetPlaceholder: "main.iot.lecturas",
    formats: ["JSON", "PARQUET"],
    batched: true,
  },
  {
    kind: "MIXPANEL",
    name: "Mixpanel",
    category: "analytics",
    logo: "mixpanel",
    color: "#7856FF",
    fields: ["token"],
    target: "event",
    targetPlaceholder: "Lectura recibida",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "POSTHOG",
    name: "PostHog",
    category: "analytics",
    logo: "posthog",
    color: "#F54E00",
    fields: ["url", "apiKey"],
    target: "event",
    targetPlaceholder: "lectura_recibida",
    formats: ["JSON"],
    batched: true,
  },
  // Observability
  {
    kind: "DATADOG",
    name: "Datadog",
    category: "observability",
    logo: "datadog",
    color: "#632CA6",
    fields: ["site", "apiKey"],
    target: "path",
    targetPlaceholder: "service:sensores",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "SPLUNK",
    name: "Splunk HEC",
    category: "observability",
    logo: "splunk",
    fields: ["url", "token"],
    target: "index",
    targetPlaceholder: "main",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "NEW_RELIC",
    name: "New Relic",
    category: "observability",
    logo: "newrelic",
    color: "#1CE783",
    fields: ["region", "apiKey"],
    target: "event",
    targetPlaceholder: "Lectura",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "LOKI",
    name: "Grafana Loki",
    category: "observability",
    logo: "grafana",
    color: "#F46800",
    fields: ["url", "username", "password"],
    target: "stream",
    targetPlaceholder: '{app="sensores"}',
    formats: ["JSON"],
    batched: true,
  },
  // Realtime
  {
    kind: "ABLY",
    name: "Ably",
    category: "realtime",
    logo: null,
    color: "#FF5416",
    fields: ["apiKey"],
    target: "channel",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  {
    kind: "PUSHER",
    name: "Pusher Channels",
    category: "realtime",
    logo: "pusher",
    color: "#300D4F",
    fields: ["appId", "apiKey", "apiSecret", "cluster"],
    target: "channel",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  {
    kind: "SUPABASE",
    name: "Supabase Realtime",
    category: "realtime",
    logo: "supabase",
    color: "#3FCF8E",
    fields: ["url", "apiKey"],
    target: "channel",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
  },
  {
    kind: "SOCKETIO",
    name: "Socket.IO",
    category: "realtime",
    logo: "socketdotio",
    fields: ["url", "token"],
    target: "event",
    targetPlaceholder: "lectura",
    formats: ["JSON"],
  },
  // Databases
  {
    kind: "POSTGRESQL",
    name: "PostgreSQL",
    category: "databases",
    logo: "postgresql",
    color: "#4169E1",
    fields: SQL_FIELDS,
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "MYSQL",
    name: "MySQL",
    category: "databases",
    logo: "mysql",
    color: "#4479A1",
    fields: SQL_FIELDS,
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "MONGODB",
    name: "MongoDB",
    category: "databases",
    logo: "mongodb",
    color: "#47A248",
    fields: ["connectionString", "database"],
    target: "collection",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "CASSANDRA",
    name: "Apache Cassandra",
    category: "databases",
    logo: "apachecassandra",
    color: "#1287B1",
    fields: ["host", "port", "username", "password"],
    target: "table",
    targetPlaceholder: "iot.lecturas",
    formats: ["JSON"],
    batched: true,
  },
  {
    kind: "COCKROACHDB",
    name: "CockroachDB",
    category: "databases",
    logo: "cockroachlabs",
    color: "#6933FF",
    fields: SQL_FIELDS,
    target: "table",
    targetPlaceholder: "lecturas",
    formats: ["JSON"],
    batched: true,
  },
  // Chat and alerts
  {
    kind: "SLACK",
    name: "Slack",
    category: "messaging",
    logo: "slack",
    color: "#4A154B",
    fields: ["webhookUrl"],
    target: "channel",
    targetPlaceholder: "#alertas",
    formats: ["JSON"],
  },
  {
    kind: "DISCORD",
    name: "Discord",
    category: "messaging",
    logo: "discord",
    color: "#5865F2",
    fields: ["webhookUrl"],
    target: "channel",
    targetPlaceholder: "alertas",
    formats: ["JSON"],
  },
  {
    kind: "TELEGRAM",
    name: "Telegram",
    category: "messaging",
    logo: "telegram",
    color: "#26A5E4",
    fields: ["botToken", "chatId"],
    target: "channel",
    targetPlaceholder: "@alertas",
    formats: ["JSON"],
  },
  // Generic and automation
  {
    kind: "HTTP",
    name: "HTTP",
    category: "generic",
    logo: null,
    fields: ["url", "token"],
    target: "path",
    targetPlaceholder: "/eventos",
    formats: ["JSON", "NDJSON"],
    batched: true,
  },
  {
    kind: "ZAPIER",
    name: "Zapier",
    category: "generic",
    logo: "zapier",
    color: "#FF4F00",
    fields: ["webhookUrl"],
    target: "event",
    targetPlaceholder: "lectura",
    formats: ["JSON"],
  },
  {
    kind: "N8N",
    name: "n8n",
    category: "generic",
    logo: "n8n",
    color: "#EA4B71",
    fields: ["webhookUrl"],
    target: "event",
    targetPlaceholder: "lectura",
    formats: ["JSON"],
  },
  {
    kind: "MAKE",
    name: "Make",
    category: "generic",
    logo: "make",
    color: "#6D00CC",
    fields: ["webhookUrl"],
    target: "event",
    targetPlaceholder: "lectura",
    formats: ["JSON"],
  },
];

const BY_KIND = new Map(CONNECTORS.map((connector) => [connector.kind, connector]));

export const connectorOf = (kind: string) => BY_KIND.get(kind);
