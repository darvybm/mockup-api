import type { ComponentType, CSSProperties, SVGProps } from "react";
import LogoAmazondynamodb from "~icons/simple-icons/amazondynamodb";
import LogoAmazons3 from "~icons/simple-icons/amazons3";
import LogoAmazonsqs from "~icons/simple-icons/amazonsqs";
import LogoAmazonwebservices from "~icons/simple-icons/amazonwebservices";
import LogoApachecassandra from "~icons/simple-icons/apachecassandra";
import LogoApachekafka from "~icons/simple-icons/apachekafka";
import LogoApachepulsar from "~icons/simple-icons/apachepulsar";
import LogoAwslambda from "~icons/simple-icons/awslambda";
import LogoAzuredataexplorer from "~icons/simple-icons/azuredataexplorer";
import LogoClickhouse from "~icons/simple-icons/clickhouse";
import LogoCockroachlabs from "~icons/simple-icons/cockroachlabs";
import LogoDatabricks from "~icons/simple-icons/databricks";
import LogoDatadog from "~icons/simple-icons/datadog";
import LogoDiscord from "~icons/simple-icons/discord";
import LogoElasticsearch from "~icons/simple-icons/elasticsearch";
import LogoFirebase from "~icons/simple-icons/firebase";
import LogoGooglebigquery from "~icons/simple-icons/googlebigquery";
import LogoGooglecloudstorage from "~icons/simple-icons/googlecloudstorage";
import LogoGooglepubsub from "~icons/simple-icons/googlepubsub";
import LogoGrafana from "~icons/simple-icons/grafana";
import LogoInfluxdb from "~icons/simple-icons/influxdb";
import LogoMake from "~icons/simple-icons/make";
import LogoMicrosoftazure from "~icons/simple-icons/microsoftazure";
import LogoMixpanel from "~icons/simple-icons/mixpanel";
import LogoMongodb from "~icons/simple-icons/mongodb";
import LogoMqtt from "~icons/simple-icons/mqtt";
import LogoMysql from "~icons/simple-icons/mysql";
import LogoN8N from "~icons/simple-icons/n8n";
import LogoNatsdotio from "~icons/simple-icons/natsdotio";
import LogoNewrelic from "~icons/simple-icons/newrelic";
import LogoOpensearch from "~icons/simple-icons/opensearch";
import LogoPostgresql from "~icons/simple-icons/postgresql";
import LogoPosthog from "~icons/simple-icons/posthog";
import LogoPusher from "~icons/simple-icons/pusher";
import LogoRabbitmq from "~icons/simple-icons/rabbitmq";
import LogoRedis from "~icons/simple-icons/redis";
import LogoSlack from "~icons/simple-icons/slack";
import LogoSnowflake from "~icons/simple-icons/snowflake";
import LogoSocketdotio from "~icons/simple-icons/socketdotio";
import LogoSplunk from "~icons/simple-icons/splunk";
import LogoSupabase from "~icons/simple-icons/supabase";
import LogoTelegram from "~icons/simple-icons/telegram";
import LogoTimescale from "~icons/simple-icons/timescale";
import LogoZapier from "~icons/simple-icons/zapier";
import LogoZeromq from "~icons/simple-icons/zeromq";

import { cn } from "@/lib/cn";

import { CATEGORY_ICONS } from "./category-icons";
import type { Connector } from "./catalog";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/* Brand logos from Simple Icons (CC0). Each is imported on its own so only these are bundled. */
const LOGOS: Record<string, Icon> = {
  amazondynamodb: LogoAmazondynamodb,
  amazons3: LogoAmazons3,
  amazonsqs: LogoAmazonsqs,
  amazonwebservices: LogoAmazonwebservices,
  apachecassandra: LogoApachecassandra,
  apachekafka: LogoApachekafka,
  apachepulsar: LogoApachepulsar,
  awslambda: LogoAwslambda,
  azuredataexplorer: LogoAzuredataexplorer,
  clickhouse: LogoClickhouse,
  cockroachlabs: LogoCockroachlabs,
  databricks: LogoDatabricks,
  datadog: LogoDatadog,
  discord: LogoDiscord,
  elasticsearch: LogoElasticsearch,
  firebase: LogoFirebase,
  googlebigquery: LogoGooglebigquery,
  googlecloudstorage: LogoGooglecloudstorage,
  googlepubsub: LogoGooglepubsub,
  grafana: LogoGrafana,
  influxdb: LogoInfluxdb,
  make: LogoMake,
  microsoftazure: LogoMicrosoftazure,
  mixpanel: LogoMixpanel,
  mongodb: LogoMongodb,
  mqtt: LogoMqtt,
  mysql: LogoMysql,
  n8n: LogoN8N,
  natsdotio: LogoNatsdotio,
  newrelic: LogoNewrelic,
  opensearch: LogoOpensearch,
  postgresql: LogoPostgresql,
  posthog: LogoPosthog,
  pusher: LogoPusher,
  rabbitmq: LogoRabbitmq,
  redis: LogoRedis,
  slack: LogoSlack,
  snowflake: LogoSnowflake,
  socketdotio: LogoSocketdotio,
  splunk: LogoSplunk,
  supabase: LogoSupabase,
  telegram: LogoTelegram,
  timescale: LogoTimescale,
  zapier: LogoZapier,
  zeromq: LogoZeromq,
};

interface ConnectorLogoProps {
  connector: Connector;
  className?: string;
  /** Shows the brand color: always, or only while a parent with the "group" class is hovered. */
  color?: "always" | "hover" | "never";
}

/** A service's logo in the text color, with its brand color when asked. */
export function ConnectorLogo({ connector, className, color = "never" }: ConnectorLogoProps) {
  const Logo = (connector.logo && LOGOS[connector.logo]) || CATEGORY_ICONS[connector.category];
  return (
    <Logo
      aria-hidden
      // A custom property is not in React's CSS types; its value is a plain color string.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      style={connector.color ? ({ "--brand": connector.color } as CSSProperties) : undefined}
      className={cn(
        "shrink-0 transition-colors",
        connector.color && color === "always" && "text-(--brand)",
        connector.color && color === "hover" && "group-hover:text-(--brand)",
        className,
      )}
    />
  );
}
