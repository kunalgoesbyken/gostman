const nothing = () => {}

let runCommand = nothing

export const installEditorCommands = (run) => {
  runCommand = run
}

export const releaseEditorCommands = () => {
  runCommand = nothing
}

export const runEditorCommand = (name) => runCommand(name)
