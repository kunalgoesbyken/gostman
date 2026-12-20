import { lazyNamed } from "../../lib/shell/lazyNamed"

export const loadCodeEditor = () => import("../request/CodeEditor")

export const CodeEditor = lazyNamed(loadCodeEditor, "CodeEditor")
