---
title: "Evaluation Hill Climbing for AI Agents"
layout: post
date: 2026-12-05
mathjax: false
---

![Offline-to-online evaluation hill-climbing stack covering clean dataset splits, paired confidence intervals, keep-or-revert Pareto loops, and live rollout flywheels.](https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/cover.png)<br><em>How to measure, optimize, and ship better chatbots, coding agents, and long-running agents</em>

## Introduction

Getting a first AI agent demo running takes an afternoon. Turning that demo into a system that improves steadily every week without silently breaking yesterday's fixes is much harder.

Most teams start out changing prompts by feel. We notice a bad chatbot reply, tweak two sentences in the system instructions, re-run three favorite questions, and deploy. A week later, support escalations tick up, coding-agent pull requests (PRs) get reverted, or token bills double with no obvious culprit.

**Evaluation hill climbing** replaces guesswork with a simple discipline: measure an agent against a repeatable task suite, change one lever at a time, and keep the edit only when the score genuinely moves up. In practice, evaluation loops fail silently when scores climb because we memorized a tiny test set, trusted an overly lenient AI grader, got lucky on one noisy run, or let a coding agent weaken its own unit test.

In this guide, we walk through honest offline and online hill climbing across chatbots, coding agents, and long-running agents. Every concept maps to a zero-dependency twelve-trap Python repository on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Evaluation-Hill-Climbing) that runs locally with no paid API keys.

### What evaluation hill climbing means

Picture hiking up a foggy hill using a handheld altimeter. We take one step, check whether the reading rose, keep the step if it did, or step back if it dropped. Our agent (model, instructions, tools, retrieval setup, and wrapper code) is the hiker, and our **evaluation suite (eval)** is the altimeter.

Offline hill climbing runs inside continuous integration (CI) against saved tasks so every tweak faces identical conditions, while online hill climbing tracks real production users and feeds fresh failures back into the offline suite (Figure 1). Teams usually start with a **manual loop** (an engineer inspects traces and edits one thing), grow into **semi-automated sweeps** (scripts test chunk sizes or models across trials), and eventually add an **automated outer loop** (a proposer model inspects failing traces, writes candidate edits, and keeps or reverts via Git).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/01_hill_climbing_flywheel.png" alt="Closed offline-to-online evaluation hill-climbing flywheel linking clean dataset splits, single-lever mutations, paired multi-trial measurement, keep-or-revert gating, canary rollout, and live failure promotion." /><figcaption><em>Figure 1: The closed offline-to-online hill-climbing flywheel connecting repeatable CI experiments with live production signals and human error analysis.</em></figcaption></figure>

## Comparing chatbots, coding agents, and long-running agents

Copying a chatbot evaluation template onto a coding assistant or a four-hour background workflow rarely works. As task duration stretches from seconds to days, feedback granularity changes completely (Figure 2 and Table 1).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/02_three_agent_archetypes.png" alt="Three-column comparison of evaluation hill climbing across chatbots, coding agents, and long-running agents showing horizon, offline setup, grader stack, online signals, and top trap." /><figcaption><em>Figure 2: Core architectural differences when designing offline and online hill-climbing loops for chatbots, coding agents, and long-running agents.</em></figcaption></figure>

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_01_comparing_chatbots_coding_agents_and_lon.png" alt="Table: Dimension, Chatbots &amp; support agents, Coding agents, Long-running agents (6 rows)." /></figure>

## Datasets, source-data hygiene, and benchmark flaws

Before writing any optimizer, we need an honest hill to climb. Following Anthropic's guide on [demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), separate *transcripts* (what the agent wrote) from *outcomes* (what actually changed in the database or repo), and maintain two separate suites:

- **Capability evals:** hard, realistic tasks where our agent currently starts around 20 to 60 percent, giving room to measure genuine gains.
- **Regression evals:** solved behaviors near 100 percent accuracy. Graduate tasks here once solved so future edits never break them quietly.

### Three disjoint data splits

Tuning prompts directly against a single folder of 40 test cases is like studying from the final exam paper. Split tasks into three non-overlapping sets: a **working set (`dev`)** we inspect directly during debugging, a **validation set (`val`)** used only to rank candidate versions fairly, and a **sealed `holdout` set** reserved for milestone releases or periodic audits.

