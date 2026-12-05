---
title: "The Making of a Harness: Inside Modern AI Agents"
layout: post
date: 2026-12-05
mathjax: false
---

![The Making of a Harness hero diagram showing an eight-layer agent harness wrapping stateless LLM weights with verified performance gains and a ten-scenario Python lab.](https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/cover.png)<br><em>How agent runtimes work, how to build one step by step, and why model labs care</em>

## Introduction

When we watch a modern coding agent search a repository, patch three files, run the test suite, read a failure trace, and fix its own mistake, it is easy to assume the language model is doing all of that alone. In reality, a large language model (LLM, a neural network trained to predict the next piece of text from prior text) cannot open a file, run a shell command, remember yesterday's task, or stop itself from burning through an API budget. Everything that turns raw text prediction into a working software actor is the **agent harness** wrapped around it.

Two teams can call the exact same frontier model and end up with very different reliability, speed, and token bills purely because of the code surrounding the API call. Over the past two years, software engineers have moved from tweaking prompt phrasing, to curating what fits inside the prompt window, to designing the full execution system around the model. That outer system now determines whether an agent ships clean pull requests (PRs, proposed code changes for review) or loops endlessly on a missing import.

In this guide, we explain what an agent harness is and how it differs from an LLM, trace how harnesses were invented, and walk step by step through building an eight-layer mini harness in plain Python. We also compare the major harnesses on the market across terminal tools, editors, cloud virtual machines, general-purpose assistants, and code-first software development kits (SDKs), examine the emerging debate over minimal versus heavy scaffolding, and unpack why frontier model providers rely on harnesses to train stronger future models. Every design layer is backed by a zero-dependency ten-scenario Python repository on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Making-of-a-Harness) that runs offline in fractions of a second with no paid API keys.

## Quick primer: what is an agent harness?

Think of the relationship between a raw LLM and an agent harness like the relationship between a CPU (central processing unit) and an operating system, or between a car engine and the chassis, brakes, steering wheel, and dashboard around it. A CPU on a desk is pure computation with no screen, disk driver, or process scheduler. An LLM behind an API endpoint is equally **stateless**: we hand it a list of tokens (short chunks of text the model reads and writes), it runs matrix math through its frozen weights (learned numerical parameters), returns new tokens, and immediately forgets the conversation ever happened.

