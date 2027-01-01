Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64

####
## Please note: Template replacements don't work in this file. They are provided with default defines like
## mentioned underneath.
## If the keyword is not defined, "wails_tools.nsh" will populate them with the values from ProjectInfo.
## If they are defined here, "wails_tools.nsh" will not touch them. This allows to use this project.nsi manually
## from outside of Wails for debugging and development of the installer.
##
## For development first make a wails nsis build to populate the "wails_tools.nsh":
## > wails build --target windows/amd64 --nsis
## Then you can call makensis on this file with specifying the path to your binary:
## For a AMD64 only installer:
## > makensis -DARG_WAILS_AMD64_BINARY=..\..\bin\app.exe
## For a ARM64 only installer:
## > makensis -DARG_WAILS_ARM64_BINARY=..\..\bin\app.exe
## For a installer with both architectures:
## > makensis -DARG_WAILS_AMD64_BINARY=..\..\bin\app-amd64.exe -DARG_WAILS_ARM64_BINARY=..\..\bin\app-arm64.exe
####
## The following information is taken from the ProjectInfo file, but they can be overwritten here.
####
## !define INFO_PROJECTNAME    "MyProject" # Default "{{.Name}}"
## !define INFO_COMPANYNAME    "MyCompany" # Default "{{.Info.CompanyName}}"
## !define INFO_PRODUCTNAME    "MyProduct" # Default "{{.Info.ProductName}}"
## !define INFO_PRODUCTVERSION "1.0.0"     # Default "{{.Info.ProductVersion}}"
## !define INFO_COPYRIGHT      "Copyright" # Default "{{.Info.Copyright}}"
###
## !define PRODUCT_EXECUTABLE  "Application.exe"      # Default "${INFO_PROJECTNAME}.exe"
## !define UNINST_KEY_NAME     "UninstKeyInRegistry"  # Default "${INFO_COMPANYNAME}${INFO_PRODUCTNAME}"
####
## !define REQUEST_EXECUTION_LEVEL "admin"            # Default "admin"  see also https://nsis.sourceforge.io/Docs/Chapter4.html
####
## Include the wails tools
####
!include "wails_tools.nsh"
!include "Sections.nsh"
!include "gostman_path.nsh"

Var PurgeData

!ifndef ARG_CLI_BINARY
    !define ARG_CLI_BINARY "..\..\..\..\cli-staging\windows-amd64\gostman.exe"
!endif
!if /FileExists "${ARG_CLI_BINARY}"
!else
    !error "The command line build is missing: ${ARG_CLI_BINARY}. Build ./cmd/gostman for windows/amd64 into that path first."
!endif

# The version information for this two must consist of 4 parts
VIProductVersion "${INFO_PRODUCTVERSION}.0"
VIFileVersion    "${INFO_PRODUCTVERSION}.0"

VIAddVersionKey "CompanyName"     "${INFO_COMPANYNAME}"
VIAddVersionKey "FileDescription" "${INFO_PRODUCTNAME} Installer"
VIAddVersionKey "ProductVersion"  "${INFO_PRODUCTVERSION}"
VIAddVersionKey "FileVersion"     "${INFO_PRODUCTVERSION}"
VIAddVersionKey "LegalCopyright"  "${INFO_COPYRIGHT}"
VIAddVersionKey "ProductName"     "${INFO_PRODUCTNAME}"

# Enable HiDPI support. https://nsis.sourceforge.io/Reference/ManifestDPIAware
ManifestDPIAware true

!include "MUI.nsh"

!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
# !define MUI_WELCOMEFINISHPAGE_BITMAP "resources\leftimage.bmp" #Include this to add a bitmap on the left side of the Welcome Page. Must be a size of 164x314
!define MUI_FINISHPAGE_NOAUTOCLOSE # Wait on the INSTFILES page so the user can take a look into the details of the installation steps
!define MUI_ABORTWARNING # This will warn the user if they exit from the installer.

