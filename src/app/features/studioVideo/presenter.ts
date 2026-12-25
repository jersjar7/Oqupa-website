// STU-TEMPLATE — who presents the video. A module of its own (no network, nothing to mock): the request page, the project page and the
// api all read the same two values, and anything else the server says is dropped.
export type Presenter = 'woman' | 'man'
export const asPresenter = (v: unknown): Presenter | undefined => (v === 'woman' || v === 'man' ? v : undefined)
