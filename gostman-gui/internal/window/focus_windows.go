package window

import "golang.org/x/sys/windows"

const (
	messageSetFocus = 0x0007
	messageEnable   = 0x000A
	windowProcedure = ^uintptr(3)
)

var (
	procSetWindowLong     = user32.NewProc("SetWindowLongPtrW")
	procGetWindowLong     = user32.NewProc("GetWindowLongPtrW")
	procCallWindowProc    = user32.NewProc("CallWindowProcW")
	procIsWindowEnabled   = user32.NewProc("IsWindowEnabled")
	procFocusedWindow     = user32.NewProc("GetFocus")
	procPostWindowMessage = user32.NewProc("PostMessageW")
)

func holdFocusBehindDialogs(window uintptr) {
	if window == 0 {
		return
	}
	original, _, _ := procGetWindowLong.Call(window, windowProcedure)
	if original == 0 {
		return
	}
	held := false
	procSetWindowLong.Call(window, windowProcedure, windows.NewCallback(func(handle, message, first, second uintptr) uintptr {
		if message == messageSetFocus {
			enabled, _, _ := procIsWindowEnabled.Call(handle)
			held = enabled == 0
			if held {
				return 0
			}
		}
		result, _, _ := procCallWindowProc.Call(original, handle, message, first, second)
		if message == messageEnable && first != 0 && held {
			held = false
			if focused, _, _ := procFocusedWindow.Call(); focused == handle {
				procPostWindowMessage.Call(handle, messageSetFocus, 0, 0)
			}
		}
		return result
	}))
}