!insertmacro MUI_PAGE_WELCOME # Welcome to the installer page.
# !insertmacro MUI_PAGE_LICENSE "resources\eula.txt" # Adds a EULA page to the installer
!insertmacro MUI_PAGE_COMPONENTS # Which parts to install.
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE gostmanDirectoryLeave
!insertmacro MUI_PAGE_DIRECTORY # In which folder install page.
!insertmacro MUI_PAGE_INSTFILES # Installing page.
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Launch Gostman"
!define MUI_FINISHPAGE_RUN_FUNCTION gostmanLaunch
!insertmacro MUI_PAGE_FINISH # Finished installation page.

!insertmacro MUI_UNPAGE_INSTFILES # Uinstalling page

!insertmacro MUI_LANGUAGE "English" # Set the Language of the installer

## The following two statements can be used to sign the installer and the uninstaller. The path to the binaries are provided in %1
#!uninstfinalize 'signtool --file "%1"'
#!finalize 'signtool --file "%1"'

Name "${INFO_PRODUCTNAME}"
!if "${REQUEST_EXECUTION_LEVEL}" == "user"
    !define UNINST_ROOT HKCU
    !define OTHER_ROOT HKLM
    !define OTHER_SCOPE_WARNING "Gostman is already installed for all users. Installing it for your account only gives you two copies. Continue?"
    !define ENV_ROOT HKCU
    !define ENV_KEY "Environment"
    !define PATH_SECTION_NAME "Add the command line tool to your PATH"
    OutFile "..\..\bin\${INFO_PROJECTNAME}-${ARCH}-user-installer.exe"
    InstallDir "$LOCALAPPDATA\Programs\${INFO_PRODUCTNAME}"
!else
    !define UNINST_ROOT HKLM
    !define OTHER_ROOT HKCU
    !define OTHER_SCOPE_WARNING "Gostman is already installed for your account only. Installing it for all users gives you two copies. Continue?"
    !define ENV_ROOT HKLM
    !define ENV_KEY "SYSTEM\CurrentControlSet\Control\Session Manager\Environment"
    !define PATH_SECTION_NAME "Add the command line tool to the system PATH"
    OutFile "..\..\bin\${INFO_PROJECTNAME}-${ARCH}-installer.exe" # Name of the installer's file.
    InstallDir "$PROGRAMFILES64\${INFO_COMPANYNAME}\${INFO_PRODUCTNAME}" # Default installing folder ($PROGRAMFILES is Program Files folder).
!endif
ShowInstDetails show # This will always show the installation details.

!insertmacro gostman.pathFunctions "" ${ENV_ROOT} "${ENV_KEY}"
!insertmacro gostman.pathFunctions "un." ${ENV_ROOT} "${ENV_KEY}"

!define EXPLORER_PROGID "Gostman.File"
!define EXPLORER_VERB "OpenInGostman"
!define EXPLORER_VERB_TEXT "Open in Gostman"
!define CLASSES_KEY "Software\Classes"
!define APPLICATION_KEY "${CLASSES_KEY}\Applications\${PRODUCT_EXECUTABLE}"
!define PROGID_KEY "${CLASSES_KEY}\${EXPLORER_PROGID}"
!define EXPLORER_COMMAND "$\"$INSTDIR\${PRODUCT_EXECUTABLE}$\" $\"%1$\""
!define EXPLORER_BACKGROUND_COMMAND "$\"$INSTDIR\${PRODUCT_EXECUTABLE}$\" $\"%V$\""
!define TUI_VERB "OpenInGostmanTui"
!define TUI_VERB_TEXT "Open in Gostman terminal app"
!define TUI_COMMAND "$\"$INSTDIR\cli\gostman.exe$\" tui $\"%1\.$\""
!define TUI_BACKGROUND_COMMAND "$\"$INSTDIR\cli\gostman.exe$\" tui $\"%V\.$\""

