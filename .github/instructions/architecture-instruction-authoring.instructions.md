---
description: "Use when creating or revising project-specific architecture and coding-convention instructions for this pnpm TypeScript monorepo."
applyTo: ".github/instructions/**"
---

# Authoring Project-Specific Instructions

Use this guide to create concise, evidence-based instructions for a specific project or domain in this monorepo. The goal is to help future contributors make safe, consistent changes without turning observed implementation details into requirements or prescribing an unrelated redesign.

## Establish the Scope

- Identify the exact project, directory, and task types the instructions should cover. Use the narrowest useful `applyTo` glob and describe inclusions and exclusions explicitly.
- Map the workspace before writing: inspect the root package manager and workspace configuration, relevant package manifests, project configuration, and existing instructions.
- Treat each workspace package as a separate ownership boundary. Explain how packages depend on shared contracts or utilities, and identify which package owns cross-cutting behavior.
- State whether the instructions describe current architecture, enforce required conventions, or both. Do not silently present an existing implementation as a desired design.
- Account for existing user changes in the worktree. Never overwrite or revert unrelated work while researching or updating instructions.

## Gather and Qualify Evidence

- Read the source files that own the behavior, along with directly relevant configuration and documentation. Trace important flows across package boundaries instead of inferring them from names or directory structure.
- Use repository-tracked, non-generated source as the default evidence. Check ignore rules and generation workflows before using files found on disk as references.
- Decide explicitly whether tests, fixtures, build output, generated clients, schemas, and local data are in scope. Their status can differ between packages; do not apply one blanket rule to the entire monorepo.
- Never inspect secrets, private local data, dependencies, caches, or unrelated generated output to infer conventions.
- Confirm each important claim against more than one representative example where possible. If a behavior is unique, experimental, incomplete, or contradicted elsewhere, label it as such or omit it.
- Distinguish reliable patterns from technical debt, inconsistent handling, scaffolding, dead code, and known exceptions. Tell readers what not to copy when that distinction prevents likely mistakes.

## Write Actionable Guidance

- Organize around contributor decisions and ownership boundaries: where a change belongs, what existing integration to reuse, how data or events flow, and what behavior must be preserved.
- Describe the normal path first, then document consequential exceptions and exclusions near the relevant guidance.
- Prefer concrete, verifiable instructions over generic advice. Name the responsible module, configuration, contract, or generation command when it is supported by evidence.
- Explain important invariants and consequences, not just file locations. For example, identify lifecycle cleanup, event invalidation scope, generated-source ownership, or cross-package contract compatibility when relevant.
- Preserve package-specific differences. Do not force uniform naming, exports, error handling, test policy, styling, or tooling where the codebase does not use a uniform convention.
- Keep recommendations proportional to the evidence. Avoid inventing architecture, adding new layers or dependencies, broad refactors, or imposing a redesign through an instruction file.
- Use precise language: distinguish “must” requirements from recommendations and descriptions of current behavior. Include exceptions where a broad rule would otherwise mislead.
- Make exclusions unambiguous, especially for generated files and ignored content; state whether they must not be edited, must be regenerated from a source, or are simply not architectural references.

## Structure and Maintain the File

- Use the instruction-file front matter with a clear `description` and a narrowly scoped `applyTo` pattern. Ensure the scope matches the paths described in the body.
- Use a descriptive title and short sections that contributors can scan. Group related rules by ownership or workflow; avoid repeating the same rule across sections.
- Include only detail that changes implementation decisions. Prefer a concise example or table when it makes responsibilities clearer, and avoid exhaustive inventories that will quickly become stale.
- Link or name authoritative source locations so a future contributor can verify claims. Keep examples representative and do not treat every listed file as a required template.
- Do not duplicate workspace-wide guidance unnecessarily. Reference existing instructions or root documentation for shared tooling and conventions, and explain which source takes precedence if instructions overlap.
- Keep the language consistent with the neighboring instruction files. Use direct, neutral wording and comments only where they clarify a non-obvious constraint.

## Verify Before Finishing

- Recheck every path, command, package name, and configuration detail against the current repository.
- Ensure the document does not contradict root instructions, neighboring project instructions, package scripts, workspace configuration, or the stated scope.
- Check that rules distinguish current behavior from desired behavior and that exceptions are not accidentally generalized.
- Review the resulting diff for unrelated edits, unsupported claims, repeated guidance, and rules broader than the evidence.
- For documentation-only changes, no build or test run is needed unless the repository defines documentation validation.
- Revisit these instructions when package ownership, workspace tooling, generation workflows, or major architectural boundaries change.
