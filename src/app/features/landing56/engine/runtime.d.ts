/** The approved landing's scroll director. Binds to the markup inside `root`; returns the cleanup. */
export function mount(root: HTMLElement, opts?: { calm?: boolean }): () => void
