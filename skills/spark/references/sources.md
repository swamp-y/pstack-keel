# Why spark works

This page is for people. The agent does not need it to run spark.

## Frame-flip search

A short skill can still hide a search. Matt Pocock's questioning technique walks a decision tree breadth first. Spark has the same three parts.

| Part | Spark |
| --- | --- |
| Data structure | the frame: assumptions that the request and the default plan share and nobody decided |
| Search rule | flip every assumption once before developing any of them (breadth first) |
| Stop rule | every assumption is flipped; report the survivor, or say there is none |

## The ideas behind each step

- **Baseline first.** "Non-obvious" can only be checked against the plan any competent agent would write. Writing that plan down makes it the thing to beat.
- **Insight is a change of representation.** People get stuck because their picture of the problem holds a constraint they added themselves. Relaxing that constraint opens new solutions. Sources: Ohlsson, 1992; Knoblich et al., 1999. Related findings are functional fixedness (Duncker, 1945) and design fixation (Jansson and Smith, 1991). Boden separates exploring a space from changing the space itself.
- **Resolve tensions; do not compromise.** When two wants pull against each other, the default plan splits the difference. Finding and dropping the assumption that makes them conflict meets both. Sources: TRIZ contradictions and separation principles; Goldratt's Evaporating Cloud.
- **Rank by what a change deletes.** A small change that makes a large part of the work unnecessary is the practical meaning of "the finishing touch". Source: the TRIZ ideal final result.
- **Strip the nouns to open up.** People rarely reach distant analogies on their own. They do once the problem is restated as an abstract schema. Sources: Gick and Holyoak, 1980 and 1983; Linsey et al., 2012. For a model, the project's nouns are cues that pull it back into the old frame.
- **Generate alone, judge later.** Independent generation beats group brainstorming. Source: Diehl and Stroebe, 1987. So spark can hand the no-noun sentence to a subagent that has no project context.
- **Know when not to spark.** A small, fully specified request that is cheap to undo is already the right task. Searching it for a twist produces additions dressed as insight.

The citations are from memory and have not been checked one by one.
