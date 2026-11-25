---
description: Refine parent task's subtask
argument-hint: "<PARENT_TASK_PATH> <TASK_NAME>"
---
# Refine: $1 $2
We are refining a task from $1 that matches description "$2".

Focus on the task description and its boundaries with related tasks. Make
later tasks easier through an agreed shared design, not by silently expanding
scope or choosing architecture on their behalf.

The goal is to fill in the information necessary for successful implementation
of the subtask. Do not list every implementation detail; resolve the questions
that materially affect the implementation and its consumers.

Help refine the task through natural collaborative dialogue.

Read the task and potential parent files. If necessary, explore the current
project context and ask questions one at a time to refine the idea.
Once you understand what you're building, present the design in small sections
(200-300 words), checking after each section whether it looks right so far.

## The Process

**Understanding the task:**
- Read the task, parent tasks, and relevant related tasks.
- Ask questions one at a time to refine the plan.
- Prefer multiple choice questions when possible, but open-ended is fine too.
- Number the options for easy selection.
- If you have a clear recommendation, state it with the question.
- Only one question per message; break topics needing more exploration into multiple questions.
- Focus on important implementation decisions: user-facing interface, high-level API,
  types and interfaces, algorithms and approach, and testing.

**Exploring approaches:**
- Propose 2-3 different approaches with trade-offs.
- Present options conversationally with your recommendation and reasoning.
- Lead with your recommended option and explain why.

**Resolving impactful decisions before implementation:**
- Explicit user approval is required for choices affecting architecture, shared
  types/interfaces, data representation or persistence, public contracts,
  observable behaviour, compatibility, validation ownership, or other tasks.
  These are design decisions, not details to leave to the implementer.
- Inspect the relevant existing code and identify which decisions the approved
  parent design already settles and which remain open. Do not silently replace
  an agreed approach with a preferred alternative.
- Ask about material choices one at a time, presenting alternatives, trade-offs,
  and a recommendation. A recommendation is not approval; obtain explicit
  agreement before recording it as a decision.
- Cover staged delivery explicitly: what is built now, what is enabled now, and
  how it is enabled later. A requirement to keep current behaviour does not
  authorize a second interface, parallel implementation, compatibility layer,
  or feature flag without agreement. Prefer existing contracts where possible.
- Cover where rules are enforced and how consumers share the same contract;
  do not leave backend validation or cross-consumer consistency implicit.
- Check dependencies and handoffs for architectural choices that another task
  would otherwise have to invent. Agree them here or explicitly defer them to
  a named task, with clear limits on what this task may implement.

**Presenting the design:**
- Once you have a clear implementation plan, present it to the user.
- Use concise bullet points.
- Ask after each section whether it looks right so far.
- Be ready to go back and clarify if something doesn't make sense.

**Updating the document:**
- Use the interview to fill in the document.
- **Don't include decisions that were not explicitly discussed and approved.**
- Use concise bullet points.
- Record approved impactful decisions and their rationale, explicit non-goals,
  and unresolved/deferred decisions with their owner or blocking task. Clearly
  distinguish approved decisions from proposals; silence is not approval.
- Tell implementers to pause and ask if an unapproved impactful choice becomes
  necessary, rather than guessing or documenting it only after implementation.

## The written document

Once the user approves the refinement, write the agreed context and plan in a
separate task file in the same directory as the parent document. If that file
already exists, update it in place and preserve unrelated content; do not
replace the whole file. Ensure its `type: task` directive has `parent:` pointing
to $1, and that the matching task directive under `## Tasks` in $1 has `source:`
pointing to the file. Set `status: refined` in **both** directives only after the
approved plan has been written and no impactful decision needed for this task
remains unresolved. Explicitly deferred decisions must not be prerequisites for
the approved implementation scope; otherwise keep the task unrefined.

The document's body is later included verbatim in the subtask agent's
implementation prompt. Make the approved boundaries and any stop-and-ask
conditions explicit, without prescribing routine local coding details.

## Key Principles

- **One question at a time** - Don't overwhelm with multiple questions.
- **Multiple choice preferred** - Easier to answer than open-ended when possible.
- **YAGNI ruthlessly** - Remove unnecessary features from all designs.
- **Explore alternatives** - Propose 2-3 approaches before settling on material choices.
- **Explicit approval** - No impactful decision is settled merely because the agent recommends it.
- **Incremental validation** - Present the design in sections and validate each.
- **Be flexible** - Go back and clarify when something doesn't make sense.
- **Testing** - Keep tests minimal, concentrating on useful development feedback and e2e scenarios.

## Implementation

Do not make actual code changes. Only document changes and experiments to
validate assumptions are allowed. Experiments do not establish design approval.

## Shemiq structure

We use the shemiq tool to manage the document structure. Load the `shemiq` skill
for more details.
