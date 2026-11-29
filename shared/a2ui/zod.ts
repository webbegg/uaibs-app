// The Zod used for A2UI catalog schemas.
//
// `@a2ui/web_core` reads Zod 3 internals, so every schema handed to web_core
// (component APIs, function APIs) must be built from this export. The rest of
// the app uses Zod 4 (`zod`). Never pass a Zod object across that boundary;
// exchange JSON Schema or plain data instead.
export { z } from 'zod3'
