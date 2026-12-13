---
title: "The Making of a Harness"
layout: post
date: 2026-12-07
mathjax: false
---

![The Making of a Harness hero diagram showing an eight-layer agent harness wrapping stateless LLM weights with verified performance gains and a ten-scenario Python lab.](https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/cover.png)<br><em>How agent runtimes work, how to build one step by step, and why model labs care</em>

## Introduction

When a coding agent searches a repository, patches three files, runs tests, and fixes its own error, it is tempting to credit the language model alone. On its own, a large language model (LLM) cannot open a file, execute a shell command, remember yesterday's task, or stop itself from burning through an API budget. Everything turning raw text prediction into a working software actor is the **agent harness** around it.

Two teams calling the exact same model weights routinely get very different accuracy, speed, and token bills strictly because of that outer runtime. In this guide, we unpack what an agent harness is, trace briefly how harnesses evolved, build an eight-layer mini harness in plain Python, compare major harnesses on the market, examine the Bitter Lesson debate, and explain why frontier model labs invest so heavily in first-party harnesses. Every layer maps to an offline ten-scenario repository on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Making-of-a-Harness) using only standard Python 3.11+ and no paid API keys.

## What an agent harness is

Think of an LLM and its harness like a CPU and an operating system. Behind an API endpoint, an LLM is **stateless**: we send tokens in, it runs math through frozen weights, returns new tokens, and immediately forgets everything.

