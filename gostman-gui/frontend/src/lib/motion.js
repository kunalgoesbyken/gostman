export const springLayout = { type: "spring", stiffness: 300, damping: 30 }

export const easeOutExpo = [0.16, 1, 0.3, 1]

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches

export const scrollBehavior = () => (prefersReducedMotion() ? "auto" : "smooth")
