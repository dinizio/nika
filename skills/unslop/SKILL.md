---
name: unslop
description: Rewrites prose to remove AI clichés, filler, hedging, throat-clearing, and vague abstractions while keeping meaning and hard facts intact. Use when editing documentation, drafts, PR descriptions, commit messages, review notes, or specs that read as generic or wordy. Excludes APA 7 citations (use apa7-citation), paper structure (use scientific-writing), and visual UI polish (use ui-visual-and-page-design).
---

# Unslop

Cut machine-generated phrasing so prose stays direct, concrete, and accurate.

## Objective

Produce clear prose with zero AI tells, filler, or softened facts.

## Activation conditions

- **Use when:** editing documentation, drafts, PR descriptions, commit messages, specs, or review notes that sound bloated, hedged, or robotic.
- **Do NOT use when:** formatting APA 7 citations (`apa7-citation`), structuring papers (`scientific-writing`), or auditing visual UI (`ui-visual-and-page-design`).

## Core rules

1. **Delete throat-clearing.** Lead with the answer or change. Cut chatbot openers, praise, and sign-offs.
2. **Write short sentences.** Put one idea per sentence. Split any sentence a reader must reread.
3. **Use active voice.** Name the actor and pick a concrete verb. Hide the actor only when unknown or irrelevant.
4. **Use one name per thing.** Repeat the exact term instead of cycling through synonyms.
5. **Cut filler and hedging.** Delete "it is important to note that." Change "in order to" to "to." Keep at most one hedge per claim.
6. **Ban AI clichés and inflated verbs.** Cut "delve," "crucial," "pivotal," "enhance," "foster," "showcase," "underscore," "landscape," and "testament." Use "use," not "utilize" or "leverage." Use "is" or "has," not "serves as," "boasts," or "features."
7. **Cut empty abstractions.** Name the mechanism, file, or number. Replace "substrate," "paradigm," "flywheel," "north star," and "surface" with the literal word. Delete sentences that fit unchanged in another project.
8. **Drop structural tics.** Remove "not just X, but Y," forced groups of three, trailing "-ing" glosses, and fake "from X to Y" scales.
9. **Keep punctuation plain.** Use periods and commas, not em dashes or mid-sentence colons. Use straight quotes and sentence case headings.
10. **Never soften hard facts.** State limits, errors, and risks plainly. Cite the source or delete vague attributions.
11. **Write complete sentences.** Keep articles and verbs. Spell out shorthand arrows and abbreviations.

## Examples

| Don't | Do |
| :--- | :--- |
| "This update leverages a robust caching paradigm, ensuring faster loads." | "This update caches responses in Redis for 5 minutes. P95 latency dropped from 420 ms to 90 ms." |
| "Not just a refactor, but a pivotal step toward cleaner code." | "This refactor splits `OrderService` into pricing and inventory modules." |
| "Experts agree the API may potentially slow under load." | "Load tests show latency exceeds 800 ms above 500 requests per second." |
| "I hope this helps! Let me know if you want to delve deeper." | Delete the line. End on the last fact. |

## Edit loop

1. Cut openers, closers, and filler.
2. Replace clichés and abstractions with the exact actor, action, and number.
3. Split long sentences and fix passive voice.
4. Verify no edit altered or softened a fact.