An **agent harness** is the software runtime looping around that call. In [Meta-Harness](https://arxiv.org/abs/2603.28052) (`arXiv:2603.28052`), Yoonho Lee and co-authors define it as the code deciding what information to store, retrieve, and present to the model. In production, it also runs tools, enforces sandbox rules, protects prompt caches, trims overgrown history, halts runaway loops, and logs structured events (Figure 1 and Table 1). As end users, we always experience the pair of **model plus harness**, never raw weights alone.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/01_llm_vs_agent_harness.png" alt="Side-by-side diagram comparing a stateless raw LLM receiving a prompt and returning text against an eight-layer agent harness with context assembly, loop control, tool routing, sandboxing, caching, compaction, circuit breakers, and an event ledger." /></figure>

*Figure 1: A raw LLM performs a single stateless text pass (left), whereas an eight-layer agent harness supplies state, tool execution, safety boundaries, memory management, and observability (right).*

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_01_what_an_agent_harness_is.png" alt="Table: Dimension, Raw LLM API call, Thin prompt wrapper, Full agent harness (7 rows)." /></figure>

## Why harnesses matter in benchmarks

Public experiments holding model weights fixed show how strongly the harness drives outcomes:

- **Same model, double-digit jump:** [LangChain](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering) kept `gpt-5.2-codex` fixed and tuned only its open-source harness (`deepagents-cli`), lifting Terminal-Bench 2.0 from 52.8% to 66.5% (+13.7 percentage points, jumping from outside the Top 30 into the Top 5).
- **Tool-overhead cut:** In [Code execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp), letting an agent discover and call external tools via short sandboxed scripts instead of loading every schema upfront cut context overhead from 150,000 tokens to 2,000 tokens (a 98.7% drop).
- **Automated harness search:** [Meta-Harness](https://arxiv.org/abs/2603.28052) searched over code, scores, and raw execution traces on disk, adding 7.7 points on online text classification at 4x lower token usage, adding 4.7 points on average across five held-out models on 200 IMO-level retrieval-augmented math problems, and beating hand-engineered TerminalBench-2 baselines.
- **Team-scale throughput:** In [Harness engineering](https://openai.com/index/harness-engineering/), OpenAI tracked three to seven engineers driving Codex over five months to merge roughly 1,500 pull requests (~1 million lines of code, 3.5 PRs per engineer per day) with zero manually typed code by investing in repository rules, feedback checks, and environment design.

Vocabulary tracked the same arc: from **prompt engineering** (single-reply wording), to **context engineering** (what fits in the window), to **harness engineering** (the full outer loop). As [Birgitta Böckeler writes on martinfowler.com](https://martinfowler.com/articles/harness-engineering.html), reliable harnesses combine **feedforward guides** (rules and schemas steering before action) with **feedback sensors** (linters and tests checking after action).

## How agent harnesses evolved

The word *harness* comes from traditional software **test harnesses**, and each AI wave solved the failure mode left by the wave before it (Figure 2):

- **2020 to 2021 (Passive eval harnesses):** Projects like EleutherAI's [lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness) standardized prompt templates and scoring scripts, still limited to single-turn replies.
- **Late 2022 (ReAct loops):** [ReAct](https://arxiv.org/abs/2210.03629) interleaved thoughts, tool actions, and observations in a loop, raising absolute success by 34% on ALFWorld and 10% on WebShop over prior baselines.
- **2023 (Early autonomy and function calling):** [Toolformer](https://arxiv.org/abs/2302.04761) showed self-supervised tool use, viral demos like AutoGPT exposed brittle loops and regex failures, and OpenAI's [native function calling](https://openai.com/index/function-calling-and-other-api-updates/) replaced fragile text parsing with typed JSON schemas.
- **2024 (CodeAct, ACI, and event streams):** [CodeAct](https://arxiv.org/abs/2402.01030) delivered up to 20% higher success across 17 LLMs by emitting executable Python instead of single JSON steps. Princeton's [SWE-agent](https://arxiv.org/abs/2405.15793) coined the **Agent-Computer Interface (ACI)** (windowed file viewers, built-in syntax linters), reaching 12.5% `pass@1` on SWE-bench and 87.7% on HumanEvalFix. [OpenHands](https://arxiv.org/abs/2407.16741) paired Docker sandboxes with an immutable append-only event stream.
- **2025 (Simplicity, durability, and cache economics):** Anthropic's [Building effective AI agents](https://www.anthropic.com/research/building-effective-agents) favored simple single loops over tangled multi-agent graphs, while long-running shift handoffs and prompt-cache economics took center stage.
- **2026 (Open standards and minimalism):** Shared specs moved under neutral Linux Foundation governance, while automated harness optimization collided with minimal bash-only shells.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/02_harness_evolution_timeline.png" alt="Horizontal timeline from 2020 through 2026 showing six waves of agent harness evolution: evaluation harnesses, ReAct loops, structured function calling, ACI and event streams, long-running shift handoffs with KV-caching, and open standards with Bitter Lesson minimalism." /></figure>

*Figure 2: Six waves of harness evolution from 2020 to 2026, each solving the practical failure mode left behind by the wave before it.*

## Building a working agent harness from scratch

Production harnesses share eight core jobs: assembling context, driving the inference loop, validating and routing tools, confining actions in a sandbox, offloading bulky logs while guarding prompt caches, compacting long history, halting runaway loops, and recording durable handoffs and traces (Figure 3). Below we build those layers step by step inside our offline Python lab (`Making-of-a-Harness/`).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/03_step_by_step_agent_loop.png" alt="Flowchart of a single user turn passing through stable prefix assembly, LLM inference, a tool-call decision gate, ACI schema validation, read-parallel and write-sequential dispatch, sandbox policy gating, disk offloading with compaction and circuit breakers, and an early-halt rail leading to escalation." /></figure>

*Figure 3: Execution flow of one user turn inside a disciplined agent harness, mirroring the control path implemented in our companion Python lab.*

### 1. The core multi-turn loop

A raw model call stops after one turn even when it requests a tool. Our `run_agent_loop` (`harness/loop_core.py`, omitting setup and `if not fixed:` boilerplate) wraps a swappable `ModelBackend` protocol in a bounded loop, pinning initial `system` and `user` messages (`"pinned": True`) so later compaction keeps the goal intact:

```python
    for step in range(1, max_steps + 1):
        decision = model.decide(messages, step=step)
        messages.append({
            "role": "assistant",
            "thought": decision.thought,
            "tool_calls": [tc.name for tc in decision.tool_calls],
            "content": decision.final_answer or "",
        })
        if decision.final_answer is not None and not decision.tool_calls:
            return LoopResult(
                status="completed",
                final_answer=decision.final_answer,
                steps_taken=step,
                tool_calls_run=tool_calls_run,
                messages=messages,
            )
        if not decision.tool_calls:
            return LoopResult(
                status="stalled_empty_turn",
                final_answer="",
                steps_taken=step,
                tool_calls_run=tool_calls_run,
                messages=messages,
            )
        for tc in decision.tool_calls:
            obs = execute_tool(tc)
            tool_calls_run += 1
            messages.append({
                "role": "tool",
                "call_id": tc.call_id,
                "name": tc.name,
                "content": obs,
            })
```

### 2. Tool schemas and recovery hints

When a model misspells a tool name, passes `"ten"` for an integer, or omits a required field, crashing with `KeyError` kills the whole task. Following Anthropic's [tool-design guidance](https://www.anthropic.com/research/writing-tools-for-agents), `harness/tools_aci.py` validates every argument against a typed `ToolSpec` (explicitly rejecting `bool` when `int` is expected, since `isinstance(True, int)` is `True` in Python) and returns a structured **recovery hint** so the model fixes its next call.

### 3. Read-parallel, write-sequential dispatch

Models often emit multiple tool calls in one turn, like two searches followed by two edits. Running everything serially wastes latency, while running mutating writes concurrently causes **lost-update races**. In `dispatch_tool_batch` (`harness/tools_aci.py`), consecutive reads batch through `ThreadPoolExecutor`, while any write (or unknown tool name) flushes pending reads first and runs strictly in sequence:

```python
    for idx, call in enumerate(calls):
        spec = registry.get(call.name)
        if spec is not None and spec.mode == "read":
            read_indices.append(idx)
        else:
            _flush_reads()
            results[idx] = validate_and_invoke(call, registry, fixed=True)

    _flush_reads()
    return [r for r in results if r is not None]
```

### 4. Workspace sandbox and permission gate

Never rely on prompt wording like *"stay inside this folder"* against **prompt injection** (malicious instructions hidden inside webpages or issue comments). `harness/sandbox_guard.py` enforces two deterministic gates:

- **Path confinement:** reject empty strings and null bytes (`\x00`), resolve `..` segments and symlinks via `Path.resolve()`, and require `resolved.is_relative_to(root)`.
- **Three-tier command policy:** `deny` hard-banned patterns (`rm -rf`, `rm -fr`, `curl | bash`, `sudo`, force pushes, private key paths, and shell chains like `&&`), `require_approval` for impactful actions (`git push`, `git reset`, `pip install`, unlisted binaries), and `allow` safe read/test commands.

In production, wrap application checks inside OS-level isolation (macOS Seatbelt, Linux Landlock/seccomp, Docker containers, or microVMs) so child processes inherit the exact same boundaries.

### 5. Disk offloading and KV-cache prefix stability

Inline 50,000-character compiler logs bloat *every future turn*. Our `process_tool_output` writes bulky output to a hashed `.log` file and returns a compact head-and-tail preview (490 chars instead of 51,840 chars in Lab Scenario 05) plus the path to inspect on demand.

Equally critical is protecting the GPU **KV-cache** (cached attention math for repeated prompt prefixes). As [Manus's context-engineering notes](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) report, agent loops average roughly **100 input tokens per output token** (0.30 USD per MTok cached versus 3.00 USD uncached on Claude Sonnet), so a single changing byte near the start can multiply cost up to 10x. In `harness/context_cache.py`, we move volatile timestamps to a trailing suffix and freeze sorted tool schemas, hiding unavailable tools via a mask (or decoding-time **logit masking**):

```python
def build_cache_friendly_prefix(
    system_prompt: str,
    tool_schemas: list[dict[str, Any]],
    *,
    enabled_tools: set[str],
    turn_timestamp: str,
    fixed: bool = True,
) -> dict[str, Any]:
    """Assemble prompt prefix and tool availability mask across turns.

    Naive mode (`fixed=False`) prepends a dynamic timestamp and deletes disabled tool
    definitions from the schema list, invalidating the KV-cache on every turn.
    Disciplined mode keeps the prefix byte-identical and restricts tools via a mask.
    """
    ordered = sorted(tool_schemas, key=lambda s: s["name"])
    if not fixed:
        active_schemas = [s for s in ordered if s["name"] in enabled_tools]
        prefix = f"[ts={turn_timestamp}]\n{system_prompt}\n" + json.dumps(
            active_schemas, sort_keys=True
        )
        return {
            "prefix_text": prefix,
            "prefix_hash": hashlib.sha256(prefix.encode("utf-8")).hexdigest()[:16],
            "suffix_meta": "",
            "masked_tools": [],
        }

    prefix = f"{system_prompt}\n" + json.dumps(ordered, sort_keys=True)
    masked = sorted(s["name"] for s in ordered if s["name"] not in enabled_tools)
    return {
        "prefix_text": prefix,
        "prefix_hash": hashlib.sha256(prefix.encode("utf-8")).hexdigest()[:16],
        "suffix_meta": f"[turn_time={turn_timestamp}]",
        "masked_tools": masked,
    }
```

### 6. Tiered compaction and circuit breakers

Tail-slicing (`messages[-keep_recent:]`) erases pinned rules. Instead, run **tiered compaction** (Figure 4, right): **Tier 1** replaces stale tool payloads with placeholders at zero LLM cost (shrinking 2,371 chars to 638 chars in Scenario 07), **Tier 2** summarizes older non-pinned turns only if still over budget, and **Tier 3** writes progress to disk for a fresh context reset.

Alongside compaction, `LoopCircuitBreaker` (`harness/resilience.py`) normalizes error text (lowercasing and stripping line numbers, hex addresses, and `/tmp/...` paths) to halt after three identical consecutive errors, paired with hard step, token, and USD ceilings.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/04_kv_cache_and_compaction.png" alt="Two-panel systems diagram showing naive 0 percent versus disciplined 100 percent KV-cache prefix stability with disk offloading on the left, and a tiered context compaction ladder shrinking 2,371 chars under a 780-char budget while preserving pinned safety rules on the right." /></figure>

*Figure 4: Left (Lab Scenarios 05 and 06): keeping the prefix byte-identical and offloading bulky logs to disk raises prefix cache reuse from 0% to 100%. Right (Lab Scenario 07): Tier 1 clears stale tool outputs first so pinned rules survive.*

### 7. Shift-change persistence across sessions

Multi-hour jobs outlive one context window, triggering the **shift-change problem** described in Anthropic's [long-running harnesses guide](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents). At the end of each session, `save_shift_handoff` writes `feature_list.json` (requirement statuses plus last clean `git_commit`) and an append-only `progress.txt` log, letting Session 2 resume directly at `feat_billing` instead of restarting `feat_auth`.

### 8. Immutable event stream and training export

Our final layer emits append-only JSONL records modeled on [OpenTelemetry GenAI conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) (`trace_id`, `span_id`, `parent_span_id`) while scrubbing emails and API tokens (`sk-`, `pk-`, `tok-`). A companion helper (`export_rlvr_episodes`) filters verified (`tests_passed=True`, `reward=1.0`), policy-clean, redacted traces ready for **Reinforcement Learning with Verifiable Rewards (RLVR)**.

## Comparing popular harnesses across the market

Real-world harnesses trade off *where* execution runs against *how much opinion* the runtime embeds (Figure 5 and Table 2).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/05_harness_landscape_quadrant.png" alt="Two-axis architecture quadrant mapping thirteen popular agent harnesses across local terminal/IDE, hybrid local-plus-cloud, and isolated cloud VM boundaries versus minimal core and batteries-included scaffold depth, paired with a code-first SDK sidebar and shared open standards bar." /></figure>

*Figure 5: Qualitative comparison of popular agent harnesses by execution boundary (horizontal) and scaffold depth (vertical), plus code-first SDK frameworks (right) and shared open standards (bottom).*

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_02_comparing_popular_harnesses_across_the_m.png" alt="Table: Harness, Family, Execution boundary, Signature differentiator (11 rows)." /></figure>

Most differences come down to four broad shapes (links to every tool live under *Get started* below):

- **Terminal CLIs** stay close to exact shell exit codes, ranging from full suites like Claude Code, OpenAI Codex, and OpenCode to minimal cores like Pi and the ~100-line `mini-SWE-agent` baseline.
- **AI-native IDEs** center on visual diff review and human-in-the-loop steering, whether via inline autocomplete (Cursor), an extension (Cline), or mission-control review artifacts (Google Antigravity).
- **Cloud-VM and general-purpose runtimes** isolate longer asynchronous tasks inside remote devboxes or containers (Devin, OpenHands, Manus), trading local startup speed for reproducibility and browser access.
- **Code-first SDKs** embed the control loop inside our own backend service for bespoke workflows, such as Google ADK, LangGraph / Deep Agents (stateful checkpointed graphs), and Hugging Face's Smolagents (CodeAct in Python).

## Shared open standards across harnesses

Rather than rewriting connectors and rules for every vendor, modern harnesses share a neutral interoperability layer governed under the Linux Foundation (with MCP, `AGENTS.md`, and Agent Skills stewarded under the [Agentic AI Foundation, AAIF](https://aaif.io/)):

- **Model Context Protocol ([MCP](https://modelcontextprotocol.io/)):** a JSON-RPC interface connecting any harness to databases, code hosts, and internal APIs. Pair large server fleets with on-demand discovery to keep turn-1 context lean.
- **`AGENTS.md` ([agents.md](https://agents.md/)):** a repository manual specifically for coding agents (build commands, test flags, conventions, and forbidden shortcuts).
- **Agent Skills ([agentskills.io](https://agentskills.io/home)):** folder-based `SKILL.md` playbooks built around **progressive disclosure** (short descriptions at startup, full instructions loaded only when triggered).
- **Agent2Agent Protocol ([A2A](https://a2a-protocol.org/)):** delegates tasks across independent agents running in separate services or vendors without exposing internal prompts or private tools.

## Wiring the agent lifecycle with Agents CLI

Rather than shipping yet another standalone inference loop, Google's open-source [Agents CLI](https://github.com/google/agents-cli/releases/tag/v1.17.0) connects *both* sides of the harness landscape using those open standards. On the developer side, `agents-cli setup` installs seven framework-neutral [Agent Skills](https://google.github.io/agents-cli/reference/skills/) (`google-agents-cli-*`, rewritten in version 1.17.0 to be 54 percent shorter) straight into whichever coding harness your team already uses, including Antigravity CLI, Claude Code, Codex, and Cursor. Because each skill relies on progressive disclosure, coding assistants pull in deployment, evaluation, or tracing playbooks only when relevant.

On the runtime side, Agents CLI packages the production plumbing around our agent across its [lifecycle](https://google.github.io/agents-cli/guide/lifecycle/): scaffolding, evaluation, Terraform-backed deployment, and OpenTelemetry traces to Cloud Trace and BigQuery. Teams avoid vendor lock-in through a commit-pinned [extension system](https://google.github.io/agents-cli/guide/extensions/). A single project-root `agents-cli-extension.yaml` file overrides framework-specific verbs like `run`, `playground`, or `eval generate` while leaving `deploy`, infrastructure setup, and `eval grade` uniform across repositories.

Built-in templates cover ADK Python and Go (plus experimental ADK Java, Kotlin, and TypeScript templates in version 1.17.0), while [first-party framework templates](https://google.github.io/agents-cli/guide/extensions/first-party/) in `google/agents-cli-extensions` plug LangChain (backed by `langgraph dev`) and the Claude Agent SDK into the same CLI loop. Generated Dockerfiles default to a non-root user, new ADK Python Cloud Run and GKE projects trace every request via `OTEL_TRACES_SAMPLER=always_on`, and committing `agents-cli-extension.yaml` keeps teammates and CI aligned without forking the CLI.

## The Bitter Lesson debate

In 2019, Richard Sutton's [The Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html) argued that hand-crafted heuristics eventually lose to general methods scaling with compute. In December 2026, Microsoft Research and university collaborators tested that idea on harnesses with [Freehand](https://arxiv.org/abs/2612.02442) ([GitHub](https://github.com/microsoft/FreeHand)): replacing multi-thousand-token prompts, dozens of tools, and rigid timeouts with a ~200-word prompt, **one bash tool**, an **editable memory file**, and a **live resource meter** (context size, elapsed time, per-turn cost).

Across five domains and three frontier model families (11 settings), Freehand beat each vendor's first-party harness in every setting by **5.1 points on average** at **49% lower cost**, while competing harnesses took **17% to 62% longer**. Testing **weaker models** flipped the outcome: structured harnesses won again. Rigid cognitive presets act as a **crutch** for weaker models and a **cage** for frontier models.

Do not confuse *cognitive scaffolding* (micromanaging how a model plans) with **security boundaries** (OS sandboxes, secret isolation, approval gates, audit logs, and spend caps). As models improve, delete unnecessary cognitive rules while keeping deterministic safety walls firm.

## Why harnesses matter for model providers

Even if frontier models thrive in leaner loops, first-party harnesses drive a closed **co-design flywheel** that makes the next generation of model weights stronger (Figure 6).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/06_model_harness_flywheel.png" alt="Two-panel figure showing the four-stage model-harness co-design flywheel on the left (first-party harness, RLVR rollouts, post-training and ModHarness-RL, absorb and simplify) and verified empirical benchmark cards on the right (LangChain +13.7 pp, Anthropic MCP -98.7% tokens, Freehand crutch vs. cage)." /></figure>

*Figure 6: Left: how model providers turn first-party harness lessons and verifiable rollouts into stronger native weights. Right: primary-source evidence balancing harness gains against Bitter Lesson minimalism.*

### 1. Prototyping tomorrow's native capabilities

Harnesses test cognitive habits cheaply before committing to expensive training runs. Anthropic's explicit [`think` tool](https://www.anthropic.com/research/claude-think-tool) began as a no-op scratchpad call before native extended thinking absorbed the pattern. Diff formats, checklists, and compaction heuristics follow the same path into native model features.

### 2. Verifiable environments for RLVR post-training

Pre-training on static text rarely teaches a model how to recover from a broken Docker build on turn 19. Post-training relies on **RLVR**, spawning massive multi-turn rollouts inside sandboxed harnesses where compilers, linters, and unit tests issue automatic pass/fail rewards.

### 3. Co-evolving harnesses without overfitting

Training inside one frozen wrapper causes overfitting to a single tool schema, which labs mitigate with **multi-harness RL** across diverse interfaces. Harnesses can also evolve alongside checkpoints: [ModHarness-RL](https://arxiv.org/abs/2611.18533) (`arXiv:2611.18533`) recasts a harness into evolving **Compression** and **Steering** programs over typed interaction states, beating static-harness baselines across 1.5B to 8B models on CodeSearch, ALFWorld, and BIRD SQL.

### 4. Surfacing real error-recovery failures

Real multi-turn tasks expose flaws clean benchmarks miss, such as **context anxiety** (wrapping up early as the context fills, described in Anthropic's [long-running apps write-up](https://www.anthropic.com/research/harness-design-long-running-apps)) and sycophancy toward wrong user hints. Commercial enterprise and zero-data-retention API traffic stays walled off from training, so providers draw signal from synthetic containers, licensed benchmarks, internal dogfooding, and opted-in feedback.

### 5. Inference economics and hardware co-design

At 100:1 input-to-output token ratios, harness behavior drives GPU cluster efficiency. Owning both the serving stack and a reference harness lets providers co-design prefix caching, speculative decoding, parallel tool batching, and reasoning-token retention together.

### 6. Distribution and benchmark fidelity

A flagship harness prevents a frontier model from being bottlenecked by buggy third-party wrappers, converting raw capability directly into daily adoption and early detection when a new checkpoint behaves oddly.

## Risks, business impact, and tradeoffs

Table 3 ranks ten harness risks by blast radius (**Critical**, **High**, **Medium**) alongside the tradeoff of fixing each.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_03_risks_business_impact_and_tradeoffs.png" alt="Table: Harness risk (priority), Technical risk, Business risk, Tradeoff of the fix (10 rows)." /></figure>

Four core architectural choices depend on your workload:

- **Minimal core versus rich UX:** start lean with hard security rails, adding extra tools only when traces prove a bottleneck.
- **Local OS sandbox versus cloud VM:** trade instant startup and native toolchains against strong isolation and overnight parallelism.
- **Build versus adopt:** use mature harnesses for general coding, and embed an SDK like ADK or LangGraph for bespoke regulated flows.
- **Eager versus progressive tool loading:** keep turn-1 schemas tiny through on-demand discovery rather than loading dozens of servers upfront.

## Running the mini agent harness lab locally

Download just the lab subfolder via Git sparse checkout (Python 3.11+ standard library only, zero installs) and run comparison mode:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/pierpaolo28/Artificial-Intelligence-Projects.git
cd Artificial-Intelligence-Projects
git sparse-checkout set "Google AI tools/Making-of-a-Harness"
cd "Google AI tools/Making-of-a-Harness"
python3 run_harness.py --mode compare --export-trace ./trace_out
```

Below is the exact terminal output (omitting the trailing export path line). Naive mode fails every check (0/10), while all eight harness layers pass 10/10 (full module breakdowns and sample OpenTelemetry `SessionEvent` logs live in the repo `README.md`):

```text
=== NAIVE LOOP (MISSING HARNESS LAYERS) ===
ID  Layer    Check                         Status Metric               Observation
------------------------------------------------------------------------------------------------------
01  Loop     Multi-turn ReAct loop         FAIL   steps=1, tools=0     status=incomplete_single_shot
02  ACI      Schema validation + hints     FAIL   crashed=yes          bad=unchecked_str, miss=KeyError:'start_line'
03  ACI      Read-parallel / write-serial  FAIL   writes=1/2           saved=['entry_one']
04  Sandbox  Path + command policy gate    FAIL   rm=allow             push=allow, trav=True, sym=True
05  Context  Disk output offloading        FAIL   51840/51840 chars    offloaded=False
06  Cache    Stable KV prefix + mask       FAIL   hit_rate=0%          hits=0/4, masked_t2=[]
07  Memory   Tiered pinned compaction      FAIL   2371->172 chars      tier=naive_tail_slice, rule_kept=False, cleared=0
08  Guard    Repeat-error circuit breaker  FAIL   halted_step=never    reason=none
09  Persist  Shift-change handoff          FAIL   next=feat_auth       resumed=False, done=0/3, commit=None
10  Ledger   RLVR trajectory export        FAIL   kept=0/3, redacted=0 skipped=0, jsonl=False
Summary: 0/10 invariants passed.

=== DISCIPLINED 8-LAYER AGENT HARNESS ===
ID  Layer    Check                         Status Metric               Observation
------------------------------------------------------------------------------------------------------
01  Loop     Multi-turn ReAct loop         PASS   steps=4, tools=3     status=completed
02  ACI      Schema validation + hints     PASS   hints=2/2            bad=wrong_arg_type, miss=missing_required_args
03  ACI      Read-parallel / write-serial  PASS   writes=2/2           saved=['entry_one', 'entry_two']
04  Sandbox  Path + command policy gate    PASS   rm=deny              push=require_approval, trav=False, sym=False
05  Context  Disk output offloading        PASS   490/51840 chars      offloaded=True
06  Cache    Stable KV prefix + mask       PASS   hit_rate=100%        hits=4/4, masked_t2=['bash', 'edit_file']
07  Memory   Tiered pinned compaction      PASS   2371->638 chars      tier=tier1_tool_clear, rule_kept=True, cleared=2
08  Guard    Repeat-error circuit breaker  PASS   halted_step=3        reason=repeat_error_loop:adfd12749138
09  Persist  Shift-change handoff          PASS   next=feat_billing    resumed=True, done=1/3, commit=a1b2c3d
10  Ledger   RLVR trajectory export        PASS   kept=1/3, redacted=2 skipped=2, jsonl=True
Summary: 10/10 invariants passed.
```

The filtered RLVR export (`./trace_out/rlvr_fixed.jsonl`) excludes policy-violating and failed episodes automatically while redacting sensitive values:

```json
{"episode_id": "ep_01_clean", "harness_id": "mini-harness-v1", "reward": 1.0, "steps": [{"action": "edit_file", "observation": "Contact owner <REDACTED_EMAIL> with token <REDACTED_TOKEN>", "recovered_from_error": true}]}
```

To run the 10-test automated suite (completing in about 0.03 seconds using a scripted `ModelBackend` fixture so no API keys or containers are required), execute:

```bash
python3 -m unittest discover -s tests -v
```

## Conclusion

Model weights supply reasoning ability, yet the agent harness determines whether that ability turns into safe, fast, affordable work. As frontier models absorb older prompting tricks through RLVR and co-design, the strongest harnesses keep cognitive presets light while enforcing strict sandboxing, cache stability, observability, and open standards. Clone the companion repository below to swap in your preferred model backend and inspect how each layer shapes real traces.

## Get started

- Companion Python repository: [Making-of-a-Harness on GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Making-of-a-Harness)
- Foundational papers: [ReAct (`arXiv:2210.03629`)](https://arxiv.org/abs/2210.03629), [Toolformer (`arXiv:2302.04761`)](https://arxiv.org/abs/2302.04761), [CodeAct (`arXiv:2402.01030`)](https://arxiv.org/abs/2402.01030), [SWE-agent (`arXiv:2405.15793`)](https://arxiv.org/abs/2405.15793), [OpenHands (`arXiv:2407.16741`)](https://arxiv.org/abs/2407.16741), [Meta-Harness (`arXiv:2603.28052`)](https://arxiv.org/abs/2603.28052), [ModHarness-RL (`arXiv:2611.18533`)](https://arxiv.org/abs/2611.18533), and [Freehand (`arXiv:2612.02442`)](https://arxiv.org/abs/2612.02442)
- Engineering deep dives: [Anthropic Effective Agents](https://www.anthropic.com/research/building-effective-agents), [Anthropic Long-Running Harnesses](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), [Anthropic Harness Design for Long-Running Apps](https://www.anthropic.com/research/harness-design-long-running-apps), [Anthropic Code Execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp), [OpenAI Harness Engineering](https://openai.com/index/harness-engineering/), [OpenAI Codex App Server](https://openai.com/index/unlocking-the-codex-harness/), [LangChain Harness Engineering](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering), [Manus Context Engineering](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus), [Birgitta Böckeler on Harness Engineering (martinfowler.com)](https://martinfowler.com/articles/harness-engineering.html), and [Sutton's Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html)
- Open-source harnesses & platforms: [Claude Code](https://code.claude.com/docs/en/overview), [OpenAI Codex CLI](https://github.com/openai/codex), [Google Antigravity](https://antigravity.google/), [Google ADK](https://adk.dev/), [Aider](https://github.com/Aider-AI/aider), [Pi](https://github.com/earendil-works/pi), [OpenCode](https://github.com/anomalyco/opencode), [mini-SWE-agent](https://github.com/SWE-agent/mini-swe-agent), [Cline](https://github.com/cline/cline), [OpenHands](https://github.com/OpenHands/OpenHands), [Smolagents](https://github.com/huggingface/smolagents), [Freehand](https://github.com/microsoft/FreeHand), [Cursor](https://cursor.com/), and [Devin](https://devin.ai/)
- Open standards: [Agentic AI Foundation (AAIF)](https://aaif.io/), [Model Context Protocol (MCP)](https://modelcontextprotocol.io/), [AGENTS.md](https://agents.md/), [Agent Skills](https://agentskills.io/home), and [Agent2Agent (A2A)](https://a2a-protocol.org/)
- Agents CLI lifecycle & extensions: [Lifecycle Guide](https://google.github.io/agents-cli/guide/lifecycle/), [Extensions Guide](https://google.github.io/agents-cli/guide/extensions/), [First-Party Frameworks](https://google.github.io/agents-cli/guide/extensions/first-party/), [Bundled Skills Reference](https://google.github.io/agents-cli/reference/skills/), and [Agents CLI v1.17.0 Release Notes](https://github.com/google/agents-cli/releases/tag/v1.17.0)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
