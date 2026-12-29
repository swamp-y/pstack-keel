# Why lighthouse works

This note is background reference; agents do not need to load it to run `lighthouse`.

## Core mechanism

When a user lacks hands-on familiarity with a domain—or when a multi-turn discussion drifts—models default to sycophancy or local patches. `lighthouse` acts as an independent technical referee in four moves:

| Move | Why it matters |
| --- | --- |
| 1. De-anchor to a neutral question | Strips leading *"right?"* prompts and separates observed facts from assumptions |
| 2. State the first-line boring standard | Anchors on verified mainstream practice (with in-session primary-source verification) before arguing exceptions |
| 3. Weigh 5 real context drivers | Calibrates the textbook answer against product role, stage, hardware limits, ops tax, and existing codebase primitives |
| 4. Falsify & set the upgrade trigger | Tests whether an unusual existing design protects a hidden invariant, states what quality is traded away, and names the concrete metric that triggers upgrading later |