!macro gostman.registerFolderVerb VERB TEXT COMMAND BACKGROUND_COMMAND
    SetRegView 64

    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\shell\${VERB}" "" "${TEXT}"
    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\shell\${VERB}" "Icon" "$INSTDIR\${PRODUCT_EXECUTABLE},0"
    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\shell\${VERB}\command" "" "${COMMAND}"
    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\Background\shell\${VERB}" "" "${TEXT}"
    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\Background\shell\${VERB}" "Icon" "$INSTDIR\${PRODUCT_EXECUTABLE},0"
    WriteRegStr ${UNINST_ROOT} "${CLASSES_KEY}\Directory\Background\shell\${VERB}\command" "" "${BACKGROUND_COMMAND}"
!macroend

!macro gostman.unregisterFolderVerb VERB
    SetRegView 64

    DeleteRegKey ${UNINST_ROOT} "${CLASSES_KEY}\Directory\shell\${VERB}"
    DeleteRegKey ${UNINST_ROOT} "${CLASSES_KEY}\Directory\Background\shell\${VERB}"
!macroend

!macro gostman.registerExplorer
    SetRegView 64

    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}" "FriendlyAppName" "${INFO_PRODUCTNAME}"
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\DefaultIcon" "" "$INSTDIR\${PRODUCT_EXECUTABLE},0"
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\shell\open" "FriendlyAppName" "${INFO_PRODUCTNAME}"
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\shell\open\command" "" "${EXPLORER_COMMAND}"
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\SupportedTypes" ".yaml" ""
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\SupportedTypes" ".yml" ""
    WriteRegStr ${UNINST_ROOT} "${APPLICATION_KEY}\SupportedTypes" ".json" ""

    WriteRegStr ${UNINST_ROOT} "${PROGID_KEY}" "" "Gostman file"
    WriteRegStr ${UNINST_ROOT} "${PROGID_KEY}\DefaultIcon" "" "$INSTDIR\${PRODUCT_EXECUTABLE},0"
    WriteRegStr ${UNINST_ROOT} "${PROGID_KEY}\shell\open" "FriendlyAppName" "${INFO_PRODUCTNAME}"
    WriteRegStr ${UNINST_ROOT} "${PROGID_KEY}\shell\open\command" "" "${EXPLORER_COMMAND}"
    WriteRegNone ${UNINST_ROOT} "${CLASSES_KEY}\.yaml\OpenWithProgids" "${EXPLORER_PROGID}"
    WriteRegNone ${UNINST_ROOT} "${CLASSES_KEY}\.yml\OpenWithProgids" "${EXPLORER_PROGID}"
    WriteRegNone ${UNINST_ROOT} "${CLASSES_KEY}\.json\OpenWithProgids" "${EXPLORER_PROGID}"

    !insertmacro gostman.registerFolderVerb "${EXPLORER_VERB}" "${EXPLORER_VERB_TEXT}" "${EXPLORER_COMMAND}" "${EXPLORER_BACKGROUND_COMMAND}"
!macroend

!macro gostman.unregisterExplorer
    SetRegView 64

    DeleteRegKey ${UNINST_ROOT} "${APPLICATION_KEY}"
    DeleteRegKey ${UNINST_ROOT} "${PROGID_KEY}"
    DeleteRegValue ${UNINST_ROOT} "${CLASSES_KEY}\.yaml\OpenWithProgids" "${EXPLORER_PROGID}"
    DeleteRegValue ${UNINST_ROOT} "${CLASSES_KEY}\.yml\OpenWithProgids" "${EXPLORER_PROGID}"
    DeleteRegValue ${UNINST_ROOT} "${CLASSES_KEY}\.json\OpenWithProgids" "${EXPLORER_PROGID}"
    !insertmacro gostman.unregisterFolderVerb "${EXPLORER_VERB}"
!macroend

!macro gostman.registerTui
    !insertmacro gostman.registerFolderVerb "${TUI_VERB}" "${TUI_VERB_TEXT}" "${TUI_COMMAND}" "${TUI_BACKGROUND_COMMAND}"
!macroend

