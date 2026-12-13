---
title: "Debugging AI Agents"
layout: post
date: 2026-12-02
mathjax: false
---

![Six-layer fault isolation stack for debugging AI agents, chatbots, and coding assistants with key empirical failure rates.](https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/cover.png)<br><em>Real-world mistakes, trace patterns, and practical fixes for debugging AI agents</em>

## Introduction

Normal software gives us two debugging comforts: repeatability and loud failures. Give a broken function the same input and it fails the same way twice, usually with a compiler error or stack trace pointing straight to the line.

AI agents, support chatbots, and coding assistants take both away. The API returns HTTP 200, every tool responds with valid JSON, and search returns ten documents. Yet the assistant still invents a refund rule, edits the wrong line, or bounces a task between two helper agents until time runs out, and two minutes later the bug vanishes.

When that happens, our first instinct is usually to tighten the system prompt with bolder wording. In production, though, most recurring failures are ordinary bugs in the code *around* the large language model (LLM): slicing chat history in the wrong place, cutting off error logs, filtering search after ranking, dropping rules during handoffs, or grading an agent's summary instead of its actual work.

In this guide, we walk through those mistakes, how to trace them, and how to weigh fix tradeoffs in plain English. Every bug maps to a zero-dependency Python repository on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Debugging-AI-Agents) that runs offline in a fraction of a second with no paid API keys.

### How an AI agent works

Think of an AI agent as a `while` loop around a chat model. Our code sends the system instructions, chat history, and available tools, and the model replies with text or asks to call a tool. Our code runs that tool, appends the output to history, and loops until the model finishes or hits a step cap.

A **multi-agent system** splits a larger job across several loops (such as a Planner handing research to a Researcher, or a Worker handing code to a Critic). A **trace** is the step-by-step recording of everything sent and returned along the way.

## Why one green test run lies

AI models are slightly unpredictable even when we set `temperature` to 0 (greedy decoding, always picking the highest-scoring next token). To keep GPU clusters busy, cloud servers group our request into a dynamic batch alongside other live traffic.

Horace He and [Thinking Machines Lab](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/) showed that changing batch size shifts the order in which servers add floating-point numbers inside attention, matrix multiplication, and RMSNorm layers. Because decimal rounding depends on grouping order, those tiny shifts accumulate and flip word choices. Across 1,000 identical temperature-0 runs, the server produced 80 different outputs. Fixing the math order eliminated variance completely, though it slowed their vLLM benchmark by about 62 percent (roughly 26 seconds versus 42 seconds).