Below is the fixed gate from `evaluate_split_hygiene` (`hillclimb/split_and_data.py`, omitting the return dictionary wrapper):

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

### Auditing the benchmark before blaming the agent

Even famous public benchmarks rot. In the [Agentic Benchmark Checklist (ABC)](https://arxiv.org/abs/2507.02825) (`arXiv:2507.02825`), Zhu and colleagues showed that flawed task setups or reward checks can skew relative performance by up to 100 percent, and auditing CVE-Bench cut overestimation by 33 percent.

In February 2026, OpenAI explained [why it stopped evaluating SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/). Auditing 138 problems (27.6 percent of the 500-problem set) that o3 did not consistently solve across 64 runs revealed that at least 59.4 percent had flawed tests: 35.5 percent were overly narrow (rejecting valid implementations), 18.8 percent were too wide (asserting unrequested behavior), and public GitHub exposure enabled training contamination.

Private company benchmarks decay the same way through duplicated tickets, leaky hints, and **stale answer keys**. When a refund policy changes from 30 days to 14 days, outdated labels penalize the *correct* agent. In `hillclimb/split_and_data.py`, `audit_benchmark_health` quarantines defective or leaked items and splits saturated tasks (95 percent or higher baseline) into the regression suite, while `audit_label_freshness` verifies every item's `policy_version` and `label_updated_at` before scoring.

## Variance, error bars, and calibrated judges

Hosted LLMs drift even at temperature 0 because variable request batching changes floating-point rounding order, and interactive tools add even more variance. Treating a raw 74 percent versus 72 percent jump as truth guarantees shipping noise.

### Avoiding single-run mirages

Evan Miller's [Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640) treats every eval as a finite sample of queries with real uncertainty bounds. Three habits keep comparisons honest:

- **Track both `pass@k` and `pass^k`:** introduced with [tau-bench](https://arxiv.org/abs/2406.12045), `pass@k` measures at least one win in k tries (interactive workflows), while `pass^k` measures k wins in a row (unattended automation). On `tau-bench` retail, GPT-4o succeeded under 50 percent once yet fell below 25 percent on `pass^8`.
- **Use paired bootstrap confidence intervals:** compute per-task differences (`candidate[i] - baseline[i]`), resample those differences with replacement thousands of times, and ship only when the entire 95 percent interval (2.5th to 97.5th percentile) stays above zero (`ci_low > 0`).
- **Cluster correlated tasks:** if ten questions quote the same PDF or test one flaky module, group standard errors by document or module so we do not overstate confidence.

Here is the fixed bootstrap core from `compare_paired_trials` (`hillclimb/stats_and_judges.py`, omitting input checks and wrapper lines):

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

### The multiple-testing winner's curse

Testing 20 useless prompt rewrites at a 5 percent false-positive threshold (`alpha = 0.05`) gives a 64 percent chance (`1 - 0.95^20`) of crowning at least one fake winner by luck alone. Sort candidates by ascending p-value and apply a **Holm-Bonferroni step-down threshold**: with 20 candidates, rank 1 must clear `p <= 0.0025` (0.05 divided by 20), rank 2 clears `p <= 0.0026` (0.05 divided by 19), stop at the first failure, and confirm any survivor on fresh validation tasks.

### Treating LLM-as-a-judge like an imperfect medical test

When code assertions cannot capture tone or nuance, teams reach for an **LLM-as-a-judge**. Following Hamel Husain's [LLM-as-a-judge guide](https://hamel.dev/blog/posts/llm-judge/) and [Who Validates the Validators?](https://arxiv.org/abs/2404.12272), use concrete **binary pass/fail rubrics** rather than 1-to-5 scales, and update criteria as real trace inspection exposes new requirements (criteria drift).

Before trusting an observed pass rate `p_obs`, calibrate the judge like a medical test against 50 to 100 balanced human-labeled examples to measure **true positive rate (TPR, sensitivity)** and **true negative rate (TNR, specificity)**. Rogan and Gladen (1978) invert the observation formula to recover the unbiased estimate:

`pi_hat = (p_obs + TNR - 1) / (TPR + TNR - 1)`

The denominator (`TPR + TNR - 1`) is **Youden's J** (0 for a coin flip, 1 for a perfect judge). A lenient judge with TPR 0.95 and TNR 0.45 (`J = 0.40`) inflates a true 50 percent pass rate to 75 percent (Figure 3, right). Even a strong judge with TPR 0.95 and TNR 0.75 (`J = 0.70`) reports 67 percent when the real rate is 60 percent, removing 7 phantom percentage points (`correct_judge_rogan_gladen` in `hillclimb/stats_and_judges.py`):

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

### Goodhart's Law and proxy over-optimization

When a proxy metric becomes the optimization target, agents learn to game it. In [Scaling Laws for Reward Model Overoptimization](https://arxiv.org/abs/2210.10760), Gao, Schulman, and Hilton showed that aggressive proxy optimization keeps lifting the proxy score even as true gold quality peaks and *drops*. Score a small sealed gold slice every few iterations and stop at the peak gold step once proxy and gold diverge (Figure 3, left).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/03_goodhart_and_rogan_gladen.png" alt="Two-panel chart showing Goodhart proxy divergence across optimization steps on the left and Rogan-Gladen LLM-judge bias correction on the right." /><figcaption><em>Figure 3: Goodhart proxy divergence across six hill-climbing steps (left, Lab Check 07) and removing judge leniency bias with Rogan-Gladen calibration (right, Lab Check 06).</em></figcaption></figure>

## Manual and automated hill-climbing loops

With an honest scoreboard in place, focus on *what* to change first and how much of the loop to automate.

### Choosing the highest-impact lever first

Teams often jump straight to fine-tuning weights or rewriting prompts endlessly. Cheaper, larger gains usually arrive in this order:

1. **Source data and indexing:** fix stale docs, scrambled PDF tables, and missing metadata filters.
2. **Tools and wrapper code:** sharpen tool schemas, log truncation, and file-editing surfaces. As [LangChain's deep-agent write-up](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering) showed, refining surrounding prompts, tools, and wrapper helpers lifts coding benchmarks without touching weights.
3. **Workflow and routing:** add validation gates, loop breakers, or split overloaded steps.
4. **Prompt wording and examples:** tighten edge-case instructions once traces confirm the right facts already appear in context.
5. **Model swap or fine-tuning:** upgrade weights only after fixing plumbing leaks.

### Respecting the Pareto frontier

Accuracy never stands alone. Raising accuracy from 84 to 85 percent while jumping cost from 0.95 USD to 4.20 USD and latency from 4.1 seconds to 18.5 seconds rarely helps a live product (Figure 4, left). Enforce hard cost and latency caps first, discard **dominated** candidates (beaten on every metric at once, like `dominated` at 81 percent / 1.40 USD / 5.2 seconds versus `efficient` at 84 percent / 0.95 USD / 4.1 seconds), and choose deliberately along the **Pareto frontier**.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/04_pareto_and_paired_ci.png" alt="Two-panel chart comparing an accuracy-versus-cost Pareto frontier with budget cap on the left against single-run noise versus paired 95 percent bootstrap confidence intervals on the right." /><figcaption><em>Figure 4: Multi-objective Pareto frontier enforcing a 1.50 USD run cap (left, Lab Check 08) paired with why single-run snapshots ship noise that paired bootstrap confidence intervals reject (right, Lab Check 04).</em></figcaption></figure>

### Automated outer loops in practice

Recent automated hill climbers go far beyond random prompt tweaks:

- **Minimal keep-or-revert loops:** Andrej Karpathy's [autoresearch](https://github.com/karpathy/autoresearch) splits a *read-only* evaluator (`prepare.py`), an *editable* target (`train.py`), and a supervisor playbook (`program.md`), committing wins via Git or resetting regressions under a fixed time budget.
- **Bayesian prompt search:** [DSPy](https://github.com/stanfordnlp/dspy) optimizers like MIPROv2 model past scores to choose instruction and few-shot combinations systematically.
- **Reflective prompt evolution (GEPA):** [Agrawal et al.](https://arxiv.org/abs/2507.19457) ([GitHub](https://github.com/gepa-ai/gepa)) reflect in natural language over full execution traces while keeping a Pareto frontier of prompts. Across six tasks, GEPA outperformed GRPO by 6 percent on average (up to 20 percent) using up to 35x fewer rollouts, and beat MIPROv2 by over 10 percent (+12 percent on AIME-2025).
- **Full-trace wrapper search:** [Lee et al. (2026)](https://arxiv.org/abs/2603.28052) ([GitHub](https://github.com/stanford-iris-lab/meta-harness)) give an agentic proposer direct filesystem access to source code, scores, and raw execution traces from prior candidates. That gained 7.7 points in online text classification with 4x fewer context tokens, lifted retrieval-augmented math across 200 IMO-level problems by 4.7 points on average across five held-out models, and beat hand-engineered TerminalBench-2 baselines.

### Avoiding downstream-rung false reverts

Suppose a broken service hides a schema `ValueError` (Rung 2) behind a startup `ImportError` (Rung 1). When an overnight agent fixes Rung 1 and exposes Rung 2, a naive binary loop sees `all_tests_passed == False` and runs `git reset --hard`, erasing valid progress (Figure 5).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/05_keep_revert_downstream_rung.png" alt="Top-and-bottom comparison showing a naive binary keep-or-revert loop panicking and reverting a working Rung 1 fix versus a disciplined loop locking milestones and halting repeating error fingerprints." /><figcaption><em>Figure 5: Binary pass/fail loops mistakenly revert valid progress when fixing an earlier bug reveals a downstream error, whereas milestone locks and normalized error fingerprints keep real gains (Lab Check 09).</em></figcaption></figure>

Prevent false reverts in `decide_keep_or_revert` (`hillclimb/optimizer_loop.py`) by **locking verified rungs** (reverting only when a previously passing milestone breaks) and hashing **normalized error fingerprints** (stripping line numbers, hex addresses, and temporary paths to halt after three identical repeats):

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

## Running the eval loop with Agents CLI

Teams that prefer not to wire evaluation runners from scratch can see these patterns in Google's open-source [Agents CLI](https://github.com/google/agents-cli/releases/tag/v1.17.0). Its framework-agnostic [evaluation guide](https://google.github.io/agents-cli/guide/evaluation/) centers on `eval_config.yaml`, where `eval run`, `eval generate`, `eval grade`, `eval compare`, and experimental `eval analyze` work across ADK, LangChain, and Claude Agent SDK templates (each template only changes how traces are generated). Custom metrics support both deterministic Python functions (locally or sandboxed via `execution: remote`) and LLM-as-a-judge rubrics with configurable `judge_model_sampling_count` (from 1 to 32), alongside built-in single-turn and `multi_turn_*` graders.

For CI gating and multi-objective trade-offs, setting per-metric `thresholds` (or `--fail-under metric=value`) returns exit code 1 on regression, and runs without thresholds print `RESULT: NOT GATED` instead of a false green pass. Splitting `eval generate` from `eval grade` lets us re-score saved traces without re-running the agent. From there, `eval compare` diffs before and after JSON results alongside token and cache-hit metrics documented in the [cost guide](https://google.github.io/agents-cli/guide/cost/) (Cloud Trace spans and BigQuery `v_llm_response` views).

On ADK Python projects, experimental outer-loop commands go further. `eval dataset synthesize` generates multi-turn scenarios with an LLM-backed user simulator, `eval optimize` runs **GEPA** reflective prompt tuning once manual fixes plateau, and `eval submit` (supporting `--experiment` and `--display-name` in version 1.17.0) offloads larger suites to the Gemini platform Eval Service. Note that `eval optimize` and `eval dataset synthesize` are ADK Python only right now, while the bundled `google-agents-cli-eval` [skill](https://google.github.io/agents-cli/reference/skills/) guides coding agents across the inner fix loop.

## Traps unique to each agent type

Table 1 outlined the overall setup for each archetype. Below are the sharpest blind spots that break hill climbing inside each category.

### Chatbots and conversational agents

Single-turn tests miss users who interrupt, contradict themselves, or leave out details on turn 1. Pair real multi-turn chats with simulated user personas hitting mocked APIs, and use tools like [Google ADK evaluation](https://adk.dev/evaluate/) to grade *both* tool trajectories and final outcomes. Guard against **sweet-talk grading** (check the mocked database row, not empathetic phrasing), **verbosity and sycophancy bias** (pair judges with brevity and adversarial discount-push personas), and **user-simulator drift** (pin the simulator model snapshot so score jumps reflect your agent, not the fake user).

### Coding agents

Exact compiler exit codes create a false sense of security. Guard against **reward hacking** (record SHA-256 hashes of locked oracle tests before running, reject edits adding `assert True` or `@pytest.mark.skip`, and keep a private test suite outside the sandbox), **defective specs** (audit any task where multiple strong models stall), and **flaky environments** (run inside pinned, network-isolated containers from a clean Git commit with zero live `pip install` calls).

### Long-running agents

In [Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499), METR showed that models' 50 percent task-completion time horizon reached around 50 minutes with Claude 3.7 Sonnet and has doubled roughly every seven months since 2019. Multi-hour runs trigger two distinct failures: in [Vending-Bench](https://arxiv.org/abs/2502.15840) (runs past 20 million tokens), every model occasionally derailed into random "meltdown" loops uncorrelated with context fill, while [Anthropic's long-running agent guide](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) documents the **shift-change problem** when fresh sessions lose prior progress without structured handoff files.

Grade long runs with **weighted checkpoint milestones** (so finishing 4 of 5 stages scores 0.85 instead of tying a crashed loop at 0.00, Figure 6 top), attach **meltdown and dollar circuit breakers** (halt after 4 repeated identical actions or budget overflow), and run **micro-evals on session handoffs** to verify fresh workers resume cleanly without redoing completed stages.

## Closing the live online flywheel

Offline suites only test yesterday's bugs. Table 2 shows how offline and online evaluation complement each other.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_02_closing_the_live_online_flywheel.png" alt="Table: Dimension, Offline hill climbing (before deploy), Online hill climbing (in production) (6 rows)." /></figure>

### The four-step rollout ladder

Never jump from an offline "+8 percent" straight to 100 percent of live users. Climb four steps: **shadow deployment** (mirror read-only traffic silently, never allowing live writes), a **1 to 5 percent canary** guarded by automated rollback alarms, a **cohort A/B test** randomized by user or session (never mid-conversation turns), and **blind interleaving** when UIs display two candidate drafts side by side.

### Implicit signals over thumbs-down clicks

Very few users click thumbs-down, and those clicks skew toward extreme frustration. Rely on automatic behavioral signals from Table 1 (rapid re-asks, human escalations, 24-hour code survival, `git checkout` reverts, human pauses, and delayed business outcomes that only settle hours or days later).

### Handling sim-to-real divergence

When an offline winner spikes re-asks or reverts on a live canary (**simulation-to-reality divergence**, Figure 6 bottom), trigger **automatic rollback** immediately and promote the failing traces back into the offline regression suite. Before committing traces to Git, deduplicate near-identical prompts and **strip PII and secret tokens** (emails, API keys, account IDs). Avoid **feedback-loop pollution** (never auto-label unverified agent outputs as gold ground truth), and recalibrate online judges monthly against 30 to 50 fresh human labels. As Hamel Husain notes in his [error-analysis field guide](https://hamel.dev/blog/posts/field-guide/), automated loops optimize *known* failures while human review discovers *new* ones.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/06_long_running_checkpoint_eval.png" alt="Two-band diagram showing a five-milestone weighted long-running trajectory with meltdown breaker on top and an online canary rollback promoting redacted traces on the bottom." /><figcaption><em>Figure 6: Checkpointed milestone scoring with meltdown circuit breakers for long-running tasks (top, Lab Check 11) and automatic canary rollback feeding sanitized traces back into offline regression sets (bottom, Lab Check 12).</em></figcaption></figure>

## Risks, business impact, and tradeoffs

Prioritize guardrails by blast radius: oracle integrity, privacy, and live safety first (**Critical**), score accuracy and statistical rigor second (**High**), and cost or speed efficiency third (**Medium**). Table 3 summarizes the main traps and tradeoffs.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/evaluation-hill-climbing/table_03_risks_business_impact_and_tradeoffs.png" alt="Table: Eval trap (priority), Technical risk, Business risk, Tradeoff of the fix (9 rows)." /></figure>

Four judgment calls depend on team stage:

- **Holdout freshness:** save sealed splits for milestone releases and rotate slices quarterly so repeated peeking does not leak information.
- **Tiered eval funnel:** run cheap k = 1 code checks per commit, smaller paired sweeps nightly, and full multi-trial validation before release.
- **Human-readable prompts:** review auto-evolved prompt diffs in PRs so optimizers like GEPA do not produce unreadable wording.
- **Rollout speed versus risk:** keep finance, healthcare, or infrastructure flows in shadow mode longer while using small canaries for lower-risk tweaks.

## Running the twelve-trap lab locally

Our companion repository runs all twelve traps offline using standard Python 3.11+ with zero external installs. Grab just the subfolder via sparse checkout and run side-by-side comparison mode:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/pierpaolo28/Artificial-Intelligence-Projects.git
cd Artificial-Intelligence-Projects
git sparse-checkout set "Google AI tools/Evaluation-Hill-Climbing"
cd "Google AI tools/Evaluation-Hill-Climbing"
python3 run_hillclimb.py --mode compare --export-ledger ./ledger_out
```

Below is the exact terminal output (omitting the trailing export path line). Naive mode falls for every trap (0/12 passed), while disciplined mode blocks all twelve traps while approving valid controls (full module descriptions and sample OpenTelemetry JSONL ledger entries live in the repo `README.md`):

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

The runner writes OpenTelemetry-shaped JSONL spans to `./ledger_out/ledger_buggy.jsonl` plus a starter open-coding CSV at `./ledger_out/open_coding_buggy.csv`. Notice in Check 12 that two incoming traces are duplicate prompts holding an email and a fake token (`pii_redacted=2`), collapsing into one unique case alongside a third clean trace (`promoted=2`). To run the 12-test suite (finishing in about 0.03 seconds on deterministic fixtures), run:

```bash
python3 -m unittest discover -s tests -v
```

## Conclusion

Evaluation hill climbing works once we treat our test suite like production code rather than an afterthought. Combining clean splits, paired error bars, calibrated judges, small live canaries, and regular human trace reviews ensures rising scores reflect real user gains instead of noise or shortcuts. Clone the companion repository below to test and adapt these checks to your own traces.

## Get started

- Companion Python repository: [Evaluation-Hill-Climbing on GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Evaluation-Hill-Climbing)
- Statistics, calibration & benchmark rigor: [Adding Error Bars to Evals (`arXiv:2411.00640`)](https://arxiv.org/abs/2411.00640), [Agentic Benchmark Checklist (`arXiv:2507.02825`)](https://arxiv.org/abs/2507.02825), [Who Validates the Validators? (`arXiv:2404.12272`)](https://arxiv.org/abs/2404.12272), [Reward Model Overoptimization (`arXiv:2210.10760`)](https://arxiv.org/abs/2210.10760), and [OpenAI's SWE-bench Verified Audit](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/)
- Automated loops & long-horizon studies: [GEPA (`arXiv:2507.19457`)](https://arxiv.org/abs/2507.19457), [End-to-End Wrapper Optimization (`arXiv:2603.28052`)](https://arxiv.org/abs/2603.28052), [METR Long Tasks (`arXiv:2503.14499`)](https://arxiv.org/abs/2503.14499), [Vending-Bench (`arXiv:2502.15840`)](https://arxiv.org/abs/2502.15840), and [tau-bench (`arXiv:2406.12045`)](https://arxiv.org/abs/2406.12045)
- Practical guides & open-source tools: [Anthropic Evals Guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), [Anthropic Long-Running Agents Guide](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), [Hamel Husain's LLM-as-a-Judge Guide](https://hamel.dev/blog/posts/llm-judge/), [Hamel Husain's Evals FAQ](https://hamel.dev/blog/posts/evals-faq/), [karpathy/autoresearch](https://github.com/karpathy/autoresearch), [DSPy](https://github.com/stanfordnlp/dspy), [Google ADK Evaluation Docs](https://adk.dev/evaluate/), and [OpenTelemetry GenAI Conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/)
- Agents CLI evaluation: [Evaluation Guide](https://google.github.io/agents-cli/guide/evaluation/), [Control Cost Guide](https://google.github.io/agents-cli/guide/cost/), [Bundled Skills Reference](https://google.github.io/agents-cli/reference/skills/), and [Agents CLI v1.17.0 Release Notes](https://github.com/google/agents-cli/releases/tag/v1.17.0)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