!macro gostman.unregisterTui
    !insertmacro gostman.unregisterFolderVerb "${TUI_VERB}"
!macroend

!macro gostman.keepChoice NAME SECTION
    ClearErrors
    ReadRegDWORD $0 ${UNINST_ROOT} "${UNINST_KEY}" "${NAME}"
    ${IfNot} ${Errors}
    ${AndIf} $0 == 0
        !insertmacro UnselectSection ${SECTION}
    ${EndIf}
!macroend

!define WEBVIEW2_CLIENT_KEY "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define WEBVIEW2_DOWNLOAD_URL "https://developer.microsoft.com/microsoft-edge/webview2/"

!macro gostman.waitForClose PREFIX
    Function ${PREFIX}gostmanWaitForClose
        loop:
        StrCpy $R0 "free"
        ${IfNot} ${FileExists} "$INSTDIR\${PRODUCT_EXECUTABLE}"
            Return
        ${EndIf}
        ClearErrors
        FileOpen $0 "$INSTDIR\${PRODUCT_EXECUTABLE}" a
        ${IfNot} ${Errors}
            FileClose $0
            Return
        ${EndIf}
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Gostman is running from $INSTDIR.$\r$\n$\r$\nClose Gostman, then choose Retry." /SD IDCANCEL IDRETRY loop
        SetErrorLevel 5
        StrCpy $R0 "busy"
    FunctionEnd
!macroend

!insertmacro gostman.waitForClose ""
!insertmacro gostman.waitForClose "un."

!macro gostman.cliSweep PREFIX
    Function ${PREFIX}gostmanCliSweep
        FindFirst $0 $1 "$INSTDIR\cli\gostman.exe.old*"
        sweepLoop:
        StrCmp $1 "" sweepDone
        Delete "$INSTDIR\cli\$1"
        FindNext $0 $1
        Goto sweepLoop
        sweepDone:
        FindClose $0
        Delete "$INSTDIR\cli\gostman.old"
    FunctionEnd
!macroend

!insertmacro gostman.cliSweep ""
!insertmacro gostman.cliSweep "un."

Function gostmanCliAside
    Call gostmanCliSweep
    StrCpy $R0 "$INSTDIR\cli\gostman.exe.old"
    StrCpy $R1 0
    asideLoop:
    ${IfNot} ${FileExists} $R0
        Return
    ${EndIf}
    IntOp $R1 $R1 + 1
    ${If} $R1 > 64
        StrCpy $R0 ""
        Return
    ${EndIf}
    StrCpy $R0 "$INSTDIR\cli\gostman.exe.old.$R1"
    Goto asideLoop
FunctionEnd

Function gostmanDirectoryLeave
    Call gostmanWaitForClose
    ${If} $R0 == "busy"
        Abort
    ${EndIf}
FunctionEnd

Function gostmanLaunch
    Exec '"$WINDIR\explorer.exe" "$INSTDIR\${PRODUCT_EXECUTABLE}"'
FunctionEnd

Function gostmanWebView2Version
    SetRegView 64
    ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${WEBVIEW2_CLIENT_KEY}" "pv"
    ${If} $0 == "0.0.0.0"
        StrCpy $0 ""
    ${EndIf}
    ${If} $0 != ""
        Return
    ${EndIf}
    ReadRegStr $0 HKCU "Software\${WEBVIEW2_CLIENT_KEY}" "pv"
    ${If} $0 == "0.0.0.0"
        StrCpy $0 ""
    ${EndIf}
FunctionEnd

