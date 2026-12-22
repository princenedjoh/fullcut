import type { FullCutApi } from "../../shared/api"

declare global {
    interface Window {
        fullcut: FullCutApi
    }
}
