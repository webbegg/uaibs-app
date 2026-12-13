# Roadmap

Where UAI Hotels is going, up to 1.0.0. Each version links to its GitHub milestone, which lists
the deliverables and when the version counts as done. Nothing is tagged yet.

## What 1.0 means

A tagged, deployable reference app with a stable contract:

- the api's HTTP routes (`/api/a2ui/*`) and their types in `@uai/api-client`;
- the hotel catalog: component names and prop schemas;
- the WebMCP tools offered to the visitor's agent.

It stays a reference app. The inventory is mock data, checkout is a stub and consent is mocked;
1.0 documents these as deliberate limits instead of building them out.

## Versions

| Version | Theme |
|---|---|
| [0.1.0](https://github.com/webbegg/uaibs-app/milestone/1) | **Baseline.** A version, a CHANGELOG, release tooling, and a build check in CI |
| [0.2.0](https://github.com/webbegg/uaibs-app/milestone/2) | **Deployable.** Containers for the portal and the private api, a smoke test against the built apps |
| [0.3.0](https://github.com/webbegg/uaibs-app/milestone/3) | **Contract hardening.** Versioned api types, documented WebMCP tools and catalog, conformance gaps closed or listed |
| [0.4.0](https://github.com/webbegg/uaibs-app/milestone/4) | **Reference-app limits.** The limits documented, server-side re-pricing at the booking handoff, scheduled evals |
| [1.0.0](https://github.com/webbegg/uaibs-app/milestone/5) | **Stable.** The contract frozen, a release candidate, a policy for A2UI and WebMCP spec changes |

The roadmap changes as the project does; the milestones are the source of truth for what is in
each version.