Function gostmanInstallWebView2
    Call gostmanWebView2Version
    ${If} $0 != ""
        Return
    ${EndIf}

    SetDetailsPrint both
    DetailPrint "Installing: WebView2 Runtime"
    SetDetailsPrint listonly

    InitPluginsDir
    CreateDirectory "$pluginsdir\webview2bootstrapper"
    SetOutPath "$pluginsdir\webview2bootstrapper"
    File "tmp\MicrosoftEdgeWebview2Setup.exe"
    ExecWait '"$pluginsdir\webview2bootstrapper\MicrosoftEdgeWebview2Setup.exe" /silent /install' $1

    SetDetailsPrint both
    Call gostmanWebView2Version
    ${If} $0 == ""
        DetailPrint "The WebView2 Runtime was not installed (installer code $1)."
        SetErrorLevel 66
        MessageBox MB_OK|MB_ICONEXCLAMATION "Gostman needs the Microsoft Edge WebView2 Runtime, and it could not be installed (installer code $1).$\r$\n$\r$\nCheck your internet connection, or install the Runtime from ${WEBVIEW2_DOWNLOAD_URL} and then start Gostman." /SD IDOK
    ${EndIf}
FunctionEnd

!macro gostman.writeUninstaller
    WriteUninstaller "$INSTDIR\uninstall.exe"

    SetRegView 64
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "Publisher" "${INFO_COMPANYNAME}"
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "DisplayName" "${INFO_PRODUCTNAME}"
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "DisplayVersion" "${INFO_PRODUCTVERSION}"
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
    WriteRegStr ${UNINST_ROOT} "${UNINST_KEY}" "QuietUninstallString" "$\"$INSTDIR\uninstall.exe$\" /S"

    ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
    IntFmt $0 "0x%08X" $0
    WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "EstimatedSize" "$0"

    !if "${REQUEST_EXECUTION_LEVEL}" == "user"
        FileOpen $0 "$INSTDIR\per-user" w
        FileClose $0
    !endif
!macroend

!macro gostman.deleteUninstaller
    Delete "$INSTDIR\uninstall.exe"

    SetRegView 64
    DeleteRegKey ${UNINST_ROOT} "${UNINST_KEY}"
!macroend

Section "Gostman" SecApp
    SectionIn RO
    !insertmacro wails.setShellContext

    Call gostmanWaitForClose
    ${If} $R0 == "busy"
        Abort
    ${EndIf}

    Call gostmanInstallWebView2

    SetOutPath $INSTDIR

    !insertmacro wails.files

    CreateShortcut "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    CreateShortCut "$DESKTOP\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"

    !insertmacro wails.associateFiles
    !insertmacro wails.associateCustomProtocols

SectionEnd

Section "Command line tool" SecCli
    SetOutPath "$INSTDIR\cli"

    Call gostmanCliAside
    StrCpy $2 $R0
    ${If} ${FileExists} "$INSTDIR\cli\gostman.exe"
    ${AndIf} $2 != ""
        Rename "$INSTDIR\cli\gostman.exe" "$2"
    ${EndIf}
    ClearErrors
    SetOverwrite try
    File "/oname=gostman.exe" "${ARG_CLI_BINARY}"
    SetOverwrite on
    ${If} ${Errors}
        ${If} $2 != ""
        ${AndIfNot} ${FileExists} "$INSTDIR\cli\gostman.exe"
            Rename "$2" "$INSTDIR\cli\gostman.exe"
        ${EndIf}
        DetailPrint "The command line tool is in use, so it was left as it was. Close it and run the installer again to update it."
    ${ElseIf} $2 != ""
        Delete "$2"
    ${EndIf}
SectionEnd

