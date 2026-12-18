package versioncheck

import "fmt"

const olderCommandLine = "this command line (%s) is older than the Gostman app installed beside it (%s); run the Gostman installer again to update it"

func Notice(commandVersion, command string) string {
	app := AppBeside(command)
	if app == "" {
		return ""
	}
	installed := appVersion(app)
	if !Older(commandVersion, installed) {
		return ""
	}
	return fmt.Sprintf(olderCommandLine, commandVersion, installed)
}

func OwnNotice(commandVersion string) string {
	return Notice(commandVersion, Executable())
}
