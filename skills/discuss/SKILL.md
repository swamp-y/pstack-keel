---
name: discuss
description: "Settle open decisions with the operator before the work starts, by asking in breadth-first rounds over a decision tree. Use for /discuss, 'discuss this first', 'let's settle the requirements', or when a playbook step says to run the discussion gate."
---

# Discuss

Settle the decisions a task leaves open before anyone starts the work. Questions go in rounds, breadth first. A round asks every decision whose prerequisites are already answered, so the operator answers a whole layer at once and never answers a question that a later answer would make moot.

Work the open decisions as a tree.

1. Read what the operator pointed at and the material it touches, such as the code, the documents or the data, before the first message. Never ask what the request, the project, or an earlier answer already settles.
2. Restate the goal in your own words: who it is for, what changes for them, and what done looks like. If the operator has not said why they want it, ask why in the same message. Wait for the answer. When the request comes from a document or a list, name the item and quote it.
3. List the open decisions as a tree. Give each one an id (Q1, Q2, ...), the ids it depends on, and a single bucket.
   - **Ask.** Product or preference calls, scope, user-visible behavior, data model, public interfaces, and one-way doors.
   - **Run first.** Questions an experiment or a lookup can settle. Prototype, probe the real system, or read the source, then bring the observed result to the question.
   - **Decide yourself.** Reversible implementation details. List them so the operator can see them and pull one into "Ask".
4. Ask one round per message. The round is every "Ask" decision whose prerequisites are answered. A question that depends on another question in the same round waits for a later round. Ask at most four questions a round. When more are ready, ask first the ones that change scope, correctness, or acceptance.
5. Number each question with its id. Give two or three options, the tradeoff of each, the evidence you have, and your recommendation. Word each question so that "yes" accepts the recommendation.
6. While a "Run first" experiment runs, ask the rest of the round. Only the questions downstream of it wait.
7. After each answer, record it with its source and recompute the round. Name any conflict with an earlier answer. Never treat silence as an answer.
8. Stop when no "Ask" decision is open. Read back the full decision list: each id, the chosen option, who decided it, and the evidence. Continue only after the operator confirms it.

If the request and the project answer every "Ask" decision, skip the rounds. State your calls as proposals in one message and continue after the operator's go.

## Where the decisions go

- When a playbook runs this skill, record the confirmed decision list where that playbook says.
- When the operator calls `/discuss` directly, put the confirmed decision list in the reply. Ask before you write it to a file. In a repository with a plans folder rule, such as `docs/plans/`, offer that location.

## When to skip

- Skip the rounds when the operator says to skip them.
- When the work implements a plan the operator already approved, read the decisions recorded in that plan instead of asking again. Ask only about decisions the plan left open or that the work proved wrong.