Section "${PATH_SECTION_NAME}" SecPath
    StrCpy $R8 "add"
    StrCpy $R9 "$INSTDIR\cli"
    !if "${REQUEST_EXECUTION_LEVEL}" != "user"
        StrLen $0 "$PROGRAMFILES64"
        StrCpy $1 "$INSTDIR" $0
        ${If} $1 != "$PROGRAMFILES64"
            StrCpy $R8 "unsafe"
        ${EndIf}
    !endif
    ${If} $R8 == "add"
        Call gostmanPathEdit
    ${EndIf}
    ${If} $R8 == "added"
        !insertmacro gostman.broadcastEnvironment
        DetailPrint "Added $INSTDIR\cli to the PATH. Open a new terminal to use it."
    ${ElseIf} $R8 == "unsafe"
        DetailPrint "Not adding $INSTDIR\cli to the system PATH: the install folder is outside Program Files, where any user could change it."
    ${ElseIf} $R8 == "badname"
        DetailPrint "Not adding $INSTDIR\cli to the PATH: the folder name has a ; or a % in it."
        MessageBox MB_OK|MB_ICONINFORMATION "The install folder has a ; or a % in its name, which the PATH cannot hold safely, so the PATH was left as it is.$\r$\n$\r$\nInstall to another folder to use gostman from a terminal, or run it by its full path:$\r$\n$INSTDIR\cli\gostman.exe" /SD IDOK
    ${ElseIf} $R8 == "toolong"
        DetailPrint "The PATH is too long to change safely. Add $INSTDIR\cli to it yourself."
        MessageBox MB_OK|MB_ICONINFORMATION "The PATH is too long for the installer to change safely, so it was left as it is.$\r$\n$\r$\nTo type gostman in a terminal, add this folder to the PATH yourself:$\r$\n$INSTDIR\cli" /SD IDOK
    ${EndIf}
SectionEnd

Section "Terminal app folder menu" SecTui
    !insertmacro gostman.registerTui
SectionEnd

Section "Windows Explorer menus" SecExplorer
    !insertmacro gostman.registerExplorer
SectionEnd

Section "-Finish"
    !insertmacro gostman.writeUninstaller
    SetRegView 64
    ${IfNot} ${SectionIsSelected} ${SecExplorer}
        !insertmacro gostman.unregisterExplorer
        SetRegView 64
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanExplorer" 0
    ${Else}
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanExplorer" 1
    ${EndIf}
    ${IfNot} ${SectionIsSelected} ${SecTui}
        !insertmacro gostman.unregisterTui
        SetRegView 64
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanTui" 0
    ${Else}
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanTui" 1
    ${EndIf}
    ${If} ${SectionIsSelected} ${SecCli}
    ${OrIf} ${FileExists} "$INSTDIR\cli\gostman.exe"
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanCli" 1
    ${Else}
        WriteRegDWORD ${UNINST_ROOT} "${UNINST_KEY}" "GostmanCli" 0
    ${EndIf}
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
    !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} "The Gostman desktop app."
    !insertmacro MUI_DESCRIPTION_TEXT ${SecCli} "The gostman command for terminals and CI, installed next to the app. It includes the terminal app (gostman tui) and the MCP server for coding agents (gostman mcp)."
    !insertmacro MUI_DESCRIPTION_TEXT ${SecPath} "Lets you type gostman in any new terminal."
    !insertmacro MUI_DESCRIPTION_TEXT ${SecTui} "Adds an Open in Gostman terminal app item to the folder menu, which opens the folder in gostman tui. Needs the command line tool."
    !insertmacro MUI_DESCRIPTION_TEXT ${SecExplorer} "Adds Gostman to the Open with list of .yaml, .yml and .json files and an Open in Gostman item to the folder menu. Your default programs stay as they are."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
    !insertmacro wails.checkArchitecture

    SetRegView 64
    ReadRegStr $0 ${OTHER_ROOT} "${UNINST_KEY}" "UninstallString"
    ${If} $0 != ""
        MessageBox MB_YESNO|MB_ICONEXCLAMATION "${OTHER_SCOPE_WARNING}" /SD IDYES IDYES +2
        Abort
    ${EndIf}

    ${If} ${Silent}
    ${AndIf} ${FileExists} "$INSTDIR\uninstall.exe"
        !insertmacro gostman.keepChoice "GostmanCli" ${SecCli}
        !insertmacro gostman.keepChoice "GostmanTui" ${SecTui}
        !insertmacro gostman.keepChoice "GostmanExplorer" ${SecExplorer}
        StrCpy $R8 "has"
        StrCpy $R9 "$INSTDIR\cli"
        Call gostmanPathEdit
        ${If} $R8 != "yes"
            !insertmacro UnselectSection ${SecPath}
        ${EndIf}
    ${EndIf}

    ${GetParameters} $R0
    StrCpy $R1 ""
    ${GetOptions} $R0 "/PATH=" $R1
    ${If} $R1 == "0"
        !insertmacro UnselectSection ${SecPath}
    ${ElseIf} $R1 == "1"
        !insertmacro SelectSection ${SecCli}
        !insertmacro SelectSection ${SecPath}
    ${EndIf}
    StrCpy $R1 ""
    ${GetOptions} $R0 "/TUI=" $R1
    ${If} $R1 == "0"
        !insertmacro UnselectSection ${SecTui}
    ${ElseIf} $R1 == "1"
        !insertmacro SelectSection ${SecCli}
        !insertmacro SelectSection ${SecTui}
    ${EndIf}
    StrCpy $R1 ""
    ${GetOptions} $R0 "/CLI=" $R1
    ${If} $R1 == "0"
        !insertmacro UnselectSection ${SecCli}
        !insertmacro UnselectSection ${SecPath}
        !insertmacro UnselectSection ${SecTui}
    ${ElseIf} $R1 == "1"
        !insertmacro SelectSection ${SecCli}
    ${EndIf}
    StrCpy $R1 ""
    ${GetOptions} $R0 "/EXPLORER=" $R1
    ${If} $R1 == "0"
        !insertmacro UnselectSection ${SecExplorer}
    ${ElseIf} $R1 == "1"
        !insertmacro SelectSection ${SecExplorer}
    ${EndIf}
    Call .onSelChange