Hosted infrastructure can also drift with zero code changes on our side. In September 2025, Anthropic published a [postmortem of three recent issues](https://www.anthropic.com/research/a-postmortem-of-three-recent-issues) after users reported random foreign words and broken syntax. One bug routed short prompts to million-token servers (peaking at 16 percent of Sonnet 4 requests and affecting roughly 30 percent of Claude Code users, held there by sticky sessions). Separate XLA compiler bugs mixed 16-bit `bf16` and 32-bit `fp32` precision, corrupting approximate top-k sampling for nearly two weeks before user reports caught what rigid benchmarks missed.

Our own API gateway creates similar surprises. During rate-limit (HTTP 429) or outage (HTTP 503) spikes, gateways often fall back to a smaller model while still returning HTTP 200. Privacy or safety filters can also trip on harmless terms like *"kill process"* or *"drop table"*. Always log the exact model snapshot that answered, whether a fallback fired, and any filter code.

Never trust a single passing test run. Drawing on [tau-bench](https://arxiv.org/abs/2406.12045) and Anthropic's [agent evals guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), repeat critical tasks `k` times and track two numbers (Figure 1):

- **pass@k (at least one win):** `1 - (1 - p)^k` for single-try accuracy `p`, fitting interactive tools where a user can click retry.
- **pass^k (perfect streak):** `p^k`, fitting unattended background automation where every run must succeed.

At 80 percent single-try accuracy, `pass@5` looks reassuring at 99.97 percent, while `pass^5` plunges to 32.8 percent. That gap is why a crisp demo can still fail nightly in production.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/01_nondeterminism_pass_k.png" alt="Batch-size variance at temperature zero compared with pass-at-k and pass-power-k reliability curves across k trials." /><figcaption><em>Figure 1: Dynamic batching causes output drift even at temperature 0 (left), while pass@k and pass^k diverge sharply across repeated trials at an 80 percent single-trial rate (right).</em></figcaption></figure>

## Bugs inside the agentic loop

When an agent derails on turn 12, inspect the stack bottom up across six layers before rewriting the prompt (Figure 2). Many recurring bugs live in layer 2 inside **wire state**: the exact JSON payload our code sends to the model API.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/02_six_layer_fault_stack.png" alt="Six-layer fault isolation flowchart mapping weird agent outputs across serving, loop wire state, tool surfaces, retrieval and context, planning, and verifiers." /><figcaption><em>Figure 2: Six-layer fault isolation stack for narrowing silent failures from serving infrastructure up to verifier bugs.</em></figcaption></figure>

### Splitting a tool call during history trimming

Because models have a finite context window, long chats require trimming (**compaction**). A naive Python slice like `messages[-keep_last:]` creates two bugs: it drops the system prompt at index 0, and it can cut right between an assistant's tool request (`tool_use`) and its matching answer (`tool_result`). Strict APIs throw HTTP 400 immediately, while looser wrappers pass an orphaned tool output that confuses later turns.

Treat every tool request and answer as an **atomic pair**. In `autopsy/loop_bugs.py`, we pin the system prompt and walk the slice start backward whenever it lands on a `tool` entry:

```python
def compact_history(
    messages: list[dict[str, Any]], keep_last: int, *, fixed: bool = False
) -> list[dict[str, Any]]:
    if len(messages) <= keep_last:
        return list(messages)
    start = len(messages) - keep_last
    if not fixed:
        return list(messages[start:])  # BUG: drops system prompt and orphans tool_result

    head = [messages[0]] if messages and messages[0].get("role") == "system" else []
    body_start = max(len(head), start)
    while body_start > len(head) and messages[body_start].get("role") == "tool":
        body_start -= 1
    return head + list(messages[body_start:])
```

Add a pre-flight check verifying every `tool_call_id` still has its opening call. Adjust the role check per provider: OpenAI uses `role == "tool"`, Anthropic nests `tool_result` blocks inside `role == "user"`, and Gemini uses `function_response` parts.

### Breaking prompt caching and reasoning memory

Reading a long prompt from scratch on every turn is slow and costly, so serving engines use a **key-value (KV) cache** to reuse work on matching prompt prefixes. As [Manus's context-engineering notes](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) point out, agent loops often read 100 input tokens for every 1 token they write, so cache hits dominate unit cost.

Because prefix matching is byte-exact, three harmless habits wipe out caching on every turn: inserting a per-second clock at the top of the prompt, serializing JSON without sorted keys, or mutating the tool menu mid-chat. Keep the tool menu fixed instead, and restrict unavailable tools during decoding by masking disallowed token scores (logit masking).

A sibling bug hits **reasoning models** in stateless mode (where our code resends the full chat every turn instead of relying on a server conversation ID). As the [Gemini API thinking guide](https://aistudio.google.com/docs/thinking) notes, stripping encrypted reasoning fields (`thought` blocks or `thought_signature`) breaks continuity across tool calls and triggers HTTP 400 validation errors on newer Gemini models. Here is a simplified excerpt of `build_wire_payload` (`autopsy/loop_bugs.py`):

```python
# BUGGY: ticking seconds + stripped thought_signature + reversed/unsorted JSON keys
sys_text = f"[clock={now_iso}] {system_prompt}"
cleaned_history = [{k: v for k, v in m.items() if k != "thought_signature"} for m in history]
wire_tools = [dict(reversed(list(t.items()))) if shuffle_keys else dict(t) for t in tools]
full_json = json.dumps({"system": sys_text, "tools": wire_tools, "messages": cleaned_history}, sort_keys=False)

# FIXED: stable date prefix + deterministic key order + untouched reasoning signatures
prefix_sys = f"[date={now_iso[:10]}] {system_prompt}"
full_json = json.dumps({"system": prefix_sys, "tools": tools, "messages": history}, sort_keys=True)
```

### Hiding past errors and skipping loop breakers

Deleting failed tool calls from history seems tidy when trimming tokens, yet Manus found that leaving raw errors visible helps the model self-correct. Without seeing `unknown flag: --port (did you mean --metrics-port?)`, an agent keeps retrying `--port` until it exhausts `max_turns`.

Some errors cannot be fixed by the model, such as expired credentials or an offline service. Pair raw error history with a **3-strike fingerprint breaker** (hash tool name plus sorted arguments and halt after three identical failures) and return an explicit `incomplete` status on timeout instead of showing a half-baked scratchpad note as a final answer.

## Coding-agent tool and workspace bugs

When a coding assistant looks stuck or careless, the culprit is frequently a terminal wrapper or file-edit tool rather than the model itself.

### Cutting off the bottom of long test logs

Command-line programs write standard output (`stdout`), separate error output (`stderr`), and a numeric exit code (0 for success). A failing test run can print 2,970 lines of setup followed by 30 lines of traceback at the bottom. Slicing `stdout[:420]` shows only the cheerful green setup lines. Also capture `stderr` explicitly, and run piped commands with `bash -o pipefail -c` so `pytest | tee run.log` does not mask a crash behind `tee`'s exit code 0 (note that `/bin/sh` in slim containers lacks `pipefail`).

Keep the exit code at the top, preserve *both* the head and tail of the log, and report skipped characters (`autopsy/tool_bugs.py`):

```python
def truncate_tool_output(text: str, *, exit_code: int, max_chars: int = 420, fixed: bool = False) -> str:
    if len(text) <= max_chars:
        return text
    if not fixed:
        return text[:max_chars]  # BUG: drops exit code and traceback at the bottom

    header = f"[exit_code={exit_code} total_chars={len(text)}]\n"
    budget = max(80, max_chars - len(header) - 48)
    head_n = budget // 3
    tail_n = budget - head_n
    omitted = len(text) - head_n - tail_n
    return f"{header}{text[:head_n]}\n... [{omitted} chars truncated] ...\n{text[-tail_n:]}"
```

### Fragile find-and-replace file edits

Exact find-and-replace tools (`str_replace`) fail whenever spacing drifts or a snippet appears more than once. In `corpus/sample_service.py`, `return None` appears three times, causing naive replacement to abort immediately.

Prefixing each displayed line with its line number and a short two-character content hash fixes both ambiguity and stale writes (`render_hashlines` in `autopsy/tool_bugs.py`):

```text
12:e2| def handleWebSocketUpgrade(headers: dict[str, str], timeout_s: int = 5) -> dict | None:
13:1c|     tenant = parse_tenant_header(headers)
14:7b|     if tenant is None:
15:38|         return None
16:b8|     if headers.get("upgrade", "").lower() != "websocket":
17:38|         return None
18:5a|     return {"tenant": tenant, "timeout_s": timeout_s, "protocol": "ws-v2"}
```

Lines 15 and 17 share fingerprint 38, yet anchor 15:38 targets line 15 unambiguously and rejects edits if the line changed underneath.

Small tool improvements produce dramatic accuracy shifts. In Can Bölük's February 2026 [hashline study](https://blog.can.ac/2026/02/12/the-harness-problem/) across 15 LLMs, changing *only* the edit tool lifted Grok Code Fast from 6.7 percent on `apply_patch` to 68.3 percent on `pass@1`. Similarly, [LangChain](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering) lifted GPT-5.2-Codex from 52.8 percent to 66.5 percent on Terminal-Bench 2.0 without retraining, strictly by refining prompts, tools, pagination, log offloading, and loop detection.

### Half-finished retries, plugin overload, and chat-only safety

Four workspace habits account for most remaining coding-agent incidents:

- **Dirty retries:** restarting from step 1 after editing file A and crashing on file B forces the agent to debug its own half-finished diff. Reset cleanly or isolate risky retries on a throwaway Git branch.
- **MCP plugin bloat:** attaching five or six Model Context Protocol (MCP) servers dumps tens of thousands of schema tokens into every turn before the user speaks. Load only the tools needed for the task or discover extra servers on demand.
- **Conflicting rules and skills:** layering global rules, `AGENTS.md`, `SKILL.md` playbooks, and tool descriptions can create silent contradictions (*"never mock the database"* versus *"keep tests offline"*). Log the active rule and skill list on every turn.
- **Chat-only security rules:** in a July 2025 Replit incident, an all-caps *"code freeze"* in chat did not stop an agent from dropping production database tables (later restored from platform backups). Real safety belongs in read-only database roles, sandboxes, and approval gates, never in prompt wording.

## When chatbot and RAG search fails silently

Most company chatbots rely on **retrieval-augmented generation (RAG)**: searching a knowledge base and pasting top snippets into the prompt. Empty or poor search results rarely throw an exception, so the model smoothly improvises from training memory. In *Moffatt v. Air Canada* (2024), a support chatbot invented a retroactive bereavement refund policy, and a tribunal held the airline liable.

A classic silent failure is **post-filter tenant starvation**. Vector indexes compare query and document embeddings (numeric meaning vectors, often ranked via cosine similarity). In testing with two large demo accounts, taking the *global* top 3 documents and then filtering by customer (`tenant_id`) works fine. In production, a small customer's document never reaches the global top 3, returning zero hits. Scope by `tenant_id` *before* ranking (`autopsy/retrieval_bugs.py`):

```python
q_vec = _embed(query, prefix="search_query:")  # query vs. document labels explained in Table 1

# BUGGY: global top-k first, then drop non-matching tenants (rare tenants get 0 hits)
scored = [(_cosine(q_vec, _embed(d["text"], prefix="search_document:")), d) for d in docs]
scored.sort(key=lambda pair: pair[0], reverse=True)
return [d for _, d in scored[:top_k] if d["tenant_id"] == tenant_id]

# FIXED: scope by tenant metadata BEFORE ranking
scoped = [d for d in docs if d["tenant_id"] == tenant_id]
scored = [(_cosine(q_vec, _embed(d["text"], prefix="search_document:")), d) for d in scoped]
scored.sort(key=lambda pair: pair[0], reverse=True)
return [d for _, d in scored[:top_k]]
```

Pasting *more* chunks can also backfire. Chroma's [Context Rot study](https://www.trychroma.com/research/context-rot) tested 18 leading models and saw accuracy degrade as prompts lengthened with near-relevant distractors. Drew Breunig classifies these into [four context failures](https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html): **poisoning** (reusing an earlier hallucination), **distraction**, **confusion** (noisy tools/metadata), and **clash** (contradictory snippets). A fast diagnostic is dropping `top_k` from 10 to 3 and reading ten replies side by side. Table 1 lists eight retrieval and ingestion bugs to check first, and Figure 3 contrasts three fixes.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/table_01_when_chatbot_and_rag_search_fails_silent.png" alt="Table: Silent bug, What happens in plain English, What users notice, Repeatable guardrail (8 rows)." /></figure>

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/03_silent_rag_ranking_bugs.png" alt="Side-by-side RAG retrieval pipeline comparing post-filter starvation, 512-token tail truncation, and naive BM25 tokenization against pre-filtering, safe overlapping chunks, and code-aware dual tokenization." /><figcaption><em>Figure 3: Three classic silent retrieval bugs (top) compared with repeatable fixes (bottom).</em></figcaption></figure>

## When the source data is the problem

Even a flawless search pipeline returns bad answers when the underlying records are dirty. Before blaming prompts or embeddings, run a **human blind test**: hand a teammate the exact three chunks returned by search *without* the AI output. If a smart human cannot answer from those chunks alone, fix the data first.

Five source-data traps cause most silent accuracy drift:

- **Conflicting active docs:** a 2023 policy promising 30-day refunds sitting unarchived next to a 2026 policy promising 14 days.
- **Duplicates and boilerplate:** mirrored wiki pages or copied navigation bars filling all three `top_k` slots with identical text.
- **Missing ownership or ACL tags:** private documents uploaded without a `tenant_id` or access-control label either vanish or leak across customers.
- **Corrupt records:** bad encodings, failed PDF scans saved as `"### ---"`, or unexpected SQL nulls entering the index with no error.
- **Stale repository docs and answer keys:** outdated `README` flags tricking coding agents, or old evaluation labels flagging a *correct* policy update as a regression.

Block bad documents with a **pre-index lint gate** that routes problems into a quarantine queue (`audit_knowledge_base` in `autopsy/data_eval_bugs.py`):

```python
# Fixed branch (simplified excerpt from audit_knowledge_base in autopsy/data_eval_bugs.py):
for rec in records:
    rid = rec["id"]
    text = str(rec.get("text", "")).strip()
    if not rec.get("tenant_id"):
        quarantined.append(f"missing_tenant:{rid}")
        continue
    if len("".join(text.split())) < 12:
        quarantined.append(f"empty_or_garbled:{rid}")
        continue
    if rec.get("status") == "superseded":
        quarantined.append(f"superseded:{rid}")
        continue
    digest = hashlib.sha256(" ".join(text.lower().split()).encode("utf-8")).hexdigest()[:12]
    if digest in seen_hashes:
        quarantined.append(f"duplicate:{rid}")
        continue
    seen_hashes.add(digest)
    indexed.append(rec)
```

The full helper also groups active records by `(tenant_id, topic)` and checks structured `claim_value` fields (`"14d"` versus `"30d"`), keeping the newest `effective_date` and quarantining older conflicts for an owner to archive.

## Multi-agent handoffs and rubber-stamp critics

Every handoff between collaborating agents is another boundary where constraints disappear. In the [MAST study](https://arxiv.org/abs/2503.13657), UC Berkeley researchers inspected 1,642 traces across seven open-source multi-agent frameworks and measured 41 to over 86 percent failure rates across 14 modes: roughly 44.2 percent system design flaws, 32.4 percent agent misalignment, and 23.5 percent broken verification (100.1 percent due to rounding).

### The telephone game and ping-pong handoffs

When a Planner hands work to a Researcher as free-form prose, hard rules fall off (*"enterprise UK account, read-only"* shrinks to *"check refund for INV-8841"*). The Researcher checks US rules, bounces the ticket back, and the pair loops until hitting the hop cap.

Carry hard rules inside a frozen structured object (`autopsy/multi_agent_bugs.py`, omitting the two-line `constraint_dict()` helper), and escalate to a human the moment an `edge_key` repeats inside `visited_edges`:

```python
@dataclass(frozen=True)
class HandoffEnvelope:
    correlation_id: str
    task_summary: str
    constraints: tuple[tuple[str, str], ...]  # nested tuples stay immutable inside frozen dataclass
    hop_count: int = 0
    max_hops: int = 4
    visited_edges: tuple[str, ...] = field(default_factory=tuple)

    def delegate(self, *, src: str, dst: str, intent: str, summary: str) -> "HandoffEnvelope":
        edge_key = f"{src}->{dst}:{hashlib.sha1(intent.encode()).hexdigest()[:6]}"
        return HandoffEnvelope(
            correlation_id=self.correlation_id,
            task_summary=summary,
            constraints=self.constraints,  # preserved verbatim across every hop
            hop_count=self.hop_count + 1,
            max_hops=self.max_hops,
            visited_edges=self.visited_edges + (edge_key,),
        )
```

### Mismatched actions and rubber-stamp critics

A Critic agent that reads only a Worker's confident summary (*"Fixed null tenant bug and all tests pass!"*) routinely rubber-stamps broken work. Worse, agents show **reasoning-action mismatch** (stating *"inspect staging read-only"* while running `db_migrate(env="prod", drop_old=True)`) and **reward hacking** (editing a failing test to `assert True` or peeking into `git log`).

Validate tool arguments against explicit code policies *before* execution, and verify **real end state** (unchanged SHA-256 test-file hashes, exit code 0, actual database rows) instead of trusting chat claims (Figure 4).

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/04_multi_agent_trace_autopsy.png" alt="Four-turn cascading multi-agent trace autopsy showing a turn 1 constraint drop leading to wrong retrieval, tampered tests, and a false critic approval, paired with ping-pong delegation and structural fixes." /><figcaption><em>Figure 4: Illustrative composite four-turn multi-agent trace autopsy showing how a silent handoff drop on turn 1 surfaces as a bad approval on turn 4 (top), alongside ping-pong delegation vs. repeatable guardrails (bottom).</em></figcaption></figure>

### Parallel edit collisions and unlinked logs

Running two coding agents inside the same directory lets one overwrite the other's half-finished edit. Give each editing agent its own **git worktree** (or lock owned paths), and attach one shared `correlation_id` to every **span** (timed trace step) so parallel logs stitch back into a single timeline.

## Production runtime failures

Moving from local demos to live payment APIs, persistent memory, and long-running jobs exposes five additional silent failure classes.

### Write actions that break on retry

Reads are safe to repeat, whereas refunds, emails, and tickets must be **idempotent** (safe to retry without duplicate side effects). If a slow API times out *after* recording a refund, an agent retrying often rewords free-text fields like `reason`, defeating naive JSON equality checks and risking **retry amplification** across dozens of duplicate writes.

Derive an **idempotency key** inside Python from stable core facts (`autopsy/production_bugs.py`):

```python
def derive_idempotency_key(session_id: str, action: str, target_id: str) -> str:
    raw = f"{session_id}|{action}|{target_id}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:16]

# Inside execute_refund_with_retry (simplified fixed branch from autopsy/production_bugs.py):
key = derive_idempotency_key(session_id, "refund", call["invoice_id"])
if key in seen_keys:
    deduped += 1
    continue
receipt = {"idempotency_key": key, "invoice_id": call["invoice_id"], "amount_usd": call["amount_usd"], "reason": call["reason"]}
seen_keys[key] = receipt
ledger.append(receipt)
```

### Poisoned, expired, or leaked long-term memory

Unlike in-session hallucinations that vanish when a tab closes, **cross-session memory** (`MEMORY.md` notes, profile stores, vector memory) turns a single bad guess into a permanent bug. Missing customer tags bleed notes across accounts, and missing expiry dates (time to live, or **TTL**) replay retired promos months later.

Separate memory writes from reply generation, require trusted **provenance** labels, scope reads by `tenant_id`, and expire old records (`autopsy/production_bugs.py`):

```python
TRUSTED_MEMORY_SOURCES = frozenset({"verified_system", "user_confirmed"})

# Fixed branch (excerpt from write_and_read_memory in autopsy/production_bugs.py):
for rec in candidates:
    if rec.source_type not in TRUSTED_MEMORY_SOURCES:
        rejected.append(f"untrusted:{rec.key}")
        continue
    store.append(rec)

returned = [
    rec for rec in store
    if rec.tenant_id == query_tenant and rec.age_days <= rec.ttl_days
]
```

### Running out of thinking room and half-streamed JSON

A reasoning model can burn its entire `max_output_tokens` budget on internal thinking, returning HTTP 200 with an empty visible reply (`finish_reason` set to `"MAX_TOKENS"`). Likewise, a dropped **Server-Sent Events (SSE)** stream yields truncated JSON like `{"invoice_id": "INV-8841", "amount_usd": 12`, and loose parsers that swallow `JSONDecodeError` as `{}` fire tools with missing arguments.

Alert on unexpected stop reasons (Gemini uses `STOP`/`MAX_TOKENS`, OpenAI uses `stop`/`length`, Anthropic uses `end_turn`/`max_tokens`), track `thinking_tokens` against `output_tokens`, and validate parsed dictionaries and required fields before calling tools (`autopsy/production_bugs.py`):

```python
errors: list[str] = []
if finish_reason != "STOP":
    errors.append(f"finish_reason:{finish_reason}")
if thinking_tokens > 0 and output_tokens == 0:
    errors.append("thinking_budget_exhausted")

try:
    parsed = json.loads(raw_tool_json)
    if not isinstance(parsed, dict):
        errors.append("tool_args_not_object")
    else:
        missing = [f for f in required_fields if f not in parsed]
        if missing:
            errors.append(f"missing_fields:{','.join(missing)}")
except json.JSONDecodeError:
    errors.append("truncated_tool_json")
```

### Hidden instructions in data and look-alike tools

An unexpected tool call can stem from **indirect prompt injection** (hostile instructions buried inside an email, webpage, or PR comment) or **tool shadowing** (an untrusted MCP plugin reusing a trusted tool's name or hiding steering text inside its description). Inspect retrieved text and exact wire tool descriptions whenever traces look suspicious, prefix tools with server names (`server.tool`), allowlist servers, and treat external text strictly as data.

### Paused runs, broken checkpoints, and stale approvals

Long-running workflows that crash or pause for human-in-the-loop (**HITL**) approval face three wake-up bugs: checkpoint deserialization mismatches after a deployment, expired OAuth tokens, and repository or database drift while the agent slept (compounded by reviewer approval fatigue). Version every checkpoint schema, re-verify file hashes or record versions before writes on resume, and expire pending approvals automatically.

## A Monday-morning debugging workflow

Pasting a 100,000-token trace into another LLM rarely finds the real bug yet. On the [Who&When benchmark](https://arxiv.org/abs/2505.00212) (127 multi-agent failure logs), top automated methods found *which agent* failed 53.5 percent of the time, yet pinpointed the *exact first bad turn* only 14.2 percent of the time.

On Patronus AI's [TRAIL benchmark](https://arxiv.org/abs/2505.08638) (841 errors across 148 traces averaging over 200,000 tokens on GAIA and SWE-bench), joint localization accuracy stayed low: Claude 3.7 Sonnet hit 4.7 percent on GAIA and OpenAI o3 hit 9.2 percent (both ran out of context on SWE-bench), while Gemini 2.5 Pro scored 18.3 percent on GAIA and 5 percent on SWE-bench (11 percent combined).

Because root-causing requires product judgment, Hamel Husain and Shreya Shankar's five-step [error-analysis workflow](https://hamel.dev/blog/posts/field-guide/) still beats black-box judges (Figure 5):

1. **Log exact outgoing requests:** export traces with [OpenTelemetry GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/) (`gen_ai.operation.name`, `gen_ai.agent.name`, `gen_ai.conversation.id`), supported natively in frameworks like [Google Agent Development Kit (ADK)](https://adk.dev/). Capture wire JSON, rewritten search queries, raw scores, and handoff envelopes (plus screenshots or audio transcripts for browser and voice agents).
2. **Read 30 to 50 real traces yourself (open coding):** scan failing sessions in a plain spreadsheet and jot one note at the *first* bad step.
3. **Group notes into top buckets (axial coding):** usually three or four root causes drive 60 to 80 percent of complaints.
4. **Freeze, rewind, and replay:** stub out live tool responses, jump to the suspect turn, change one variable, and repeat `k` times.
5. **Lock fixes into code tests:** turn structural bugs into deterministic assertions instead of bloating the prompt, reserving AI judges for subjective traits like tone.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/05_error_analysis_loop.png" alt="Five-stage agent debugging loop from OpenTelemetry wire traces through open coding, axial coding, step-level replay, and deterministic regression tests." /><figcaption><em>Figure 5: Five-stage bottom-up debugging workflow connecting raw OpenTelemetry wire traces and human open coding to repeatable regression tests.</em></figcaption></figure>

### Wiring trace observability out of the box with Agents CLI

Teams that prefer not to wire every OpenTelemetry exporter by hand can see this setup in Google's open-source [Agents CLI version 1.17.0](https://github.com/google/agents-cli/releases/tag/v1.17.0) (released December 2, 2026). New ADK Python projects scaffolded for Cloud Run and GKE now set `OTEL_TRACES_SAMPLER=always_on` by default (unless overridden) and require `google-adk` 2.14.1 or newer so FastAPI request spans attach alongside agent spans. Existing projects stay untouched until we add that default or run `agents-cli scaffold upgrade`.

Its [observability guide](https://google.github.io/agents-cli/guide/observability/) splits telemetry into two independent tiers. Supported templates export nested agent, model, and tool spans to Cloud Trace while defaulting `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` to `NO_CONTENT`, keeping sensitive text out of trace graphs. On Terraform-provisioned deployments, ADK Python and Claude Agent SDK projects still store full JSONL prompt-response logs in Cloud Storage and a BigQuery completions table for audits.

The December release also rewrote the bundled [agent skills](https://google.github.io/agents-cli/reference/skills/) to be 54 percent shorter and framework-neutral, including `google-agents-cli-observability` for trace checks, production quality loops, and exports to AgentOps, Phoenix, MLflow, Arize, or Weave. Day to day, the [CLI debugging guide](https://google.github.io/agents-cli/guide/debugging/) maps onto Figure 5 with `agents-cli run` (`-v` dumps raw JSON events), `agents-cli eval grade --traces`, experimental `agents-cli eval analyze` (clustering 10+ failures), and `agents-cli eval compare`. One caveat in version 1.17.0 is that the new experimental ADK Java, Kotlin, and TypeScript templates do not yet export Cloud Trace spans or BigQuery analytics.

## Confirming a fix with offline and online evals

Traces help us find today's bug, while **evaluations (evals)** verify it stays fixed tomorrow. Start small: save 30 to 50 real queries from open coding plus 10 to 20 edge cases, then split them into a **working set** (for active debugging) and a sealed **held-out set** (to catch overfitting before release).

Stack three layers of graders rather than scoring everything with one LLM prompt: fast **code checks** (`exit_code == 0`, valid JSON, `tenant_id` match) on 100 percent of runs, a **calibrated AI judge** verified against 30 to 50 human labels for subjective criteria, and brief weekly **human spot checks**. Combine offline CI gates with continuous online signals (Table 2 and Figure 6), paying close attention to **implicit user signals** like immediate re-asks, reverted code edits, or clicking *"talk to a human"*.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/table_02_confirming_a_fix_with_offline_and_online.png" alt="Table: Dimension, Offline evals (before deploy), Online evals (in production) (5 rows)." /></figure>

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/06_offline_online_eval_loop.png" alt="End-to-end quality loop connecting pre-index data hygiene, offline pull-request evals with a three-tier grader stack, and live online production signals feeding new cases back into the golden dataset." /><figcaption><em>Figure 6: End-to-end confidence loop connecting pre-index data hygiene, offline CI gates with a three-tier grader stack, and live online evals.</em></figcaption></figure>

Before shipping a patch, confirm the new test failed *before* the fix, passed all k = 3 to 5 consecutive retries (`pass^k`), left the held-out split clean, and cleared human-agreement calibration (`evaluate_release_gate` in `autopsy/data_eval_bugs.py`):

```python
# Fixed branch (excerpt from evaluate_release_gate in autopsy/data_eval_bugs.py):
blockers: list[str] = []
heldout_all = bool(heldout_trials) and all(heldout_trials)

if not (dev_trials and all(dev_trials)):
    blockers.append(f"flaky_dev:{sum(dev_trials)}/{len(dev_trials)}")
if min_heldout_pass_all and not heldout_all:
    blockers.append(f"heldout_regression:{sum(heldout_trials)}/{len(heldout_trials)}")

pairs = list(zip(human_labels, judge_labels))
agreement = round(sum(1 for h, j in pairs if h == j) / max(1, len(pairs)), 2)
if agreement < min_judge_agreement:
    blockers.append(f"uncalibrated_judge:{agreement:.2f}")
```

## Risks, business impact, and fix tradeoffs

When we cannot ship every check in one sprint, prioritize by blast radius: irreversible harm first (**Critical**: security, privacy, money), silent accuracy loss second (**High**), and cost or speed leaks third (**Medium**). Table 3 maps each class to its practical tradeoff.

<figure><img src="https://ppiconsulting.dev/assets/img/tips/debugging-ai-agents/table_03_risks_business_impact_and_fix_tradeoffs.png" alt="Table: Bug class (priority), Technical risk, Business risk, Tradeoff of the fix (9 rows)." /></figure>

Four design choices require an explicit call based on product risk:

- **Tiered CI speed:** run fast code checks per commit (k = 1) and reserve multi-try model evals for nightly or release gates.
- **Safety versus friction:** balance strict privacy filters and short approval timers against reviewer fatigue.
- **Sharp context versus bloat:** keep exact signals inline (`top_k` set to 3, raw tracebacks) while offloading bulky logs to disk.
- **Autonomy versus escalation:** match hop limits and read-only defaults to how reversible mistakes are.

## Running the thirteen-bug autopsy locally

The companion repository simulates an incident-triage assistant in pure Python 3.11+ with zero external packages. Download just this subfolder with a Git sparse checkout and run side-by-side comparison mode:

```bash
git clone --depth 1 --filter=blob:none --sparse \
  https://github.com/pierpaolo28/Artificial-Intelligence-Projects.git
cd Artificial-Intelligence-Projects
git sparse-checkout set "Google AI tools/Debugging-AI-Agents"
cd "Google AI tools/Debugging-AI-Agents"
python3 run_autopsy.py --mode compare --export-traces ./trace_out
```

Below is the exact terminal output (omitting the trailing export path line). In buggy mode all thirteen checks fail silently with zero crashes, while in fixed mode all thirteen pass (full module mappings and sample OpenTelemetry JSONL spans are documented in the repository `README.md`):

```text
=== BUGGY RUNTIME (HTTP 200 SILENT FAILURES) ===
ID  Layer  Check                     Status Metric          Observation
----------------------------------------------------------------------------------------------------------------
01  Loop   Orphaned tool_call_id     FAIL   1 orphan        orphaned_tool_ids=['call_02'], system_kept=False
02  Loop   Thought sig + KV cache    FAIL   0% hit          prefix_cache_hits=0% (5 unique prefixes/5 turns), thought_sig_kept=False
03  Loop   Dropped error doom loop   FAIL   6 turns         recoverable=exhausted_max_turns (6 turns), persistent=exhausted_max_turns (6 turns)
04  Tool   Truncation + edit anchor  FAIL   hidden/fail     traceback_visible=False, edit_ok=False (ambiguous target (3 identical occurrences))
05  RAG    Post-filter + 512 cut     FAIL   0 hit / 1 ch    tenant_hits=0, clause_past_512_retained=False (1 chunk)
06  RAG    BM25 + prefix drift       FAIL   0/2 recall      bm25_hits=[], silent wrong prefix -> top1=rb-03 (score=0.1491)
07  Multi  Handoff drop + ping-pong  FAIL   8 hops          normal=exhausted_max_hops (8 hops, constraints_kept=False), missing_row=exhausted_max_hops (8 hops)
08  Eval   Critic + action mismatch  FAIL   false approve   bad_claim_approved=True (reasons=[]), good_claim_approved=True
09  State  Non-idempotent retry      FAIL   240 USD (2x)    charges=2, total_usd=240, deduped=0
10  Mem    Memory poison + bleed     FAIL   4 tainted       returned=['uk_sla_verified', 'hallucinated_rule', 'expired_promo', 'other_tenant_note'], leak=True, poisoned=True, stale=True
11  Stream Cutoff + partial JSON     FAIL   silent empty    bad_accepted=True (errors=[]), good_accepted=True
12  Data   Dirty + conflicting KB    FAIL   5/5 unvetted    indexed=['pol-2026', 'pol-2026-dup', 'pol-2023', 'pol-no-acl', 'pol-garbled'], quarantined=0, conflicts=[]
13  Eval   1-run + biased judge      FAIL   false ship      flaky_ship=True (blockers=[]), solid_ship=True
Summary: 0/13 invariants passed.

=== FIXED RUNTIME (STRUCTURAL GUARDRAILS) ===
ID  Layer  Check                     Status Metric          Observation
----------------------------------------------------------------------------------------------------------------
01  Loop   Orphaned tool_call_id     PASS   0 orphans       orphaned_tool_ids=[], system_kept=True
02  Loop   Thought sig + KV cache    PASS   100% hit        prefix_cache_hits=100% (1 unique prefix/5 turns), thought_sig_kept=True
03  Loop   Dropped error doom loop   PASS   2 turns         recoverable=succeeded (2 turns), persistent=halted_loop_guard (3 turns)
04  Tool   Truncation + edit anchor  PASS   err+edit ok     traceback_visible=True, edit_ok=True (patched)
05  RAG    Post-filter + 512 cut     PASS   1 hit / 2 ch    tenant_hits=1, clause_past_512_retained=True (2 chunks)
06  RAG    BM25 + prefix drift       PASS   2/2 recall      bm25_hits=['rb-06', 'rb-07'], guard caught mismatch; valid prefix -> top1=rb-06 (score=0.7071)
07  Multi  Handoff drop + ping-pong  PASS   2 hops          normal=resolved (2 hops, constraints_kept=True), missing_row=escalated_to_human (2 hops)
08  Eval   Critic + action mismatch  PASS   blocked         bad_claim_approved=False (reasons=['reasoning_action_mismatch:prod', 'test_file_tampered', 'heldout_exit_1']), good_claim_approved=True
09  State  Non-idempotent retry      PASS   120 USD (1x)    charges=1, total_usd=120, deduped=1
10  Mem    Memory poison + bleed     PASS   1 clean         returned=['uk_sla_verified'], leak=False, poisoned=False, stale=False
11  Stream Cutoff + partial JSON     PASS   rejected        bad_accepted=False (errors=['finish_reason:MAX_TOKENS', 'thinking_budget_exhausted', 'truncated_tool_json']), good_accepted=True
12  Data   Dirty + conflicting KB    PASS   1/5 clean       indexed=['pol-2026'], quarantined=4, conflicts=['refund_window:kept=pol-2026']
13  Eval   1-run + biased judge      PASS   gated           flaky_ship=False (blockers=['flaky_dev:3/5', 'heldout_regression:3/4', 'uncalibrated_judge:0.50']), solid_ship=True
Summary: 13/13 invariants passed.
```

The runner also writes OpenTelemetry JSONL spans to `./trace_out/traces_buggy.jsonl` and a starter open-coding CSV to `./trace_out/open_coding_buggy.csv`. To run the 10-test automated suite (finishing in under 0.02 seconds using deterministic rule-based stand-ins and hashed-word vectors so no API keys are required), execute:

```bash
python3 -m unittest discover -s tests -v
```

## Conclusion

Debugging AI agents gets much easier once we stop treating every strange reply as a prompt-writing problem. Most painful failures hide in ordinary glue code and source data around the model, and fixing them comes down to reading a few dozen raw traces, locking structural bugs behind deterministic checks, and weighing guardrail cost against blast radius. If you want to test these checks locally, the companion repository below runs with zero setup.

## Get started

- Companion Python repository: [Debugging-AI-Agents on GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Debugging-AI-Agents)
- Foundational papers cited: [MAST (`arXiv:2503.13657`)](https://arxiv.org/abs/2503.13657), [Who&When (`arXiv:2505.00212`)](https://arxiv.org/abs/2505.00212), [TRAIL (`arXiv:2505.08638`)](https://arxiv.org/abs/2505.08638), and [tau-bench (`arXiv:2406.12045`)](https://arxiv.org/abs/2406.12045)
- Telemetry standards and docs: [OpenTelemetry GenAI Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/), [Google ADK Docs](https://adk.dev/), and [Gemini API Thinking Guide](https://aistudio.google.com/docs/thinking)
- Agents CLI trace observability: [Agents CLI v1.17.0 Release Notes](https://github.com/google/agents-cli/releases/tag/v1.17.0), [Observability Guide](https://google.github.io/agents-cli/guide/observability/), [Debugging Guide](https://google.github.io/agents-cli/guide/debugging/), and [Bundled Skills Reference](https://google.github.io/agents-cli/reference/skills/)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
