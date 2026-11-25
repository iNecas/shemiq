---
description: Implement a subtask from parent
argument-hint: "<PARENT_TASK_PATH> <TASK_NAME>"
---
# Implement: $2
Implement a task from $1 that matches description "$2".

Focus on the task description, taking related tasks into account.
Primary goal is to complete the agreed task. Make related tasks easier within
that agreed scope; do not use future convenience as permission to expand scope
or make design decisions on behalf of those tasks. Keep related tasks and add
a small comment when your work affects them.

## Short planning phase

Read the parent design and matching task, including any existing subtask file.
Create the separate shemiq task file if missing, or update it in place, briefly
describing the plan and preserving approved decisions and unrelated content.

A brief plan written by you is not user approval of new design choices. Resolve
any impactful open decisions through questions before the affected implementation;
if substantive refinement is needed, do that first rather than guessing.

## Decision boundaries

- Read relevant related tasks and identify the approved decisions and constraints
  before coding. A parent task or refined status is not permission to invent
  missing task-specific design.
- Do not independently make impactful decisions affecting architecture, shared
  types/interfaces, data representation or persistence, public contracts,
  observable behaviour, compatibility, validation ownership, or other tasks.
  Routine local implementation details within the approved design are yours
  to choose.
- If an impactful choice is missing, ambiguous, or the agreed approach proves
  impractical, pause the affected work. Explain the gap, alternatives and
  trade-offs, give a recommendation, and ask for explicit user approval before
  implementing it. Do not treat silence as approval or substitute a note in
  the final summary for agreement.
- In particular, do not introduce a separate interface, parallel presentation
  or execution path, intermediate representation, compatibility layer, or
  feature flag merely to stage delivery or preserve current behaviour unless
  that mechanism was agreed. Prefer existing contracts; ask when the choice
  has broader consequences.
- Do not weaken or defer an agreed invariant (for example, replacing backend
  enforcement with a UI-only restriction) without approval. Record newly
  approved decisions in the task before proceeding. Leave unresolved work
  explicit rather than marking an incomplete contract done.

## Implementation

Implement the task based on the approved description and plan.
Keep tests minimal, concentrating on useful development feedback and e2e
scenarios.

## Summary

Write implementation notes in the task file and update the current status
section in the top-level file. Update task status to reflect actual completion;
do not mark it done while agreed requirements remain unimplemented without an
approved scope change.

Use concise bullet points. Record any newly approved decisions and outstanding
work, not unapproved design choices presented as completed decisions.

## Shemiq structure

We use the shemiq tool to manage the document structure. Load the `shemiq` skill
for more details.
