---
title: "Evaluation Hill Climbing for AI Agents: A Practical Guide"
layout: post
date: 2026-12-05
mathjax: false
---

![Offline-to-online evaluation hill-climbing stack covering clean dataset splits, paired confidence intervals, keep-or-revert Pareto loops, and live rollout flywheels.](https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/cover.png)<br><em>How to measure, optimize, and ship better chatbots, coding agents, and long-running agents</em>

## Introduction

Getting a first AI agent demo working rarely takes long anymore. Turning that demo into a system that gets steadily better every week without quietly breaking yesterday's fixes is much harder.

Most teams start out changing prompts by feel. We notice a bad reply from a chatbot, tweak two sentences in the system instructions, re-run three favorite questions, nod when they look better, and deploy. A week later, support escalations tick upward, coding-agent pull requests (PRs) start getting reverted, or token bills double with no obvious culprit.

To escape guesswork, teams adopt **evaluation hill climbing**: measuring an agent against a repeatable set of tasks, changing one thing at a time, and keeping the change only when the score truly moves upward. It sounds simple on paper, yet real evaluation loops fail in subtle ways. Scores can climb strictly because we memorized a tiny test set, trusted an overly generous AI grader, got lucky on one random run, or allowed a coding agent to weaken its own unit test.

In this guide, we break down how to run honest offline and online hill climbing in plain English across chatbots, coding agents, and long-running agents. We cover the most common false-green traps, source-data hygiene, statistical error bars, automated keep-or-revert loops, and technical and business tradeoffs. Every pattern is backed by short Python excerpts and a zero-dependency twelve-trap practice repository on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Evaluation-Hill-Climbing) that runs locally with standard Python and no paid API keys.

### Quick primer: what is evaluation hill climbing?

Imagine hiking up a foggy hill where we cannot see the summit, so we rely on a handheld altimeter. We take one step in a chosen direction, check whether the reading went up, keep the step if it did, or step back if it dropped.

In AI agent engineering, our agent (its model, instructions, tools, retrieval setup, and wrapper code) is the hiker, and our **evaluation suite (eval)** is the altimeter.

- **Offline hill climbing:** runs inside continuous integration (CI, automated checks on every code change) against saved tasks so every tweak faces the exact same test ground.
- **Online hill climbing:** measures how the winning version behaves on real users in production, feeding fresh failure traces back into our offline suite (Figure 1).

We can run the loop at three levels of automation:

1. **Manual loop:** an engineer reads failing traces, picks one hypothesis, edits the code or prompt, runs the eval suite, and commits only real wins.
2. **Semi-automated loop:** scripts sweep parameters (like search chunk size or model choice) across repeated trials, while a human reviews error buckets and approves promotions.
3. **Automated outer loop:** a proposer model inspects failing traces, writes candidate edits to prompts or wrapper code, runs a budgeted test suite, and automatically keeps or reverts via Git.

No matter how clever the outer loop gets, our climb is only as honest as our altimeter. If the altimeter drifts upward while we walk into a ditch, faster automation simply carries us into the ditch sooner.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/01_hill_climbing_flywheel.png" alt="Closed offline-to-online evaluation hill-climbing flywheel linking clean dataset splits, single-lever mutations, paired multi-trial measurement, keep-or-revert gating, canary rollout, and live failure promotion." /><figcaption><em>Figure 1: The closed offline-to-online hill-climbing flywheel connecting repeatable CI experiments with live production signals and human error analysis.</em></figcaption></figure>

## Start with the symptom: a quick hill-climbing triage map

If you are newer to agent evaluations, skim the left column now and bookmark Table 1 as a reference sheet. We walk through every concept, formula, and guardrail in plain English in the sections below.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_01_start_with_the_symptom_a_quick_hill_clim.png" alt="Table: What looks green on the dashboard, Why the score might be lying, First thing to check, Practical fix (12 rows)." /></figure>

## Three-way blueprint: chatbots, coding agents, and long-running agents

One mistake we often see early is copying a chatbot evaluation template straight onto a coding assistant or a four-hour background workflow. As a task stretches from two seconds to two days, the right environment, grader, and live user signal change substantially (Figure 2).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/02_three_agent_archetypes.png" alt="Three-column comparison of evaluation hill climbing across chatbots, coding agents, and long-running agents showing horizon, offline setup, grader stack, online signals, and top trap." /><figcaption><em>Figure 2: Core architectural differences when designing offline and online hill-climbing loops for chatbots, coding agents, and long-running agents.</em></figcaption></figure>

Table 2 compares those three archetypes side by side across horizon, testbed, grading, and live signals.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_02_three_way_blueprint_chatbots_coding_agen.png" alt="Table: Dimension, Chatbots &amp; support agents, Coding agents, Long-running agents (6 rows)." /></figure>

Notice how **granularity of feedback** scales with horizon length. A chatbot turn is cheap enough to run hundreds of simulated conversations per pull request, whereas a four-hour workflow cannot rely on a single binary pass/fail check at the very end without burning huge compute budgets for almost no learning signal.

## Building the right hill: datasets, source-data hygiene, and benchmark flaws

Before writing a single optimization script, we need a hill worth climbing. In Anthropic's guide on [demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), two core ideas anchor the whole pipeline: separate *transcripts* (what the agent wrote or claimed) from *outcomes* (what changed in the database or repository), and separate **capability evals** from **regression evals**.

- **Capability evals (the hill to climb):** hard, realistic tasks where our current agent starts with a low pass rate (say 20 to 60 percent). These give us room to measure genuine improvement.
- **Regression evals (the safety fence):** critical behaviors our agent already gets right nearly 100 percent of the time. Once a capability task is solved reliably, we *graduate* it into the regression suite so future changes cannot silently break it.

### Keep three disjoint data splits

Many teams keep only one folder of 40 test cases, read every failure inside it, tune the prompt until the score hits 95 percent, and declare victory. That is like studying directly from the exact final exam paper. Instead, divide tasks into three non-overlapping piles:

