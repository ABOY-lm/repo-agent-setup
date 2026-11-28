# Profiles

A profile is a YAML file in `profiles/`. It defines:

- `id` and `title`,
- `detection` rules over analysis facts (frameworks, workspaces, native modules, server, published, empty),
- `requiredSkills` and `optionalSkills` with `when` expressions,
- `mcpCandidates` (keyless/OAuth only),
- `commands`, `evals`, `risks`, `requiredQuestions`.

The analyzer scores detection rules, proposes the highest-scoring profile, and the user
confirms or overrides it. To add a profile, copy an existing YAML, give it a unique id,
add detection rules, and run `npm test`.
