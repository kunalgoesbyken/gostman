import { hydrateRoot } from "react-dom/client"
import { loadToolWidget } from "./components/apiTools/toolWidgets"
import { TOOL_DATA_ID, TOOL_ROOT_ID } from "./apiTools/toolIds"

const { tool, props } = JSON.parse(document.getElementById(TOOL_DATA_ID).textContent)

loadToolWidget(tool).then((Widget) => hydrateRoot(document.getElementById(TOOL_ROOT_ID), <Widget {...props} />))
