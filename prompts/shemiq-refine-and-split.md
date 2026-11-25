---
description: Refine the task and split to subtasks
argument-hint: "<TASK_PATH>"
---
# Refine: $1
Help build the context and high-level design for addressing the task through
natural collaborative dialogue.

Explore the current project context and ask questions one at a time to refine
the idea. Once you understand what you're building, present the design in small
sections (200-300 words), checking after each section whether it looks right so far.

Propose the task split, but limit each subtask entry to its title, shemiq
directive, and single-sentence description. Subtasks will be refined separately;
keep agreed cross-task decisions and dependencies in the parent's shared design.

## The Process

**Understanding the idea:**
- Check the current project state:
  - Where changes are needed.
  - Existing patterns and structures to follow.
  - Which files need modification.
  - What related features and code already exist.
- Ask questions one at a time to refine the idea.
- Prefer multiple choice questions when possible, but open-ended is fine too.
- Number the options for easy selection.
- If you have a clear recommendation, state it with the question.
- Only one question per message; break topics needing more exploration into multiple questions.
- Focus on purpose, constraints, and success criteria.

**Exploring approaches:**
- Propose 2-3 different approaches with trade-offs.
- Present options conversationally with your recommendation and reasoning.
- Lead with your recommended option and explain why.

**Exploring the design:**
- Once you understand what you're building, continue with questions about the
  high-level design common to all tasks. Leave task-specific details for
  subtask refinement.
- Cover architecture, components, data flow, error handling, and testing.
- Continue using the questions/options style.

**Agreeing impactful decisions and task boundaries:**
- Explicit user approval is required for choices affecting architecture, shared
  types/interfaces, data representation or persistence, public contracts,
  observable behaviour, compatibility, validation ownership, or multiple tasks.
  Surface these choices during refinement instead of leaving implementers to
  make them implicitly.
- Inspect existing contracts and ask whether they should be extended or
  replaced. New interfaces, parallel execution/rendering paths, intermediate
  representations, and compatibility layers are material design choices, not
  automatically justified implementation details.
- Discuss material alternatives one at a time, with trade-offs and a
  recommendation. A recommendation is not approval; obtain explicit agreement
  before treating an option as settled.
- Cover staged delivery: distinguish building a capability from enabling it,
  and agree the mechanism for preserving current behaviour during the gap.
  Do not assume staging requires duplicate APIs or implementations.
- Clarify which component enforces each invariant and how consumers share its
  contract. A presentation hint is not a substitute for backend validation.
- Settle cross-task contracts at this level. For decisions intentionally left
  to subtask refinement, identify the owning subtask and dependencies without
  prescribing an unapproved solution. Do not split tasks in a way that forces
  an earlier implementer to decide architecture for a later one.

**Summarizing the answers:**
- Summarize the interview answers in concise bullet points.
- Ask after each section whether it looks right so far.
- Cover architecture, components, data flow, error handling, and testing.
- Include approved impactful decisions and their rationale, non-goals, and
  decisions explicitly deferred to subtask refinement with their ownership.
- Ask explicitly for agreement on architectural and compatibility choices;
  silence or approval of the overall goal does not approve an unstated design.
- Be ready to go back and clarify if something doesn't make sense.

**Splitting into subtasks:**
- Before writing the results, propose the subtask split for further development.
- Ensure the ordering respects decision dependencies, including any refinement
  that must happen before another subtask can be implemented.

**Updating the document:**
- Use the interview to fill in the document.
- **Don't include decisions that were not explicitly discussed and approved.**
- Use concise bullet points.
- Clearly separate approved decisions from open proposals. State that an
  implementer must pause and ask when an unapproved impactful choice becomes
  necessary; recording a deviation after implementing it is not approval.

## The written document

The document's body is later included verbatim in every subtask agent's prompt
during implementation, so it must hold only context that applies to the whole
task. Keep shared contracts, constraints, and decision ownership clear; do not
prescribe routine local implementation details.

## Key Principles

- **One question at a time** - Don't overwhelm with multiple questions.
- **Multiple choice preferred** - Easier to answer than open-ended when possible.
- **YAGNI ruthlessly** - Remove unnecessary features from all designs.
- **Explore alternatives** - Propose 2-3 approaches before settling on material choices.
- **Explicit approval** - No impactful decision is settled merely because the agent recommends it.
- **Incremental validation** - Present the design in sections and validate each.
- **Be flexible** - Go back and clarify when something doesn't make sense.
- **Testing** - Keep tests minimal, concentrating on useful development feedback and e2e scenarios.

## Next step

Once the user approves the design and task split, update $1 with the agreed
context, design, and subtasks. Only after these are written and the impactful
cross-task decisions are approved, set `status: refined` in its top-level
`:::shemiq` directive (add the field if absent). Do not mark it refined merely
because this session ends or Pi exits. Keep each new subtask's parent-list
status `new`; its task-specific impactful decisions must be approved during
subtask refinement before implementation.

Preserve the original context provided in the task. It may be reformulated to
match the rest of the description, but the information must be retained.

## Shemiq structure

We use the shemiq tool to manage the document structure. Load the `shemiq` skill
for more details.
