const WIDGETS = {
  curl: () => import("./CurlTool").then((module) => module.CurlTool),
  har: () => import("./HarTool").then((module) => module.HarTool),
  headers: () => import("./HeaderTool").then((module) => module.HeaderTool),
  jwt: () => import("./JwtTool").then((module) => module.JwtTool),
  openapi: () => import("./OpenApiTool").then((module) => module.OpenApiTool),
}

export const loadToolWidget = (tool) => WIDGETS[tool]()