FunctionEnd

Function .onSelChange
    ${IfNot} ${SectionIsSelected} ${SecCli}
        !insertmacro UnselectSection ${SecPath}
        !insertmacro UnselectSection ${SecTui}
    ${EndIf}
FunctionEnd

Function un.onInit
    Call un.gostmanWaitForClose
    ${If} $R0 == "busy"
        Abort
    ${EndIf}

    StrCpy $PurgeData 0
    ${un.GetParameters} $R0
    StrCpy $R1 ""
    ${un.GetOptions} $R0 "/PURGE=" $R1
    ${If} $R1 == "1"
        StrCpy $PurgeData 1
    ${ElseIf} $R1 == ""
        MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your Gostman data (requests, history, saved tokens)?" /SD IDNO IDNO keepData
        StrCpy $PurgeData 1
        keepData:
    ${EndIf}
FunctionEnd

Section "uninstall"
    !insertmacro wails.setShellContext

    ${If} $PurgeData == 1
        DetailPrint "Deleting your Gostman data"
        ExecWait '"$INSTDIR\${PRODUCT_EXECUTABLE}" --purge-data' $0
        ${If} $0 != 0
            DetailPrint "Gostman could not delete all of its data (code $0). Start Gostman and use Delete all data in Preferences."
        ${EndIf}
        SetShellVarContext current
        RMDir /r "$APPDATA\${PRODUCT_EXECUTABLE}"
        RMDir /r "$LOCALAPPDATA\${INFO_PRODUCTNAME}"
        !insertmacro wails.setShellContext
    ${EndIf}

    StrCpy $R8 "remove"
    StrCpy $R9 "$INSTDIR\cli"
    Call un.gostmanPathEdit
    ${If} $R8 == "removed"
        !insertmacro gostman.broadcastEnvironment
    ${EndIf}

    Delete "$INSTDIR\${PRODUCT_EXECUTABLE}"
    Delete "$INSTDIR\cli\gostman.exe"
    Call un.gostmanCliSweep
    RMDir "$INSTDIR\cli"
    Delete "$INSTDIR\per-user"

    Delete "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk"
    Delete "$DESKTOP\${INFO_PRODUCTNAME}.lnk"

    !insertmacro wails.unassociateFiles
    !insertmacro wails.unassociateCustomProtocols
    !insertmacro gostman.unregisterExplorer
    !insertmacro gostman.unregisterTui

    !insertmacro gostman.deleteUninstaller
    RMDir "$INSTDIR"
SectionEnd