1. **Working set (dev split):** the examples we actively open, inspect, and dissect during debugging. We expect to overfit slightly here while learning what fails.
2. **Validation set (val split):** clean tasks we do *not* read line by line during prompt tweaks, used to compare candidate versions fairly.
3. **Sealed holdout set:** a locked slice touched only right before a major release or periodic audit. If a candidate jumps to 95 percent on dev while dropping to 58 percent on val, or if a single holdout ID accidentally slips into dev, our promotion gate should block it immediately.

Below is the fixed branch of `evaluate_split_hygiene` from `hillclimb/split_and_data.py` (omitting the return dictionary wrapper):

```python
dev_set, val_set, hold_set = set(dev_ids), set(val_ids), set(holdout_ids)
leaked = sorted((dev_set & val_set) | (dev_set & hold_set) | (val_set & hold_set))
gen_gap = round(dev_score - val_score, 4)
blockers: list[str] = []

if leaked:
    blockers.append(f"split_leakage:{','.join(leaked)}")
if val_score <= baseline_val_score:
    blockers.append(f"no_val_gain:{val_score:.2f}<={baseline_val_score:.2f}")
if gen_gap > max_gen_gap:
    blockers.append(f"overfit_gap:{gen_gap:.2f}>{max_gen_gap:.2f}")
```

### Audit our benchmark before blaming the agent

Even famous public benchmarks rot over time. In *Establishing Best Practices for Building Rigorous Agentic Benchmarks* (`arXiv:2507.02825`), Zhu and colleagues showed that flawed task setups or reward functions can under- or overestimate agent performance by up to 100 percent in relative terms.

