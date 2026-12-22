import type { FormEvent, Ref } from "react"
import { SearchIcon } from "@/components/Icons"

/** The one input. Without onSubmit it renders disabled (the server fallback). */
export function SearchForm({ q, busy, inputRef, onSubmit }: { q?: string; busy?: boolean; inputRef?: Ref<HTMLInputElement>; onSubmit?: (e: FormEvent<HTMLFormElement>) => void }) {
    return (
        <form className="search" onSubmit={onSubmit} role="search">
            <label htmlFor="q" className="sr-only">
                Paste a video link or type a title
            </label>
            <span className="search__icon">
                <SearchIcon />
            </span>
            <input
                key={q}
                ref={inputRef}
                id="q"
                name="q"
                type="text"
                inputMode="url"
                defaultValue={q}
                placeholder="Paste a video link or type a title"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={500}
                enterKeyHint="search"
                disabled={!onSubmit}
            />
            <button type="submit" className="btn btn--primary search__go" disabled={busy || !onSubmit}>
                {busy ? "Finding" : "Find it"}
            </button>
        </form>
    )
}
