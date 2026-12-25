import { HTTP_VERBS } from "./request/httpMethods"

export const WEB_APP_URL = __SITE_URL__

export const HTTP_METHODS = [...HTTP_VERBS, "GRAPHQL", "GRPC", "MCP", "TCP", "UDP", "NATS"]