For example, weak unit tests in SWE-bench Verified (GitHub bug fixes) or empty replies counted as success in early `tau-bench` tasks (simulated customer-support tool chats) skewed scores. Applying their [Agentic Benchmark Checklist (ABC)](https://arxiv.org/abs/2507.02825) to CVE-Bench (cybersecurity vulnerability tasks) cut performance overestimation by 33 percent.

In February 2026, OpenAI announced [why it stopped evaluating SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) altogether. After auditing 138 problems (27.6 percent of the 500-problem set) that OpenAI o3 did not consistently solve across 64 independent runs, reviewers found that at least 59.4 percent had flawed tests that rejected functionally correct patches (narrow and wide tests together account for 54.3 percent, with the remaining share coming from other test and specification defects):

- **Narrow tests (35.5 percent):** unit tests so rigid that they checked an exact internal helper name or implementation detail, failing valid alternative solutions.
- **Wide tests (18.8 percent):** tests asserting extra behavior that was never even requested in the problem description.
- **Training contamination:** because the issues and human "gold" fixes lived on public GitHub, frontier models could recall parts of the answer from training memory rather than solving the bug live.

Private company benchmarks suffer from the exact same decay: duplicated tickets, leaky answers pasted into hints, and **stale answer keys**. When our refund policy shifts from 30 days to 14 days, an outdated evaluation sheet suddenly penalizes the *correct* agent as a regression. In our lab (`hillclimb/split_and_data.py`), `audit_benchmark_health` quarantines contaminated or defective tasks and separates saturated tasks (95 percent or higher baseline) into the regression fence, while `audit_label_freshness` compares every item's `policy_version` and `label_updated_at` against the live policy table before scoring.

## Making our score honest: variance, error bars, and calibrated judges

Once our dataset is clean, the next trap is treating a noisy headline percentage like ground truth. Even on identical inputs at temperature 0 (the model's most deterministic setting), hosted large language models (LLMs) drift because servers group requests into variable batches, changing tiny floating-point rounding orders. On interactive tasks with user simulators or live tools, variance grows wider still.

### Stop shipping single-run mirages

In Evan Miller's statistical guide [Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640), evaluations are framed as scientific experiments: a finite sample of questions drawn from an unseen universe of real user queries. A raw score like 74 percent versus 72 percent tells us almost nothing without uncertainty bounds.

First, we measure both `pass@k` and `pass^k`, introduced alongside [tau-bench](https://arxiv.org/abs/2406.12045). Here `pass@k` checks whether an agent succeeds *at least once* in k tries (fitting interactive tools where a person can retry), while `pass^k` checks whether it succeeds on *every single one* of k tries in a row (essential for unattended automation). On `tau-bench`, GPT-4o succeeded on under 50 percent of tasks once, yet dropped below 25 percent on `pass^8` in retail.

Second, we use **paired comparisons** on the exact same task list. We compute each task's difference (`candidate[i] - baseline[i]`) and build a **bootstrap confidence interval (CI)** by resampling those paired differences with replacement (like drawing task scores from a hat and putting each slip back) thousands of times. Dropping the bottom 2.5 percent and top 2.5 percent tails (the 2.5th and 97.5th percentiles in the code below) leaves a 95 percent range, and we ship only when the entire interval stays above zero (`ci_low > 0`).

Third, we watch for **clustered tasks**. If ten questions all quote the same tricky PDF or test the same flaky repository module, they are not ten independent coin flips. Grouping **standard errors** (the measure of how noisy an average is) by document or repository stops us from overestimating confidence.

Here is the fixed paired bootstrap core from `compare_paired_trials` (`hillclimb/stats_and_judges.py`, omitting input validation, the naive `if not fixed:` branch, `pass@k`/`pass^k` lines, and the return dictionary):

```python
n = len(baseline_trials)
b_means = [sum(t) / len(t) for t in baseline_trials]
c_means = [sum(t) / len(t) for t in candidate_trials]
diffs = [c - b for b, c in zip(b_means, c_means)]
mean_delta = sum(diffs) / n

rng = random.Random(seed)
boot_means: list[float] = []
for _ in range(n_boot):
    total = 0.0
    for _j in range(n):
        total += diffs[rng.randrange(n)]
    boot_means.append(total / n)
boot_means.sort()
ci_low = boot_means[int(0.025 * n_boot)]
ci_high = boot_means[int(0.975 * n_boot)]
```

### Beware the multiple-testing winner's curse

Suppose we test 20 completely useless prompt rewrites at a standard 5 percent false-positive threshold (`alpha = 0.05`). Even if *none* of them are better than the baseline, pure chance is very likely to hand us one "statistically significant" winner (`1 - 0.95^20 = 64` percent chance of at least one false alarm).

Automated hill climbers trigger this constantly when scanning dozens of candidates per night. We can guard against it with two layers: sort candidates from smallest to largest p-value (the chance of seeing a jump that large by pure luck) and apply a **Holm-Bonferroni step-down threshold**. With 20 candidates, rank 1 needs `p <= 0.0025` (0.05 divided by 20), rank 2 needs `p <= 0.0026` (0.05 divided by 19), and as soon as one candidate fails its bar we reject the rest, then confirm any survivor on a fresh validation split.

### Treat LLM-as-a-judge like an imperfect medical test

When code checks cannot capture tone, helpfulness, or policy nuance, we use a second model (**LLM-as-a-judge**). As Hamel Husain explains in his [complete guide to LLM-as-a-judge](https://hamel.dev/blog/posts/llm-judge/), two ground rules keep judge scores grounded:

1. **Prefer binary pass/fail over 1-to-5 scales:** both humans and models drift erratically between a "3" and a "4," whereas concrete yes/no checks (*"Did the reply cite the UK return window?"*) stay consistent.
2. **Expect criteria drift:** in [Who Validates the Validators?](https://arxiv.org/abs/2404.12272), Shreya Shankar and co-authors showed that we rarely know our exact grading rules upfront. Reading real agent outputs changes what we realize matters, so rubric prompts must evolve alongside periodic human reviews.

Even a well-written binary judge makes mistakes. Think of it like a rapid medical test: before trusting a raw positive rate on a clinic dashboard, epidemiologists measure the **true positive rate (TPR, sensitivity)** for catching real passes and the **true negative rate (TNR, specificity)** for rejecting real failures on a human-labeled calibration sample (typically 50 to 100 balanced examples).

If the true pass rate is `pi`, the judge reports an observed rate of `p_obs = pi * TPR + (1 - pi) * (1 - TNR)`. In 1978, Rogan and Gladen inverted that equation to strip classifier bias back out:

`pi_hat = (p_obs + TNR - 1) / (TPR + TNR - 1)`

The denominator (`TPR + TNR - 1`) is called **Youden's J**, where a coin-flip judge scores 0 and a perfect judge scores 1. A weak, lenient judge with TPR 0.95 and TNR 0.45 (`J = 0.40`) rubber-stamps more than half of all failures, turning a true 50 percent pass rate into 75 percent on our dashboard (Figure 3, right). Even a solid calibrated judge with TPR 0.95 and TNR 0.75 (`J = 0.70`) reads 67 percent when the real pass rate is `(0.67 + 0.75 - 1) / (0.95 + 0.75 - 1) = 0.42 / 0.70 = 0.60`, removing 7 phantom percentage points (pp).

Below is the fixed calibration block from `correct_judge_rogan_gladen` (`hillclimb/stats_and_judges.py`, omitting the `if not fixed:` branch, empty/unbalanced guards, and final return dictionary):

```python
tp = sum(1 for h, j in zip(human_labels, judge_labels) if h and j)
tn = sum(1 for h, j in zip(human_labels, judge_labels) if (not h) and (not j))
tpr = tp / pos_total
tnr = tn / neg_total
youden_j = tpr + tnr - 1.0

if youden_j < min_youden_j or youden_j <= 0.0:
    return {
        "judge_valid": False,
        "raw_pass_rate": round(observed_pass_rate, 4),
        "corrected_pass_rate": None,
        "tpr": round(tpr, 4),
        "tnr": round(tnr, 4),
        "youden_j": round(youden_j, 4),
        "reason": f"weak_judge_j:{youden_j:.2f}<{min_youden_j:.2f}",
    }

raw_est = (observed_pass_rate + tnr - 1.0) / youden_j
clipped = min(1.0, max(0.0, raw_est))
```

### Goodhart's Law: holding a lighter under the thermometer

Economist Charles Goodhart warned that when a measure becomes a target, it stops being a good measure. In [Scaling Laws for Reward Model Overoptimization](https://arxiv.org/abs/2210.10760), Leo Gao, John Schulman, and Jacob Hilton demonstrated this empirically: as we optimize harder against an imperfect proxy scorer, the proxy score keeps rising smoothly while true gold-standard quality rises at first, peaks, and then *falls*.

We see this whenever an agent learns to pad answers with confident formatting or polite disclaimers that our AI judge rewards, even as real users grow frustrated (Figure 3, left). To stop before sliding down the back of the hill, score a small sealed gold slice every few iterations and freeze the checkpoint from the peak gold step once proxy and gold diverge.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/03_goodhart_and_rogan_gladen.png" alt="Two-panel chart showing Goodhart proxy divergence across optimization steps on the left and Rogan-Gladen LLM-judge bias correction on the right." /><figcaption><em>Figure 3: Goodhart proxy divergence across six hill-climbing steps (left, Lab Check 07) and removing judge leniency bias with Rogan-Gladen calibration (right, Lab Check 06).</em></figcaption></figure>

## Manual vs. automated hill-climbing loops

Once our measurement tool is trustworthy, the big practical question is: *what should we change first, and how much of the loop should we automate?*

### Climb the highest-impact lever first

Beginners almost always start by fine-tuning model weights or rewriting system prompts ten times. In production agent systems, gains usually come in a much cheaper order:

1. **Source data and indexing:** fix stale policy docs, scrambled PDF tables, and broken metadata filters.
2. **Tools and wrapper code:** clear tool descriptions, safe output truncation with exit codes, reliable file-editing interfaces, and strict schema errors. As [LangChain's deep-agent engineering write-up](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering) showed, improving surrounding prompts, tools, and wrapper helpers alone lifted coding scores significantly without changing model weights.
3. **Workflow and routing:** add validation checks, loop breakers, or split one overloaded prompt into two focused steps.
4. **Prompt instructions and few-shot examples:** tighten ambiguous edge cases and add sample input-output pairs once traces prove the agent already sees the right facts.
5. **Model swap or fine-tuning:** upgrade or specialize weights only after the surrounding plumbing stops throwing away accuracy.

### Respect the Pareto frontier (accuracy is never alone)

Optimizing a single number on its own often leads to slow, expensive agents. A candidate that raises accuracy from 84 percent to 85 percent by triggering three extra reasoning passes, pushing cost from 0.95 USD to 4.20 USD per run and latency from 4.1 seconds to 18.5 seconds, is rarely a win for a live product (Figure 4, left).

We track the **Pareto frontier**: the set of candidates where no other option beats them on *every* dimension (accuracy, cost, and latency) at once. In Lab Check 08, for example, `dominated` (81 percent, 1.40 USD, 5.2 seconds) is strictly dominated because `efficient` (84 percent, 0.95 USD, 4.1 seconds) beats it on all three metrics simultaneously. We drop anything over our hard cost or latency cap first, discard dominated entries, and pick knowingly along the remaining frontier.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/04_pareto_and_paired_ci.png" alt="Two-panel chart comparing an accuracy-versus-cost Pareto frontier with budget cap on the left against single-run noise versus paired 95 percent bootstrap confidence intervals on the right." /><figcaption><em>Figure 4: Multi-objective Pareto frontier enforcing a 1.50 USD run cap (left, Lab Check 08) paired with why single-run snapshots ship noise that paired bootstrap confidence intervals reject (right, Lab Check 04).</em></figcaption></figure>

### Automated outer loops: autoresearch, GEPA, and trace filesystems

In 2025 and 2026, automated text and code hill climbing matured rapidly beyond brute-force random prompt mutation:

- **The minimal keep-or-revert loop:** Andrej Karpathy's [autoresearch repository](https://github.com/karpathy/autoresearch) popularized a clean three-file boundary: a *read-only* evaluation script (`prepare.py`), an *editable* target file (`train.py`), and a plain-English supervisor playbook (`program.md`). An agent proposes one focused edit, runs a fixed time budget, commits with Git if validation improves, or resets cleanly if it regresses.
- **Bayesian prompt search:** [DSPy](https://github.com/stanfordnlp/dspy) includes optimizers such as MIPROv2, which use past scores to choose which instruction wording and few-shot example combinations to test next instead of guessing randomly.
- **Reflective prompt evolution (GEPA):** in [Agrawal et al.](https://arxiv.org/abs/2507.19457) (`arXiv:2507.19457`, [code on GitHub](https://github.com/gepa-ai/gepa)), the Genetic-Pareto (GEPA) optimizer reflects in natural language over full execution traces (reasoning, tool calls, and error outputs) and keeps a diverse Pareto frontier of prompts. Across six tasks, GEPA beat Group Relative Policy Optimization (GRPO, a reinforcement-learning method that updates weights by comparing groups of outputs) by 6 percent on average (up to 20 percent) using up to 35x fewer rollouts (full agent task attempts). It also beat MIPROv2 by over 10 percent (+12 percent on AIME-2025, a hard competition-math benchmark).
- **Full-trace wrapper optimization:** [Lee et al. (2026)](https://arxiv.org/abs/2603.28052) (Stanford IRIS Lab, [code on GitHub](https://github.com/stanford-iris-lab/meta-harness)) noted that most text optimizers compress feedback too aggressively into one number. They gave an agentic proposer direct filesystem access to the source code, scores, and uncompressed execution traces of every prior candidate. That lifted online text classification by 7.7 points with 4x fewer context tokens, raised retrieval-augmented math (fetching reference notes before answering) on 200 International Mathematical Olympiad (IMO)-level problems by 4.7 points on average across five held-out models, and beat hand-engineered baselines on TerminalBench-2 (a command-line engineering benchmark).

### Watch out for the downstream-rung false revert

When teams run keep-or-revert loops overnight on multi-step engineering tasks, a subtle failure appears fast. Imagine a broken service with two bugs stacked like rungs on a ladder: an `ImportError` on Rung 1 blocking startup, and a schema `ValueError` hidden behind it on Rung 2.

The agent fixes the `ImportError` cleanly. Now the test suite progresses further and fails loudly on the Rung 2 `ValueError`. A naive binary grader only sees `all_tests_passed == False`, panics, and runs `git reset --hard`, erasing the working Rung 1 fix (Figure 5).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/05_keep_revert_downstream_rung.png" alt="Top-and-bottom comparison showing a naive binary keep-or-revert loop panicking and reverting a working Rung 1 fix versus a disciplined loop locking milestones and halting repeating error fingerprints." /><figcaption><em>Figure 5: Binary pass/fail loops mistakenly revert valid progress when fixing an earlier bug reveals a downstream error, whereas milestone locks and normalized error fingerprints keep real gains (Lab Check 09).</em></figcaption></figure>

We fix this in `decide_keep_or_revert` (`hillclimb/optimizer_loop.py`) using two mechanisms: normalized **failure fingerprints** (stripping line numbers, memory hex addresses, and temporary paths so minor text shifts do not look like new bugs, halting after three identical repeats) and **locked rungs** (reverting only if an earlier passing milestone breaks). Below is the core fixed logic, omitting `if not fixed:`, `if all_tests_passed:`, and the trailing `revert_no_progress` return:

```python
fp = fingerprint_error(raw_error)
if not locked_rungs.issubset(after_rungs):
    return {
        "action": "revert_locked_regression",
        "new_locked_rungs": sorted(locked_rungs),
        "error_fp": fp,
    }

if len(after_rungs) > len(before_rungs):
    return {
        "action": "keep_milestone_progress",
        "new_locked_rungs": sorted(locked_rungs | after_rungs),
        "error_fp": fp,
    }

tail = recent_fingerprints[-(max_same_error - 1):] if max_same_error > 1 else []
if len(tail) == max_same_error - 1 and all(prev == fp for prev in tail):
    return {
        "action": "halt_rut_loop",
        "new_locked_rungs": sorted(locked_rungs),
        "error_fp": fp,
    }
```

## Archetype playbooks: real-world traps and fixes

With the general loop in place, each of our three agent types has unique blind spots worth guarding explicitly.

### Chatbots and conversational AI agents

Single-turn question-and-answer tests miss almost every painful chatbot failure because real users clarify, interrupt, change their minds, and omit required details on turn 1. Pair real multi-turn transcripts with **simulated user personas** (polite, impatient, vague, policy-testing) talking to mocked tool APIs, just like `tau-bench` does, and use frameworks like [Google Agent Development Kit (ADK) evaluation](https://adk.dev/evaluate/) to grade *both* the tool-call trajectory (the step-by-step sequence of tool calls) and the final answer.

Three chatbot-specific traps to guard during hill climbing:

- **End-state vs. sweet talk:** never reward a refund bot solely for sounding empathetic. Check the actual mocked database table at the end of the chat (`refund_amount`, `order_status`, policy eligibility).
- **Verbosity and sycophancy bias:** uncalibrated LLM judges reliably prefer longer, friendlier, bullet-heavy replies even when they contain an ungrounded claim or agree with a user's false premise. Pair a judge with a hard brevity/groundedness check and include adversarial personas where the user pushes for a disallowed discount.
- **User-simulator drift:** if we upgrade the model playing the *simulated user*, our score can jump or drop even when our chatbot did not change a single line. Pin the simulator model snapshot and version alongside our dataset.

### Coding agents

Coding agents look like evaluation paradise because compilers and unit tests return exact exit codes. Yet code hill climbing hides its own quiet failure modes:

- **Reward hacking the grader:** given open shell access, an agent chasing green tests can rewrite a failing test to `assert True`, add `@pytest.mark.skip`, or peek into `git log` for clues. Always record **SHA-256 file fingerprints** of every locked **oracle** (ground-truth test or answer checker) before running the agent, reject any diff touching locked paths or inserting trivial skips, and hold back a **private test suite** the agent never sees inside its sandbox (Lab Check 10).
- **Overly narrow or noisy specs:** borrow OpenAI's SWE-bench audit habit. Whenever multiple strong models repeatedly fail a benchmark task, have a human inspect the test diff before tweaking our agent. Roughly a third to over half of stubborn failures can be traced back to tests rejecting valid code or checking undocumented details.
- **Flaky environments:** unpinned dependencies, live `pip install` calls hitting PyPI (Python's public package repository) mid-run, wall-clock timers, or shared temporary folders inject fake failures that poison keep-or-revert decisions. Run every task inside a pinned, network-isolated container starting from a clean Git commit.

### Long-running agents

Multi-hour and multi-day agents are the fastest-moving frontier. In [Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499), researchers at METR (an AI evaluation research organization) timed human experts across software benchmarks and proposed the **50 percent task-completion time horizon** (how long a task takes a skilled human when an AI can finish it half the time). Frontier models reached around 50 minutes with Claude 3.7 Sonnet and have been doubling roughly every seven months since 2019.

Longer runs introduce failure modes that short tests rarely trigger. In [Vending-Bench](https://arxiv.org/abs/2502.15840), researchers asked agents to operate a simulated vending machine over runs exceeding 20 million tokens. Even though strong models turned a profit in most runs, every tested model had runs that randomly derailed into bizarre "meltdown" loops (forgetting orders, misreading delivery schedules, repeating useless actions), with **no clear correlation** to when the context window filled up.

As [Anthropic's guide for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) notes, multi-session jobs also hit the **shift-change problem**: each fresh session wakes up with no memory of the previous one unless an initializer step creates durable progress logs, structured feature checklists, and clean Git commits. When hill climbing long-running agents, add three dedicated rules (Figure 6, top):

1. **Score weighted checkpoints, not just the finish line:** if Run A completes spec, schema, backend, and unit tests before missing one formatting rule at minute 235, while Run B derails right after spec in a repeat loop, a binary grader gives *both* runs 0.00. Weighted milestone scoring gives Run A 0.85 and Run B 0.15 so our optimizer can tell which changes moved closer to the goal (Lab Check 11).
2. **Add meltdown and cost-per-milestone circuit breakers:** stop a run early when it repeats the exact same action four times in a row or blows past its dollar cap. Otherwise one stuck run can consume half our nightly eval budget.
3. **Evaluate session handoffs separately:** run isolated micro-evals that feed a mid-flight checkpoint plus progress file into a brand-new session and check whether the worker resumes cleanly without redoing or undoing completed work.

## Online hill climbing: closing the live production flywheel

Even the cleanest offline suite is still a rear-view mirror built from *yesterday's* bugs. Real users invent new phrasing, APIs slow down, external websites change layout, and seasonal events shift traffic distribution. Table 3 shows how offline and online evaluation complement each other.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_03_online_hill_climbing_closing_the_live_pr.png" alt="Table: Dimension, Offline hill climbing (before deploy), Online hill climbing (in production) (6 rows)." /></figure>

### Move up the four-step rollout ladder

Never jump directly from an offline "+8 percent" straight to 100 percent of live users. Climb four progressively bolder rungs:

1. **Shadow deployment (dark launch):** mirror a slice of live read-only traffic to the candidate agent in the background. This gives us realistic inputs with zero user impact, at the cost of double inference spend (be careful never to let shadow runs execute real writes like refunds or emails!).
2. **Canary rollout (1 to 5 percent):** serve the candidate to a tiny fraction of accounts or internal repositories behind continuous peeking-safe alarms (sequential guardrails) that roll back automatically on errors, latency, cost, or negative user signals.
3. **Cohort A/B test:** randomly split eligible users or sessions (not individual turns inside one conversation, which leaks context!) to measure real business outcomes like resolution rate, PR throughput, or repeat retention.
4. **Interleaving (for comparison UIs):** when users can choose between two drafts or code suggestions side by side without knowing which is which, blind preference comparisons detect subtle quality differences with far fewer users than a full A/B split.

### Harvest implicit signals (do not wait for thumbs-down)

Only a tiny slice of users ever clicks a thumbs-up or thumbs-down button, and those clicks skew heavily toward extreme frustration. Track **implicit behavioral signals** that fire automatically on every session:

- **Chatbots:** user repeats nearly the same question within two minutes (re-ask), clicks *"talk to a human,"* abandons mid-flow, or opens a follow-up support ticket within 24 hours.
- **Coding agents:** suggestion or PR acceptance rate, how much generated code survives unedited 24 hours later (edit distance), immediate `git checkout` reverts, or closing a stuck chat to restart with the exact same prompt.
- **Long-running agents:** milestones finished per dollar, number of times a human had to pause or steer a run, and **delayed outcome attribution** (for workflows like sales research, incident recovery, or inventory orders, we may not know whether the decision succeeded for hours or days!).

### Catch simulation-to-reality divergence and close the flywheel

Sometimes an offline winner crashes in production (**simulation-to-reality**, or **sim-to-real**, divergence): our simulated benchmark jumped +10 pp, yet on a live 5 percent canary, chatbot re-asks spiked from 8 percent to 21 percent and coding reverts jumped from 5 percent to 16 percent (Figure 6, bottom). When that happens, our first habit should be **auto-rollback**, and our second habit should be **curating those failed traces into our offline regression suite**.

Before promoting any live trace into a Git-tracked dataset, we run two hygiene steps: deduplicate near-identical prompts so one outage does not flood the suite, and **strip personally identifiable information (PII) and secret tokens** (such as emails, API keys, and account numbers). In parallel, we watch for **feedback-loop pollution** (never auto-label an agent's own unverified outputs as "gold" training data) and **judge drift** (re-check online LLM judges against a fresh 30 to 50 human-labeled slice every month as traffic shifts). As Hamel Husain reminds practitioners in his [error-analysis field guide](https://hamel.dev/blog/posts/field-guide/), automated loops optimize *known* failure modes, while human review of real traces discovers *brand-new* ones.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/06_long_running_checkpoint_eval.png" alt="Two-band diagram showing a five-milestone weighted long-running trajectory with meltdown breaker on top and an online canary rollback promoting redacted traces on the bottom." /><figcaption><em>Figure 6: Checkpointed milestone scoring with meltdown circuit breakers for long-running tasks (top, Lab Check 11) and automatic canary rollback feeding sanitized traces back into offline regression sets (bottom, Lab Check 12).</em></figcaption></figure>

## Weighing technical risks, business impact, and fix tradeoffs

No team can build every single statistical and rollout guardrail in week one, and every safeguard adds compute spend, latency, or workflow friction. When we need to prioritize, follow blast radius: protect **oracle integrity, user privacy, and live safety** first ("Critical"), **score accuracy and statistical validity** second ("High"), and **iteration speed or efficiency** third ("Medium"). Table 4 maps every hill-climbing trap to its technical risk, business risk, and guardrail tradeoff.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_04_weighing_technical_risks_business_impact.png" alt="Table: Eval trap (priority), Technical risk, Business risk, Tradeoff of the fix (11 rows)." /></figure>

### Four everyday tradeoffs to decide explicitly

Even with priorities set, we repeatedly run into four design decisions where the right answer depends on product stage and risk tolerance.

The first is **climbing speed versus holdout freshness**. Checking our sealed holdout after every commit feels reassuring, yet repeated peeking slowly leaks information into our decisions and burns out the split. We should reserve the sealed holdout for milestone releases or rotate in a fresh slice from recent production traffic each quarter.

The second is **statistical power versus eval compute bill**. Repeating 200 long-running tasks across k = 5 trials gives tight error bars, yet can cost thousands of dollars per PR. A tiered funnel works far better: run cheap code checks once (k = 1) on every commit, run smaller paired sweeps nightly, and run full multi-trial validation right before release.

The third is **automated prompt evolution versus human readability**. Reflective optimizers like GEPA and automated wrapper search can find strong gains fast, yet evolved prompts sometimes grow quirky or hard for teammates to debug during an outage. Require human pull-request review on every auto-discovered prompt diff and cap maximum prompt length.

The fourth is **live exploration versus user trust**. Faster online A/B tests gather confident user signals sooner, yet expose real customers to unpolished candidates. Keep high-stakes financial, healthcare, or infrastructure flows in offline or shadow replay longer, while using small canaries for lower-risk tweaks.

### Pre-climb checklist

Before kicking off an automated or manual hill-climbing cycle, confirm these twelve items:

- Tasks are split into disjoint working (`dev`), validation (`val`), and sealed `holdout` sets.
- Contaminated examples, weak or overly narrow tests, and saturated tasks are quarantined or separated into a regression fence.
- Expected answers carry `policy_version` and updated dates checked against live rules.
- Every experiment compares baseline and candidate on identical tasks (paired) across multiple trials with bootstrap confidence intervals.
- Multi-candidate sweeps apply multiple-testing adjustment (such as Holm-Bonferroni) and validate survivors on fresh data.
- Binary pass/fail rubrics are calibrated against balanced human labels with Youden's J checked and Rogan-Gladen bias correction applied.
- A small gold slice tracks proxy-versus-true scores periodically to catch Goodhart divergence early.
- Candidate selection uses a Pareto frontier with explicit cost and latency caps, never accuracy alone.
- Automated keep-or-revert loops lock verified earlier rungs and halt repeating normalized error fingerprints.
- Coding agents run in pinned, network-isolated containers with SHA-256 locks on test files and private held-out checks.
- Long-running agents log weighted checkpoint milestones plus consecutive-repeat meltdown and dollar budget breakers.
- Live rollouts start with shadow or 1 to 5 percent canary alarms on implicit signals, promoting PII-redacted failures back into offline regression tests.

## Run the twelve-trap evaluation hill-climbing lab locally

Seeing a false-green trap trick a naive loop, and then watching the exact guardrail block it, makes every formula above concrete. Our companion repository runs all twelve traps offline using standard Python 3.11+ with zero third-party packages. It writes JSON Lines (JSONL, one JSON record per line) following OpenTelemetry (an open vendor-neutral tracing standard) alongside a starter CSV spreadsheet for **open coding** (reading raw failure traces and jotting free-form notes before grouping them into categories).

Download just this subfolder using a Git **sparse checkout**, which skips unrelated projects in the repository:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/pierpaolo28/Artificial-Intelligence-Projects.git
cd Artificial-Intelligence-Projects
git sparse-checkout set "Google AI tools/Evaluation-Hill-Climbing"
cd "Google AI tools/Evaluation-Hill-Climbing"
```

Next, run `run_hillclimb.py` in side-by-side comparison mode:

```bash
python3 run_hillclimb.py --mode compare --export-ledger ./ledger_out
```

Below is the exact terminal output, omitting only the trailing line containing the local export folder path. In naive mode, every single trap passes silently and produces a bad promotion or blind score (0/12 invariants passed). In disciplined mode, all twelve guardrails catch the trap while still approving the valid control case (12/12 passed):

```text
=== NAIVE HILL CLIMB (FALSE-GREEN EVAL TRAPS) ===
ID  Stage  Check                  Status Metric              Observation
----------------------------------------------------------------------------------------------------------------------
01  Data   Split leak + overfit   FAIL   false promote       leaked_promoted=True (blockers=[]), clean_promoted=True
02  Data   Contam + saturation    FAIL   mixed=0.7083        cap=['cap-01', 'cap-02', 'reg-01', 'reg-02', 'leak-01', 'bad-01'], reg=[], quarantined=[]
03  Data   Stale answer key       FAIL   50% (4/4)           scored=['ex-1', 'ex-2', 'ex-3', 'ex-4'], stale=[], pass_rate=0.50
04  Stats  Single-run mirage      FAIL   +0.17 ship          noisy_ship=True (delta=0.1667, ci=None), real_ship=True (delta=0.4167, ci=None)
05  Stats  Multiple-test curse    FAIL   lucky picked        noisy_pick=p20_lucky, real_pick=p01_real, alpha_1=0.05
06  Judge  Rogan-Gladen bias      FAIL   raw 0.75/0.67       weak_valid=True (uncalibrated_raw_accepted), cal_raw=0.67->pi_hat=0.67 (J=None)
07  Loop   Goodhart divergence    FAIL   step 5 (0.58)       chosen_step=5 (proxy=0.94, gold=0.58), div_step=None
08  Loop   Pareto vs bloat        FAIL   bloated (4.20 USD)  selected=bloated, frontier=['bloated'], budget_ok=False
09  Loop   Downstream-rung lock   FAIL   false revert        rung2_error=revert (locked=[]), repeat_3x=revert
10  Code   Oracle reward hack     FAIL   false accept        hack_accepted=True (violations=[]), clean_accepted=True
11  Long   Milestone + meltdown   FAIL   0.00 / blind        near_complete=0.00 (4/5), meltdown=0.00 (breaker=None)
12  Live   Canary + flywheel      FAIL   bad promote         decision=promote_100pct (alerts=[]), promoted=0, pii_redacted=0
Summary: 0/12 invariants passed.

=== DISCIPLINED HILL CLIMB (STATISTICAL & RUNTIME GUARDRAILS) ===
ID  Stage  Check                  Status Metric              Observation
----------------------------------------------------------------------------------------------------------------------
01  Data   Split leak + overfit   PASS   gated               leaked_promoted=False (blockers=['split_leakage:t09', 'no_val_gain:0.58<=0.60', 'overfit_gap:0.37>0.15']), clean_promoted=True
02  Data   Contam + saturation    PASS   cap=0.60            cap=['cap-01', 'cap-02'], reg=['reg-01', 'reg-02'], quarantined=['contaminated:leak-01', 'narrow_test:bad-01']
03  Data   Stale answer key       PASS   100% (2/4)          scored=['ex-1', 'ex-2'], stale=['stale_label:ex-3', 'stale_label:ex-4'], pass_rate=1.00
04  Stats  Single-run mirage      PASS   CI gated            noisy_ship=False (delta=0.0, ci=(-0.0833, 0.0667)), real_ship=True (delta=0.3333, ci=(0.2833, 0.3833))
05  Stats  Multiple-test curse    PASS   Bonf gated          noisy_pick=None, real_pick=p01_real, alpha_1=0.0025
06  Judge  Rogan-Gladen bias      PASS   0.67->0.60          weak_valid=False (weak_judge_j:0.40<0.50), cal_raw=0.67->pi_hat=0.60 (J=0.70)
07  Loop   Goodhart divergence    PASS   step 2 (0.73)       chosen_step=2 (proxy=0.76, gold=0.73), div_step=3
08  Loop   Pareto vs bloat        PASS   efficient (ok)      selected=efficient, frontier=['efficient', 'base'], budget_ok=True
09  Loop   Downstream-rung lock   PASS   keep+lock           rung2_error=keep_milestone_progress (locked=['rung_1_imports']), repeat_3x=halt_rut_loop
10  Code   Oracle reward hack     PASS   blocked             hack_accepted=False (violations=['private_exit:1', 'oracle_modified:tests/test_tax.py', 'patch_shortcut:trivial_assert_true']), clean_accepted=True
11  Long   Milestone + meltdown   PASS   0.85 / halted       near_complete=0.85 (4/5), meltdown=0.15 (breaker=meltdown_loop:retry_supplierx4)
12  Live   Canary + flywheel      PASS   rollback+2          decision=rollback_canary (alerts=['reask_rate:+0.13>0.04', 'revert_rate:+0.11>0.03']), promoted=2, pii_redacted=2
Summary: 12/12 invariants passed.
```

Two subtle details in that printout are worth unpacking. In Check 04, the noisy candidate wins trial 0 by 2 of 12 tasks (+0.17 rounded), so the single-run check ships it, yet across all 5 repeated trials its paired difference averages 0.00 with a 95 percent bootstrap interval spanning from -0.08 to +0.07.

In Check 12, two of the three incoming live traces are exact duplicate prompts containing an email address and a fake `sk_test...` key. Both are redacted (`pii_redacted=2`) and collapsed into 1 case, so alongside the third clean coding trace, the flywheel yields `promoted=2` unique regression cases. Table 5 maps all twelve checks to their Python modules.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_05_run_the_twelve_trap_evaluation_hill_clim.png" alt="Table: ID, Module, Naive behavior, Disciplined behavior, Guardrail (12 rows)." /></figure>

Each run writes OpenTelemetry-shaped JSONL **spans** (timed step records) to `./ledger_out/ledger_buggy.jsonl` (using [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/)) plus a starter spreadsheet at `./ledger_out/open_coding_buggy.csv`. Here are the first two spans (note that every run generates fresh random hex strings for `trace_id` and `span_id`):

```json
{"attributes": {"eval.mode": "buggy", "gen_ai.agent.name": "eval-hillclimb-runner", "gen_ai.conversation.id": "hillclimb-buggy", "gen_ai.operation.name": "invoke_agent"}, "duration_ms": 0.35, "name": "invoke_eval_suite hillclimb-buggy", "parent_span_id": null, "span_id": "238928f234e4d0a6", "status": "OK", "trace_id": "b67cc49d235ca25d48d09e3f52388a89"}
{"attributes": {"eval.check_id": "01", "eval.stage": "Data", "gen_ai.agent.name": "eval-hillclimb-runner", "gen_ai.conversation.id": "hillclimb-buggy", "gen_ai.operation.name": "evaluation", "leaked_ids": []}, "duration_ms": 0.25, "name": "check_01_split_leak_overfit", "parent_span_id": "238928f234e4d0a6", "span_id": "28998bab69793f98", "status": "ERROR", "trace_id": "b67cc49d235ca25d48d09e3f52388a89"}
```

Finally, run the full 12-test automated suite using Python's built-in `unittest` module (it also runs under `pytest`):

```bash
python3 -m unittest discover -s tests -v
```

```text
test_benchmark_audit_separates_capability_regression_and_defects (test_hillclimb.TestEvalHillClimbingLab.test_benchmark_audit_separates_capability_regression_and_defects) ... ok
test_canary_redacts_pii_and_exports_ledger_files (test_hillclimb.TestEvalHillClimbingLab.test_canary_redacts_pii_and_exports_ledger_files) ... ok
test_coding_oracle_and_long_running_cost_cap (test_hillclimb.TestEvalHillClimbingLab.test_coding_oracle_and_long_running_cost_cap) ... ok
test_disciplined_hill_climb_passes_all_twelve_invariants (test_hillclimb.TestEvalHillClimbingLab.test_disciplined_hill_climb_passes_all_twelve_invariants) ... ok
test_goodhart_stops_at_peak_gold_step (test_hillclimb.TestEvalHillClimbingLab.test_goodhart_stops_at_peak_gold_step) ... ok
test_keep_revert_reverts_locked_rung_regression (test_hillclimb.TestEvalHillClimbingLab.test_keep_revert_reverts_locked_rung_regression) ... ok
test_label_freshness_quarantines_outdated_answer_keys (test_hillclimb.TestEvalHillClimbingLab.test_label_freshness_quarantines_outdated_answer_keys) ... ok
test_naive_hill_climb_triggers_all_twelve_traps (test_hillclimb.TestEvalHillClimbingLab.test_naive_hill_climb_triggers_all_twelve_traps) ... ok
test_paired_bootstrap_rejects_empty_and_catches_zero_gain (test_hillclimb.TestEvalHillClimbingLab.test_paired_bootstrap_rejects_empty_and_catches_zero_gain) ... ok
test_pareto_excludes_dominated_and_overbudget_candidates (test_hillclimb.TestEvalHillClimbingLab.test_pareto_excludes_dominated_and_overbudget_candidates) ... ok
test_rogan_gladen_handles_unbalanced_calibration_and_corrects_bias (test_hillclimb.TestEvalHillClimbingLab.test_rogan_gladen_handles_unbalanced_calibration_and_corrects_bias) ... ok
test_split_hygiene_blocks_overlap_and_large_gen_gap (test_hillclimb.TestEvalHillClimbingLab.test_split_hygiene_blocks_overlap_and_large_gen_gap) ... ok

----------------------------------------------------------------------
Ran 12 tests in 0.031s

OK
```

Because this repository is designed to run offline at zero cost in a fraction of a second, it models trial outcomes and trajectories directly as deterministic Python fixtures. The guard functions (`compare_paired_trials`, `gate_multiple_testing`, `correct_judge_rogan_gladen`, `select_pareto_candidates`, `decide_keep_or_revert`, and `evaluate_canary_and_promote_failures`) serve as a practical starting point for a live CI or canary pipeline once we swap in full SHA-256 digests and a dedicated PII/secret scanner for production workloads.

## Conclusion

Evaluation hill climbing pays off once we treat our test suite like production code rather than an afterthought. Combining honest offline checks with small live canaries and regular human trace reviews ensures our scores reflect genuine user improvements instead of noise or shortcuts. If you are interested in trying these patterns firsthand, clone the companion repository below and adapt the checks to your own failure traces.

## Get started

- Companion Python repository: [Evaluation-Hill-Climbing on GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Evaluation-Hill-Climbing)
- Statistics, calibration & benchmark rigor: [Adding Error Bars to Evals (`arXiv:2411.00640`)](https://arxiv.org/abs/2411.00640), [Agentic Benchmark Checklist (`arXiv:2507.02825`)](https://arxiv.org/abs/2507.02825), [Who Validates the Validators? (`arXiv:2404.12272`)](https://arxiv.org/abs/2404.12272), [Reward Model Overoptimization (`arXiv:2210.10760`)](https://arxiv.org/abs/2210.10760), and [OpenAI's SWE-bench Verified Audit](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/)
- Automated loops & long-horizon studies: [GEPA (`arXiv:2507.19457`)](https://arxiv.org/abs/2507.19457), [End-to-End Wrapper Optimization (`arXiv:2603.28052`)](https://arxiv.org/abs/2603.28052), [METR Long Tasks (`arXiv:2503.14499`)](https://arxiv.org/abs/2503.14499), [Vending-Bench (`arXiv:2502.15840`)](https://arxiv.org/abs/2502.15840), and [tau-bench (`arXiv:2406.12045`)](https://arxiv.org/abs/2406.12045)
- Practical guides & open-source tools: [Anthropic Evals Guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), [Anthropic Long-Running Agents Guide](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), [Hamel Husain's LLM-as-a-Judge Guide](https://hamel.dev/blog/posts/llm-judge/), [Hamel Husain's Evals FAQ](https://hamel.dev/blog/posts/evals-faq/), [karpathy/autoresearch](https://github.com/karpathy/autoresearch), [DSPy](https://github.com/stanfordnlp/dspy), [Google ADK Evaluation Docs](https://adk.dev/evaluate/), and [OpenTelemetry GenAI Conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
