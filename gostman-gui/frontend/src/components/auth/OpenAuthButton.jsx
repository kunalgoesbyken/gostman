import { Button } from "../ui/button"
import { openAuth } from "../../lib/auth/openAuth"
import { useAppStore } from "../../store/appStore"

export function OpenAuthButton({ tabId, label, variant = "outline" }) {
  return <Button size="sm" variant={variant} onClick={() => openAuth(useAppStore.getState(), tabId)}>{label}</Button>
}