An **agent harness** is the software runtime that loops around the model so those predicted tokens can interact safely with the real world. In [Meta-Harness](https://arxiv.org/abs/2603.28052) (`arXiv:2603.28052`), Yoonho Lee and co-authors describe a harness concisely as the code that decides what information to store, retrieve, and present to the model. In production, it also runs tools, isolates side effects inside a sandbox (a restricted execution area that limits what a program can read, write, or reach over the network), guards the prompt cache, trims overgrown history, stops runaway loops, and writes structured logs of every step (Figure 1).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/01_llm_vs_agent_harness.png" alt="Side-by-side diagram comparing a stateless raw LLM receiving a prompt and returning text against an eight-layer agent harness with context assembly, loop control, tool routing, sandboxing, caching, compaction, circuit breakers, and an event ledger." /></figure>

*Figure 1: A raw LLM performs a single stateless text pass (left), whereas an eight-layer agent harness supplies state, tool execution, safety boundaries, memory management, and observability (right).*

It helps to separate three terms that often get blended together in team discussions. Table 1 compares a raw LLM call, a thin prompt wrapper, and a full agent harness side by side.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_01_quick_primer_what_is_an_agent_harness.png" alt="Table: Dimension, Raw LLM API call, Thin prompt wrapper, Full agent harness (7 rows)." /></figure>

Notice a subtle point from Table 1: as end users, we never interact with raw model weights directly. Whenever we praise or criticize a coding assistant, we are judging the combined pair of **model plus harness**.

## Why harnesses matter empirically

Early discussions treated agent scaffolding like thin glue code that smarter models would make irrelevant overnight. Public benchmarks with frozen model weights keep proving how much the surrounding runtime shapes real outcomes.

- **Same model, double-digit jump:** In [Improving Deep Agents with harness engineering](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering), the LangChain team kept the underlying model fixed (`gpt-5.2-codex`) and iterated strictly on their open-source coding harness (`deepagents-cli`). They adjusted system instructions, tool ergonomics, self-verification middleware (plug-in hooks wrapping each model or tool call), and context optimization. That harness-only pass lifted their score on Terminal-Bench 2.0 (a command-line software engineering benchmark) from 52.8% to 66.5%, a gain of 13.7 percentage points (pp) that moved the agent from outside the Top 30 into the Top 5.
- **Massive token savings through tool design:** In [Code execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp), Anthropic showed what happens when an agent connects to many external Model Context Protocol (MCP, an open standard for connecting agents to tools and data) servers and loads every tool definition upfront. Switching to a harness pattern where the agent discovers and chains tools by writing short sandboxed code cut context usage in their walkthrough from 150,000 tokens to 2,000 tokens, a 98.7% drop in overhead.
- **Automated harness optimization:** In [Meta-Harness](https://arxiv.org/abs/2603.28052) (`arXiv:2603.28052`), an outer-loop optimizer inspected the source code, scores, and raw uncompressed execution traces of prior candidate harnesses on disk. It improved online text classification by 7.7 points while using 4x fewer context tokens and raised retrieval-augmented math (fetching reference notes before answering) on 200 International Mathematical Olympiad (IMO)-level problems by 4.7 points on average across five held-out models (models kept out of the search loop). It also beat hand-engineered baselines on Terminal-Bench 2.0 (labeled TerminalBench-2 in the paper).
- **Team-scale engineering throughput:** In [Harness engineering](https://openai.com/index/harness-engineering/), OpenAI described a five-month experiment shipping an internal beta product with zero manually written code. Starting with three engineers driving Codex (later growing to seven), the team merged roughly 1,500 pull requests toward about one million lines of code, averaging 3.5 PRs per engineer per day. Instead of typing source files by hand, they invested their time in repository guidelines, tooling, feedback checks, and environment design.

That shift explains why engineering vocabulary moved through three waves. First came **prompt engineering**, writing clearer instructions for a single model reply. Next came **context engineering**, deciding which files, rules, and memories earn space inside the model's context window (the maximum amount of text the model can inspect at once).

Now we have **harness engineering**, designing the whole control loop outside the model. As [Birgitta Böckeler writes on martinfowler.com](https://martinfowler.com/articles/harness-engineering.html), trust in non-deterministic software (systems whose output can vary across identical runs) relies on two controls. **Feedforward guides** steer our agent *before* it acts via instructions, schemas, and architectural rules, while **feedback sensors** (linters, type checkers, and unit tests) observe results *after* it acts so the agent can self-correct.

## A short history: how agent harnesses got invented

The word *harness* is much older than generative AI, and understanding its history shows us why modern loops look the way they do. In traditional software engineering, a **test harness** is the support code that wraps a program under test, feeds it controlled inputs, mocks outside dependencies, and checks whether expectations hold. Each milestone in AI agents borrowed that mindset to solve whatever broke in the previous generation (Figure 2).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/02_harness_evolution_timeline.png" alt="Horizontal timeline from 2020 through 2026 showing six waves of agent harness evolution: evaluation harnesses, ReAct loops, structured function calling, ACI and event streams, long-running shift handoffs with KV-caching, and open standards with Bitter Lesson minimalism." /></figure>

*Figure 2: Six waves of harness evolution from 2020 to 2026, each solving the practical failure mode left behind by the wave before it.*

### 2020 to 2021: Evaluation test harnesses meet language models

Early LLM researchers needed repeatable ways to compare models without every paper inventing slightly different prompt templates and scoring scripts. Projects such as EleutherAI's [lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness) brought the classic software *harness* name directly into the LLM community. Those rigs were still passive: they scored single replies against saved answer keys rather than letting models drive computers.

### Late 2022: ReAct turns answers into a loop

Before late 2022, researchers largely studied reasoning (like chain-of-thought step-by-step explanations) separately from environment actions. In [ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629) (`arXiv:2210.03629`, October 2022), Shunyu Yao and co-authors prompted models to interleave short **thought** traces, **action** commands (such as querying a Wikipedia API), and returned **observations** in a loop. Grounding thoughts in real tool output cut factual hallucination on question-answering benchmarks and raised absolute success rates by 34% on ALFWorld and 10% on WebShop (interactive household and shopping benchmarks) over imitation and reinforcement learning baselines, using only one or two examples.

### 2023: Early autonomy chaos and structured function calling

In February 2023, [Toolformer](https://arxiv.org/abs/2302.04761) (`arXiv:2302.04761`) showed that language models could teach themselves in a self-supervised way (learning without manual step-by-step labels) when to call calculators, search engines, calendars, and translation APIs. A few weeks later, viral open-source demos such as AutoGPT and BabyAGI hooked ReAct loops directly to local files and web search. Those experiments proved how useful autonomy could be while exposing its fragility: agents got trapped in loops, broke regular-expression (regex, pattern-matching text rule) parsers, and forgot their goal once the prompt filled up.

In June 2023, OpenAI launched [native function calling](https://openai.com/index/function-calling-and-other-api-updates/) in its API, and other model labs followed quickly. Instead of begging a model in prose to format `Action: search[query]` accurately and hoping regex did not choke on an extra bracket, harnesses could pass typed JSON schemas (machine-readable parameter blueprints) and receive structured tool-call objects back.

### 2024: Agent-Computer Interfaces, CodeAct, and event streams

Even with JSON tool calling, dumping raw human terminal tools onto a language model worked poorly when we ran multi-file tasks. A classic Unix `cat` (file-printing command) on a 4,000-line file flooded the context window, and `sed` (stream-editing command) patches often corrupted indentation. Three 2024 papers fixed those bottlenecks in complementary ways.

First, [CodeAct](https://arxiv.org/abs/2402.01030) (`arXiv:2402.01030`, February 2024) argued that instead of emitting one tiny JSON call per step, models should emit executable Python code inside an interpreter so they can compose loops, variables, and multiple libraries in one turn. Across 17 LLMs, CodeAct delivered up to 20% higher success rates than rigid JSON or text action formats, and the authors released `CodeActInstruct` (7,000 multi-turn trajectories, or recorded step-by-step run histories) to fine-tune stronger tool-using models.

Second, Princeton's [SWE-agent](https://arxiv.org/abs/2405.15793) (`arXiv:2405.15793`, May 2024) coined the term **Agent-Computer Interface (ACI)**. Just as human engineers use integrated development environments (IDEs) instead of toggling raw bytes, language models need interfaces built for their strengths: windowed file viewers showing exact line numbers, built-in syntax linters on every edit, and concise search results. That interface pushed SWE-agent to 12.5% `pass@1` (solving a task on the first attempt) on SWE-bench (real GitHub issues) and 87.7% on HumanEvalFix (a code bug-fixing benchmark), far ahead of non-interactive models at the time.

Third, [OpenHands](https://arxiv.org/abs/2407.16741) (`arXiv:2407.16741`, July 2024, formerly OpenDevin) brought production software architecture to open-source agents. It combined Docker sandbox containers (lightweight isolated environments running a separate filesystem and process space) with an immutable append-only **event stream** where every user message, tool action, and observation becomes a typed record.

### 2025: Long-running harnesses and KV-cache economics

By late 2024 and 2025, frontier models could reason over multi-file bugs, and the spotlight shifted to simplicity, cost, and hours-long durability. Anthropic's [Building effective AI agents](https://www.anthropic.com/research/building-effective-agents) warned teams away from tangled multi-agent graphs when a simple single loop with clean tools worked better. Its follow-up on [effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) tackled the **shift-change problem**: when a job spans several fresh context windows, each new window wakes up with amnesia unless an initializer step leaves durable artifacts (`feature_list.json`, a plain-text progress log, and clean Git commits).

Around the same time, [Manus published its context-engineering notes](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) from running general-purpose cloud agents at scale. They highlighted that agent workloads carry an average input-to-output token ratio near 100:1, making the **KV-cache** (key-value cache, the GPU's saved intermediate attention math for repeated prompt prefixes) the single biggest lever on latency and unit cost.

### 2026: Open standards, automated harnesses, and the Bitter Lesson

Throughout 2026, two forces reshaped the landscape at once. First, industry standards converged so we stopped rewriting tool integrations and instruction files for every vendor: protocols such as MCP, `AGENTS.md`, and Agent Skills moved under neutral Linux Foundation governance at the [Agentic AI Foundation (AAIF)](https://aaif.io/). Second, teams began treating the harness itself as either a searchable program ([Meta-Harness](https://arxiv.org/abs/2603.28052), [ModHarness-RL](https://arxiv.org/abs/2611.18533)) or a minimalist shell that steps out of the model's way ([Freehand](https://arxiv.org/abs/2612.02442)), a debate we return to later in this guide.

## Anatomy of a modern agent harness

Before we write code, it helps to see all eight responsibilities of a production harness in one clean stack. Different vendors merge or shrink these layers, yet almost every reliable agent we build answers the same eight questions:

1. **Context assembly:** gathers the system prompt, repository instructions, active skills, user goal, and pinned policy rules into an ordered message array.
2. **Core inference loop:** drives the model step by step, checks stopping conditions (final text versus tool call versus empty stalled turn), and routes returned observations back into the next call.
3. **ACI tool router:** exposes crisp tool descriptions, checks parameter names and types before execution, returns model-readable hints when arguments are wrong, and schedules parallel-safe reads separately from mutating writes.
4. **Sandbox and policy gate:** confines file paths inside the workspace, isolates shell processes through OS-level sandboxes or containers, blocks dangerous patterns, and pauses for human approval on high-impact commands.
5. **Output offloading and KV-cache control:** redirects oversized terminal dumps to files on disk (keeping only a compact preview in context) and freezes the leading prompt prefix so GPU prompt caches stay warm.
6. **Memory and tiered compaction:** shrinks long conversations without losing critical instructions, starting with cheap clearing of stale tool outputs before falling back to summarization.
7. **Verification and circuit breakers:** hooks in automated tests, linters, or isolated subagents, and halts runs early if the agent hits a hard step, token, or USD cap or repeats the same failing error three times.
8. **Persistence and event ledger:** saves structured shift-handoff files across context resets and writes an append-only, redacted JSONL (JSON Lines, one JSON object per line) trace log for debugging, replay, and model training.

Figure 3 shows how one single user turn can fan out through those layers over dozens of inner round trips before returning one final reply.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/03_step_by_step_agent_loop.png" alt="Flowchart of a single user turn passing through stable prefix assembly, LLM inference, a tool-call decision gate, ACI schema validation, read-parallel and write-sequential dispatch, sandbox policy gating, disk offloading with compaction and circuit breakers, and an early-halt rail leading to escalation." /></figure>

*Figure 3: Execution flow of one user turn inside a disciplined agent harness, mirroring the control path implemented in our companion Python lab.*

## Step by step: building a working agent harness from scratch

The best way for us to understand a harness is to build one from the ground up without hiding behind a heavy framework. Below we walk through the exact Python modules in our offline companion repository (`Making-of-a-Harness/`), starting from a naive loop and adding one capability at a time. To keep each code walkthrough focused, Steps 1 through 8 group our eight architecture layers pragmatically (Step 1 covers Layers 1 and 2, Steps 2 and 3 split Layer 3, Step 6 combines Layers 6 and 7, and Steps 7 and 8 split Layer 8).

### Step 1: The core multi-turn loop

A raw model call stops after one request, even if the model asks to read a file first. Our core module defines a tiny `ModelBackend` protocol (so we can swap the deterministic offline fixture for any live LLM SDK later) and runs a bounded `for` loop until the model emits a `final_answer` with no pending tool calls, stalls on an empty turn, or hits `max_steps`.

Here is the fixed loop body from `run_agent_loop` in `harness/loop_core.py` (omitting argument validation, initial message setup, the `if not fixed:` single-shot branch, and the trailing `max_steps_reached` return):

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

Two simple guards prevent common production failures: checking for an empty stalled turn instead of spinning quietly, and hard-capping `max_steps`. Both `system` and `user` messages start tagged `"pinned": True` so later compaction passes never erase our user's goal.

### Step 2: Tool schemas and recovery hints

When a model misspells a tool name, passes `"ten"` instead of 10, or forgets a required key, a naive harness throws a Python `KeyError` and crashes the whole task. Good ACI design follows Anthropic's rule from [Writing effective tools for AI agents](https://www.anthropic.com/research/writing-tools-for-agents): return concise, structured error objects containing a **recovery hint** that tells the model exactly how to fix its next call.

In `harness/tools_aci.py`, each `ToolSpec` declares its `mode` (`"read"` or `"write"`), required types, and optional types. Note one subtle Python gotcha we catch explicitly: in Python, `bool` is a subclass of `int`, so `isinstance(True, int)` returns `True` unless we reject booleans when an integer is expected.

### Step 3: Read-parallel, write-sequential dispatch

Modern models routinely emit four tool calls in one turn, such as two codebase searches followed by two edits to the same file. Running every call sequentially wastes wall-clock time on read-only lookups, while running every call concurrently in a thread pool triggers **lost-update write races** where the second edit overwrites the first.

Below is the disciplined batch router from `dispatch_tool_batch` in `harness/tools_aci.py` (omitting empty-list and `if not fixed:` concurrent-all branches, plus the nested `_flush_reads` helper that runs queued reads through `ThreadPoolExecutor`):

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

Consecutive read calls accumulate in `read_indices` and execute concurrently, while any write call (or unknown tool name, failing safe) flushes pending reads first and runs strictly in sequence. Output order still matches the model's requested call list one-for-one.

### Step 4: Workspace sandbox and permission gate

Once an agent can edit files and invoke shell commands, prompt injection (hostile instructions hidden inside a webpage, issue comment, or third-party README that try to hijack the agent's next action) turns into a real security boundary. Never rely on system-prompt wording like *"please stay inside this folder"* as our security layer.

Our reference module enforces two deterministic checks before touching disk or spawning a process:

- **Path confinement:** `check_workspace_path` rejects empty strings and null bytes (`\x00` terminators that can confuse low-level file APIs), calls `Path.resolve()` to expand both `..` traversal segments (`../../etc/passwd`) and **symlinks** (filesystem shortcuts pointing outside the repository), and requires `resolved.is_relative_to(root)`.
- **Three-tier command authorization:** `authorize_command` returns `deny` for hard-banned patterns (`rm -rf`, `rm -fr`, `curl | bash`, `sudo`, force pushes, private key paths, and shell chaining operators like `&&` or `;`), `require_approval` for impactful actions (`git push`, `git reset`, `pip install`, or unlisted binaries) until a human approves, and `allow` for safe read/test prefixes.

In real deployments, we pair application-level checks like these with true OS-level sandboxing, such as macOS Seatbelt or Linux Landlock and seccomp (operating-system kernel policies that restrict file access and system calls), or ephemeral Docker containers and microVMs (lightweight hardware-isolated virtual machines). That ensures child processes spawned by a build script inherit the exact same filesystem and network limits.

### Step 5: Disk offloading and KV-cache prefix stability

A single verbose compiler or `pytest` failure can dump 50,000 characters of stack trace straight into the conversation history. Keeping that dump inline wastes tokens on *every subsequent turn* of the loop and pushes earlier reasoning out of attention. Following the filesystem pattern described by Manus and Anthropic, `process_tool_output` writes bulky logs to a hashed `.log` file under an artifacts directory and hands the model a short head-and-tail preview (490 characters in Lab Scenario 05 instead of 51,840 characters) plus the filename to inspect on demand.

Protecting the **KV-cache** matters just as much. Because transformer attention is autoregressive (each token attends only to tokens before it), changing even one character near the start of our prompt forces the GPU server to recompute the entire downstream prefix. At Manus's reported scale (about 100 input tokens per output token, with cached tokens at 0.30 USD per million tokens, or MTok, versus 3.00 USD per MTok uncached on Claude Sonnet), cache misses hurt both latency and budget by up to 10x.

Here is `build_cache_friendly_prefix` from `harness/context_cache.py`:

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

Two small rules move our cache hit rate from 0% to 100% across sequential turns. First, we move volatile fields like `turn_timestamp` into a trailing suffix. Second, we keep the sorted `tool_schemas` list completely frozen and disable temporary tools with a state mask (or **logit masking** during decoding, blocking disallowed tool names without editing the prompt text).

### Step 6: Tiered compaction and circuit breakers

When we inspect a long session approaching the context limit, blindly slicing off the oldest messages (`messages[-keep_recent:]`) drops our system prompt and safety rules completely. Production harnesses instead run **tiered compaction** (Figure 4, right panel).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/04_kv_cache_and_compaction.png" alt="Two-panel systems diagram showing naive 0 percent versus disciplined 100 percent KV-cache prefix stability with disk offloading on the left, and a tiered context compaction ladder shrinking 2,371 chars under a 780-char budget while preserving pinned safety rules on the right." /></figure>

*Figure 4: Left (Lab Scenarios 05 and 06): keeping the prefix byte-identical and offloading bulky logs to disk raises prefix cache reuse from 0% to 100%. Right (Lab Scenario 07): Tier 1 clears stale tool outputs first so pinned rules survive.*

- **Tier 1 (zero LLM cost):** replace old, re-fetchable tool payloads outside the most recent turns with a tiny marker such as `[cleared stale output for read_file]`. In Scenario 07 of our lab, clearing just two stale payloads drops history from 2,371 characters to 638 characters (safely inside the 780-character budget) without calling a summarizer model at all.
- **Tier 2 (pinned summary):** only if Tier 1 is still over budget, fold older non-pinned turns into a short structured summary while copying every `pinned=True` message verbatim.
- **Tier 3 (clean shift reset):** when even summaries grow blurry, write durable progress artifacts to disk and start a brand-new context window.

The **circuit breaker** (`harness/resilience.py`) works alongside compaction. Models caught on an environment bug often tweak one line number and rerun the same failing test twenty times in a row. Normalizing each error message (lowercasing and stripping volatile line numbers, hex memory addresses like 0x7f01, and `/tmp/...` paths) before hashing lets our `LoopCircuitBreaker` spot three consecutive identical root errors and halt immediately, backed by hard step, token, and USD ceilings.

### Step 7: Shift-change persistence across sessions

For tasks we run across hours or multiple context windows, memory inside the chat array is not enough. Following Anthropic's initializer-and-worker pattern, `save_shift_handoff` writes two lightweight files at the end of every session: a structured `feature_list.json` tracking which requirements currently pass or fail alongside the last clean `git_commit`, and an append-only `progress.txt` log explaining what finished. When Session 2 wakes up with an empty prompt, `load_next_feature` reads those files and jumps directly to `feat_billing` instead of redoing `feat_auth`.

### Step 8: Immutable event stream and training export

We cannot rely on `print()` statements alone when debugging multi-turn failures. Our final layer emits append-only JSONL records (`SessionEvent` and `ObservationEvent` in the companion runner) modeled on [OpenTelemetry](https://opentelemetry.io/docs/specs/semconv/gen-ai/) (an open standard for distributed tracing), with `trace_id`, `span_id`, and `parent_span_id` linking child steps back to their parent run while scrubbing personally identifiable information (PII, such as email addresses) and API tokens (`sk-`, `pk-`, `tok-`). A companion helper (`export_rlvr_episodes`) filters completed episodes down to verified (`tests_passed=True`, `reward=1.0`), policy-clean, redacted traces suitable for **Reinforcement Learning with Verifiable Rewards (RLVR)**, a post-training method we unpack later in this guide.

## Market landscape: popular harnesses compared by type and provider

Every real-world agent product implements variants of those eight layers, yet their priorities diverge sharply based on *where* the code executes and *how much opinion* the runtime bakes in. Figure 5 maps thirteen notable harnesses across those two axes, alongside four code-first SDK harnesses and the shared open standards bar underneath.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/05_harness_landscape_quadrant.png" alt="Two-axis architecture quadrant mapping thirteen popular agent harnesses across local terminal/IDE, hybrid local-plus-cloud, and isolated cloud VM boundaries versus minimal core and batteries-included scaffold depth, paired with a code-first SDK sidebar and shared open standards bar." /></figure>

*Figure 5: Qualitative comparison of popular agent harnesses by execution boundary (horizontal) and scaffold depth (vertical), plus code-first SDK frameworks (right) and shared open standards (bottom).*

Before we zoom into individual tools, Table 2 summarizes the five broad harness families in today's market.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_02_market_landscape_popular_harnesses_compa.png" alt="Table: Harness family, Where it runs, Human oversight rhythm, Ideal workload (5 rows)." /></figure>

Now let us examine what makes the leading implementations unique across providers and communities. Table 3 places twelve of them side by side so we can compare architecture choices at a glance (the subsections right below explain each specialist term in plain English).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_03_market_landscape_popular_harnesses_compa.png" alt="Table: Harness, Maker, License / model, Execution boundary, Context &amp; memory twist, Signature differentiator (12 rows)." /></figure>

### Terminal and CLI coding harnesses

Terminal harnesses became the fastest-growing agent category because almost every developer workflow already has a command-line interface (CLI) and exact exit codes (0 for success, non-zero for failure).

- **Claude Code ([docs](https://code.claude.com/docs/en/overview)):** Anthropic designed Claude Code around a single asynchronous main loop paired with the embeddable Claude Agent SDK. Rather than building heavy pre-computed vector indexes (numeric summaries of code snippets searched by semantic similarity) that drift stale between branches, it loads `CLAUDE.md` upfront and fetches code *just in time* with `glob` (filename-pattern matching), `grep` (text search), and file views. Read-only calls run concurrently while state-mutating calls serialize, stale tool outputs get cleared before full compaction runs, and noisy codebase exploration gets delegated to isolated subagents (`Explore` and `Plan`) that return only condensed findings to the main window.
- **OpenAI Codex ([GitHub](https://github.com/openai/codex), [loop post](https://openai.com/index/unrolling-the-codex-agent-loop/), [App Server post](https://openai.com/index/unlocking-the-codex-harness/)):** OpenAI's notable architectural bet is powering its terminal UI (TUI), VS Code extension, desktop app, and web surface from **one shared open-source Rust harness**. Clients talk to the core loop over the **Codex App Server**, a bidirectional JSON-RPC protocol (structured remote procedure calls sending JSON messages both ways) that even generates TypeScript types directly from Rust definitions. Locally, Codex prefers OS-native process sandboxing so native toolchains (like mobile simulators that break inside Docker) keep working while child processes inherit strict filesystem and network policies.
- **Aider ([GitHub](https://github.com/Aider-AI/aider), [repo map](https://aider.chat/docs/repomap.html)):** Aider solved repository awareness before million-token windows existed. It parses source files locally with **Tree-sitter** (an incremental syntax parser turning code into an abstract syntax tree, or AST, of function signatures and cross-file references without a heavy language server). Aider then builds a reference graph and runs **Personalized PageRank** (a graph-ranking algorithm biased toward files currently in chat) to produce a compact repository map inside a strict token budget. Its **Architect/Editor** mode also pairs a strong reasoning model for planning with a fast, cheaper model for exact search-and-replace edits.
- **Pi ([GitHub](https://github.com/earendil-works/pi)), OpenCode ([GitHub](https://github.com/anomalyco/opencode)), and mini-SWE-agent ([GitHub](https://github.com/SWE-agent/mini-swe-agent)):** Open-source terminal tools highlight the split between batteries-included suites and radical minimalism. **OpenCode** ships a full multi-provider toolset out of the box (`read`, `edit`, `write`, `bash`, `glob`, `grep`, web fetching, task helpers). By contrast, Mario Zechner built **Pi** with roughly 1,000 tokens of core prompt/schema overhead, **only four default tools** (`read`, `write`, `edit`, `bash`), hot-reloading TypeScript extensions, and **tree-structured sessions** so a developer can `/fork` backward from a bad turn ten steps earlier. Even smaller, **mini-SWE-agent** distills a research coding loop to around 100 lines of core logic for clean benchmark baselines.

### AI-native IDE harnesses

IDE harnesses put visual review at the center of our workflow, reducing the effort of inspecting multi-file diffs inside a scrolling terminal.

- **Cursor ([site](https://cursor.com/)):** built as a VS Code fork combining ultra-fast Tab autocomplete, inline edits, side-panel agent threads, codebase-wide vector embeddings (semantic similarity indexes) and AST indexing, and isolated background agents running on separate branches or cloud environments.
- **Google Antigravity ([site](https://antigravity.google/)):** an agent-first IDE that explicitly splits two work modes: a familiar **Editor View** for direct coding alongside a **Manager Surface** acting as mission control over autonomous background agents. Instead of forcing us to read raw scrolling logs, agents communicate through reviewable **Artifacts** (implementation plans, walkthroughs, diffs, and browser screenshots), backed by sandboxed terminal and browser access and multi-model support.
- **Cline ([GitHub](https://github.com/cline/cline)):** runs directly as an extension inside standard VS Code rather than replacing our editor. It stands out for explicit per-action approval buttons, rich inline diff views, workspace rules files (`.clinerules`), and flexible API routing across commercial or local models.

### Autonomous cloud-VM harnesses

When we face tasks that take thirty minutes or require clean databases, browsers, and reproducible package trees, our local laptops quickly become a bottleneck.

- **Devin ([site](https://devin.ai/)):** gives each task an isolated cloud virtual machine ("devbox") equipped with a terminal shell, code editor, and headless web browser (a browser controlled programmatically without a visible window), wired directly into Slack, issue trackers, and pull requests for asynchronous delegation.
- **OpenHands ([GitHub](https://github.com/OpenHands/OpenHands)):** an MIT-licensed containerized platform built around CodeAct shell/Python/browser actions and a strictly typed, append-only **event stream** (`MessageEvent`, `ActionEvent`, `ObservationEvent`). Treating the event stream as the single source of truth gives OpenHands clean replay, history condensation, security risk checks, and live WebSocket (persistent two-way browser connection) UI streaming for free.

### General-purpose, browser, and deep-research harnesses

Non-coding agents face messier environments with fewer clean compiler exit codes. In its production design, [Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) pairs a dedicated cloud sandbox VM with frozen prompt prefixes for KV-cache speed, logit-based tool masking instead of deleting tool definitions mid-run, and the sandbox filesystem as unlimited scratchpad memory. It also uses deliberate `todo.md` recitation (rewriting the active checklist near the bottom of context so model attention stays locked on remaining steps) while keeping past errors visible so the model avoids repeating them.

Deep-research and computer-use harnesses follow a similar recipe, trading bash commands for search tools, citation verifiers, screenshot clicks, and long asynchronous pauses when waiting on human confirmation before clicking "purchase" or "send."

### Code-first SDK and framework harnesses

When we build a bespoke customer-support agent, financial workflow, or internal operations bot, we embed a harness library inside our own service instead of adopting a desktop coding app. For example, [Google Agent Development Kit](https://adk.dev/) ([GitHub](https://github.com/google/adk-python)) spans Python, TypeScript, Go, Java, and Kotlin, letting us mix open-ended `LlmAgent` loops with deterministic `SequentialAgent`, `ParallelAgent`, and `LoopAgent` workflow primitives, managed session state, MCP tools, and a local tracing UI.

Other popular libraries take distinct angles on the same control loop. **LangGraph and Deep Agents** model agent execution as explicit stateful graphs with checkpointing and middleware hooks. Hugging Face's [Smolagents](https://github.com/huggingface/smolagents) packages the **CodeAct** pattern into a lean Python library where agents emit Python snippets as their primary actions.

## Open standards glue: why harnesses are converging on a shared layer

Two years ago, switching our workflows from one vendor's agent harness to another meant rewriting every custom tool connector, system prompt file, and workflow macro from scratch. Today, a shared interoperability stack sits *underneath* competing harnesses so we can separate our domain knowledge from any single runtime:

- **Model Context Protocol ([MCP](https://modelcontextprotocol.io/)):** a JSON-RPC standard (originally created by Anthropic and now under the Linux Foundation's [Agentic AI Foundation, AAIF](https://aaif.io/)) that acts like USB-C for connecting any agent harness to databases, code hosts, ticketing systems, and internal APIs. When an organization connects dozens of MCP servers, combining MCP with on-demand discovery or code execution avoids bloating the initial prompt window.
- **`AGENTS.md` ([agents.md](https://agents.md/)):** an open Markdown convention (originally introduced by OpenAI and now stewarded under the AAIF) that acts as a repository manual specifically for coding agents, separate from the human-facing `README.md`. It holds exact build commands, test flags, naming conventions, and forbidden shortcuts.
- **Agent Skills ([agentskills.io](https://agentskills.io/home)):** a version-controlled folder format built around a `SKILL.md` file plus optional scripts and reference docs (donated to the AAIF for cross-harness portability). Its core idea is **progressive disclosure**: at startup, the harness injects only a one-sentence name and description per skill, and loads the full playbook into context only when a task triggers it.
- **Agent2Agent Protocol ([A2A](https://a2a-protocol.org/)):** an open protocol under neutral Linux Foundation governance for delegating tasks between independent agents running across separate services, clouds, or vendors without exposing each agent's internal prompt or private tools.

In practice, owning our **MCP servers, `AGENTS.md` rules, and `SKILL.md` playbooks** keeps our engineering investment portable even if we swap our model or front-end harness six months from now.

## The Bitter Lesson debate: crutch vs. cage

In 2019, reinforcement-learning pioneer Richard Sutton published [The Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html), observing that across seventy years of AI research, hand-crafted human heuristics help in the short term, yet general methods that scale with compute eventually beat them. Late 2026 brought that exact debate straight to agent harnesses.

In December 2026, Microsoft Research and university collaborators released [Freehand: The Bitter Lesson Comes to Agent Harnesses](https://arxiv.org/abs/2612.02442) (`arXiv:2612.02442`, [code on GitHub](https://github.com/microsoft/FreeHand)). Mainstream harnesses decide many details upfront via multi-thousand-token prompts, dozens of specialized tools, rigid command timeouts, and fixed-threshold compaction. Freehand replaces those presets with a ~200-word prompt, **one bash shell tool**, an **editable memory file** the model prunes itself, and a **live meter** reporting context size, elapsed time, and per-turn cost.

Across five benchmark domains and three frontier model families (11 settings total), Freehand outscored each model's first-party vendor harness in every setting by **5.1 points on average** at **49% lower cost**, while competing harnesses took **17% to 62% longer** in controlled side-by-side reruns. It also outperformed OpenCode, Pi, DeepSeek Harness, and a bash-only harness that still locked its workflow and timeouts.

In the same paper, testing **lower-tier, weaker models** flipped the result: the structured first-party harnesses won again. Rigid scaffolding acts as a **crutch** for weaker models and a **cage** for frontier models.

There is also a second real-world nuance that benchmark scorecards do not fully capture. Even with a frontier model, we must never confuse *cognitive scaffolding* (bossing the model around on how to plan, search, or think) with **security and governance boundaries** (OS sandboxes, workspace confinement, secret isolation, human approval gates, audit logs, and spend caps). As models get smarter, we should delete unnecessary cognitive presets while keeping hard security, permission, and budget walls strictly deterministic.

## Why harnesses matter strategically for model providers

If minimal harnesses work so well on frontier models, why do Anthropic, OpenAI, Google, and other model labs invest significant engineering effort in building first-party harnesses? Beyond shipping a polished product, first-party harnesses drive a closed **co-design flywheel** that directly improves the next generation of model weights (Figure 6).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/06_model_harness_flywheel.png" alt="Two-panel figure showing the four-stage model-harness co-design flywheel on the left (first-party harness, RLVR rollouts, post-training and ModHarness-RL, absorb and simplify) and verified empirical benchmark cards on the right (LangChain +13.7 pp, Anthropic MCP -98.7% tokens, Freehand crutch vs. cage)." /></figure>

*Figure 6: Left: how model providers turn first-party harness lessons and verifiable rollouts into stronger native weights. Right: primary-source evidence balancing harness gains against Bitter Lesson minimalism.*

We can break that flywheel into six practical mechanisms.

### 1. Prototyping tomorrow's native capabilities today

Harnesses are the fastest laboratory for testing cognitive habits before a lab commits millions of dollars to a training run. One clear example is Anthropic's explicit [`think` tool](https://www.anthropic.com/research/claude-think-tool), which started as a simple no-op (no-operation, changing nothing externally) tool call giving models a scratchpad pause between observations before native extended thinking absorbed the pattern directly into the model and API. The same migration path repeats across our stack: hand-crafted search-and-replace diff prompts evolve into natively trained editing formats, external `todo.md` checklists inform long-horizon planning habits, and external summarization hacks inspire native compaction features.

### 2. Verifiable environments for RLVR post-training

Pre-training on static internet text teaches models syntax and world knowledge, yet it barely shows them how to recover from a failing Docker build on step 19 of a debugging session. Modern post-training (the fine-tuning and alignment stage run after base pre-training) relies heavily on **RLVR**. Labs spawn large batches of multi-turn rollouts inside sandboxed harnesses where compilers, type checkers, and unit tests issue automatic pass/fail rewards without human annotators grading every line, so a fast, isolated harness serves as the training simulator.

### 3. Co-evolving harnesses and avoiding single-harness overfitting

Training inside one frozen, hand-written wrapper creates two traps. First, the model can **overfit** to a single tool format or prompt header, losing accuracy the moment an external developer plugs it into a different IDE or CLI. Labs counter this with **multi-harness RL**, exposing checkpoints to diverse tool interfaces and shell environments during post-training so tool-use habits transfer cleanly.

Second, a harness that suits a weak checkpoint early in training can hold back the stronger checkpoint late in training. In [ModHarness-RL](https://arxiv.org/abs/2611.18533) (`arXiv:2611.18533`, November 2026), researchers recast the harness itself as two modular, evolving programs over typed interaction `State` blocks: a **Compression** program that assembles history and a **Steering** program that nudges behavior when runs drift off course. Verified by execution and replayed against past trajectories on 1.5B to 8B (billion-parameter) models across CodeSearch, ALFWorld, and BIRD SQL (a database-query benchmark), co-evolving the harness alongside model weights beat static-harness baselines in most settings.

### 4. Surfacing real error-recovery failures (with privacy boundaries)

Real multi-turn tasks expose failure modes that clean academic benchmarks hide, from flaky corporate registries and half-specified user tickets to malformed edits on huge generated files. They also surface **context anxiety** (wrapping up a job prematurely because the model senses its context window filling up, noted in Anthropic's [long-running apps harness write-up](https://www.anthropic.com/research/harness-design-long-running-apps)) and sycophancy (agreeing with a mistaken user hint instead of trusting a failing test). Observing those failure shapes guides which synthetic RLVR environments research teams build next.

In practice, reputable providers draw a sharp privacy line here: commercial enterprise and zero-data-retention API customers (whose requests are not stored after processing) stay strictly walled off from model training, while labs rely on synthetic containerized environments, licensed benchmarks, internal dogfooding (testing inside their own engineering teams), and explicitly opted-in consumer feedback.

### 5. Inference economics and hardware-software co-design

Remember Manus's 100:1 input-to-output ratio. At massive scale, tiny harness habits determine GPU cluster efficiency: whether prompt prefixes stay byte-identical across turns for KV-cache sharing, whether read-only tools batch in parallel instead of burning idle round trips, and whether streamed edits cancel cleanly when interrupted. Owning both the serving engine and a reference harness lets a provider co-design prefix caching, speculative decoding (drafting candidate tokens with a tiny fast model and verifying them in parallel), interleaved tool thinking, and reasoning-token retention together.

### 6. Distribution, benchmark fidelity, and user experience

Finally, shipping a flagship harness stops a lab's frontier model from being bottlenecked by someone else's buggy wrapper. Developers compare models inside live workflows, and a fast, trustworthy runtime converts raw model capability into daily adoption, cleaner ecosystem standards, and immediate signal when a new model checkpoint behaves oddly in practice.

## Weighing technical risks, business impact, and tradeoffs

Every layer we add to a harness fixes one failure mode and introduces a maintenance, latency, or user-experience (UX) cost. Table 4 prioritizes ten real harness failure modes by blast radius so we know what to harden on day one (`Critical`) versus what to tune as our traffic grows (`High` and `Medium`).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_04_weighing_technical_risks_business_impact.png" alt="Table: Harness risk (priority), Technical risk, Business risk, Tradeoff of the fix (10 rows)." /></figure>

Four everyday architectural tradeoffs come up almost every time we design or select a harness:

The first is **minimal core versus batteries-included UX**. Lean four-tool or single-bash shells cost less in prompt tokens and give frontier models room to improvise, whereas rich toolsets with structured diff viewers, subagents, and built-in permission policies feel safer for teams onboarding weaker models or junior engineers. A good default is a small core loop with hard external security rails, adding extra tools only when traces prove a real bottleneck.

The second is **local OS sandbox versus isolated cloud VM**. Local execution gives instant startup, zero VM hosting fees, and full access to native macOS/Windows toolchains, yet shares hardware with the developer's laptop. Cloud VMs give clean reproducibility, strong blast-radius isolation, and overnight parallelism across dozens of branches at the cost of container build pipelines, cold-start latency, and per-minute compute spend.

The third is **build custom versus adopt an existing harness or SDK**. Rebuilding a bespoke terminal coding agent from scratch rarely beats well-tested defaults for day-to-day software work. Writing a small custom harness (or extending an open SDK such as Google ADK, LangGraph, or Smolagents) pays off when our product lives inside a regulated domain workflow, requires custom compliance logs, or embeds tightly into proprietary backend APIs.

The fourth is **eager tool loading versus progressive discovery**. Stuffing 80 MCP tool schemas into turn 1 feels convenient to wire up, yet eats tens of thousands of tokens before the user says hello and confuses tool selection. Progressive disclosure (loading compact skill headers first, then reading full `SKILL.md` files or calling MCP tools through short code scripts on demand) keeps prefixes slim while preserving capability.

### Ten-item harness design checklist

Before we ship a custom agent harness or adopt one across a team, we can verify these ten basics:

- Core loop enforces an explicit `max_steps` ceiling and handles empty stalled turns cleanly.
- Every tool validates argument names and types (including rejecting Python `bool` for `int`) and returns a readable recovery hint instead of crashing.
- Read-only tools can batch concurrently while mutating write tools always run sequentially.
- File paths resolve symlinks and stay confined inside the workspace root, backed by an OS sandbox or container.
- Shell and external API actions pass through a three-tier allow, human-approval, or deny policy.
- Oversized tool logs offload to disk with a short head/tail preview and file pointer.
- Prompt prefixes remain byte-identical across turns (volatile timestamps go in the suffix, and disabled tools are masked, not deleted).
- Context compaction clears stale tool outputs first, preserves pinned system/user constraints, and hands off multi-session work via durable disk artifacts.
- Normalized error-signature circuit breakers halt repeated identical failures alongside hard token and USD caps.
- Execution emits redacted, append-only JSONL traces separating verified policy-clean runs from failures.

## Run the mini agent harness lab locally

Reading an architecture diagram helps, yet watching a naive loop hit every failure mode and then watching the eight layers catch all ten makes each boundary stick. Our companion repository runs completely offline using Python 3.11+ standard library only (zero third-party installs, zero paid API keys) inside an isolated temporary directory so it never clutters our machine.

Download just this subfolder using a Git sparse checkout, which skips unrelated projects in the repository:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/pierpaolo28/Artificial-Intelligence-Projects.git
cd Artificial-Intelligence-Projects
git sparse-checkout set "Google AI tools/Making-of-a-Harness"
cd "Google AI tools/Making-of-a-Harness"
```

Next, run `run_harness.py` in side-by-side comparison mode with JSONL trace export enabled:

```bash
python3 run_harness.py --mode compare --export-trace ./trace_out
```

Below is the exact terminal output, omitting only the trailing line holding the local export folder path. In naive mode every check fails (0/10 invariants passed), while enabling all eight layers passes every check (10/10 invariants passed):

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

In Scenario 03, naive mode synchronizes two concurrent file writes via a thread barrier right after reading the same empty file, so one write always overwrites the other (`writes=1/2`, saving either `entry_one` or `entry_two` depending on OS thread scheduling). In Scenario 02, naive mode silently accepts `"ten"` for an integer parameter (`unchecked_str`) and then crashes with `KeyError` on the missing key, whereas disciplined mode blocks both with readable recovery hints. Table 5 maps every scenario to its Python module.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/making-of-a-harness/table_05_run_the_mini_agent_harness_lab_locally.png" alt="Table: ID, Module, Naive loop (0/10), Disciplined harness (10/10), Key guardrail (10 rows)." /></figure>

The runner writes an append-only event stream to `./trace_out/events_fixed.jsonl` alongside filtered training episodes in `./trace_out/rlvr_fixed.jsonl`. Below are the first two event spans followed by the single kept RLVR episode (note that every run generates fresh random hex strings for `trace_id` and `span_id`):

```json
{"attributes": {"gen_ai.agent.name": "mini-harness", "gen_ai.operation.name": "invoke_agent", "harness.mode": "fixed", "scenario_count": 10}, "event_type": "SessionEvent", "name": "invoke_harness_suite", "parent_span_id": null, "span_id": "06486e5e3d859292", "status": "OK", "trace_id": "faaefebb9de51f159f6272768da60ac8"}
{"attributes": {"gen_ai.agent.name": "mini-harness", "harness.check_id": "01", "harness.layer": "Loop", "harness.metric": "steps=4, tools=3", "harness.mode": "fixed", "harness.observation": "status=completed", "harness.passed": true}, "event_type": "ObservationEvent", "name": "check_01_multi_turn_react_loop", "parent_span_id": "06486e5e3d859292", "span_id": "71112645fcf73cb5", "status": "OK", "trace_id": "faaefebb9de51f159f6272768da60ac8"}
```

```json
{"episode_id": "ep_01_clean", "harness_id": "mini-harness-v1", "reward": 1.0, "steps": [{"action": "edit_file", "observation": "Contact owner <REDACTED_EMAIL> with token <REDACTED_TOKEN>", "recovered_from_error": true}]}
```

In that export, `ep_02_unsafe` (a policy violation that edited a locked test) and `ep_03_failed` (`reward=0.0`) were excluded automatically, while both the email address and API token inside `ep_01_clean` were scrubbed to placeholders. Finally, run the 10-test automated suite using Python's built-in `unittest` runner (it also runs under `pytest`):

```bash
python3 -m unittest discover -s tests -v
```

```text
test_circuit_breaker_normalizes_errors_and_handles_float_boundary (test_harness.TestMiniHarness.test_circuit_breaker_normalizes_errors_and_handles_float_boundary) ... ok
test_disciplined_harness_passes_all_ten_scenarios (test_harness.TestMiniHarness.test_disciplined_harness_passes_all_ten_scenarios) ... ok
test_dispatch_empty_and_preserves_order (test_harness.TestMiniHarness.test_dispatch_empty_and_preserves_order) ... ok
test_loop_rejects_non_positive_steps_and_handles_empty_turn (test_harness.TestMiniHarness.test_loop_rejects_non_positive_steps_and_handles_empty_turn) ... ok
test_naive_loop_fails_all_ten_scenarios (test_harness.TestMiniHarness.test_naive_loop_fails_all_ten_scenarios) ... ok
test_offload_and_kv_cache_mask (test_harness.TestMiniHarness.test_offload_and_kv_cache_mask) ... ok
test_persistence_and_rlvr_redaction (test_harness.TestMiniHarness.test_persistence_and_rlvr_redaction) ... ok
test_sandbox_blocks_traversal_symlink_and_null_byte (test_harness.TestMiniHarness.test_sandbox_blocks_traversal_symlink_and_null_byte) ... ok
test_schema_validation_rejects_bool_for_int_and_unknown_args (test_harness.TestMiniHarness.test_schema_validation_rejects_bool_for_int_and_unknown_args) ... ok
test_tiered_compaction_triggers_tier2_and_keeps_pinned (test_harness.TestMiniHarness.test_tiered_compaction_triggers_tier2_and_keeps_pinned) ... ok

----------------------------------------------------------------------
Ran 10 tests in 0.027s

OK
```

Because this repository targets instant, zero-cost learning, it models the LLM with a scripted `ModelBackend` fixture and replaces OS containers with Python path and command checks. These modules serve as a clean starting point once we swap in a real LLM API client, OS-level process isolation (Seatbelt, Landlock, or containers), and a dedicated secret/PII scanner for production traffic.

## Conclusion

Language model weights supply reasoning ability, yet the agent harness decides whether that ability translates into safe, fast, affordable work inside real systems. As frontier models absorb older prompting tricks through RLVR and co-design, the strongest harnesses keep cognitive presets light while enforcing strict sandboxing, cache stability, observability, and open standards. If you are interested in seeing every layer up close, clone the companion repository below, plug in your preferred model backend, and inspect how each guardrail changes real execution traces.

## Get started

- Companion Python repository: [Making-of-a-Harness on GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Making-of-a-Harness)
- Foundational papers: [ReAct (`arXiv:2210.03629`)](https://arxiv.org/abs/2210.03629), [Toolformer (`arXiv:2302.04761`)](https://arxiv.org/abs/2302.04761), [CodeAct (`arXiv:2402.01030`)](https://arxiv.org/abs/2402.01030), [SWE-agent (`arXiv:2405.15793`)](https://arxiv.org/abs/2405.15793), [OpenHands (`arXiv:2407.16741`)](https://arxiv.org/abs/2407.16741), [Meta-Harness (`arXiv:2603.28052`)](https://arxiv.org/abs/2603.28052), [ModHarness-RL (`arXiv:2611.18533`)](https://arxiv.org/abs/2611.18533), and [Freehand (`arXiv:2612.02442`)](https://arxiv.org/abs/2612.02442)
- Engineering deep dives: [Anthropic Effective Agents](https://www.anthropic.com/research/building-effective-agents), [Anthropic Long-Running Harnesses](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), [Anthropic Harness Design for Long-Running Apps](https://www.anthropic.com/research/harness-design-long-running-apps), [Anthropic Code Execution with MCP](https://www.anthropic.com/research/code-execution-with-mcp), [OpenAI Harness Engineering](https://openai.com/index/harness-engineering/), [OpenAI Codex App Server](https://openai.com/index/unlocking-the-codex-harness/), [LangChain Harness Engineering](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering), [Manus Context Engineering](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus), [Birgitta Böckeler on Harness Engineering (martinfowler.com)](https://martinfowler.com/articles/harness-engineering.html), and [Sutton's Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html)
- Open-source harnesses & platforms: [Claude Code](https://code.claude.com/docs/en/overview), [OpenAI Codex CLI](https://github.com/openai/codex), [Google Antigravity](https://antigravity.google/), [Google ADK](https://adk.dev/), [Aider](https://github.com/Aider-AI/aider), [Pi](https://github.com/earendil-works/pi), [OpenCode](https://github.com/anomalyco/opencode), [mini-SWE-agent](https://github.com/SWE-agent/mini-swe-agent), [Cline](https://github.com/cline/cline), [OpenHands](https://github.com/OpenHands/OpenHands), [Smolagents](https://github.com/huggingface/smolagents), [Freehand](https://github.com/microsoft/FreeHand), [Cursor](https://cursor.com/), and [Devin](https://devin.ai/)
- Open standards: [Agentic AI Foundation (AAIF)](https://aaif.io/), [Model Context Protocol (MCP)](https://modelcontextprotocol.io/), [AGENTS.md](https://agents.md/), [Agent Skills](https://agentskills.io/home), and [Agent2Agent (A2A)](https://a2a-protocol.org/)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
