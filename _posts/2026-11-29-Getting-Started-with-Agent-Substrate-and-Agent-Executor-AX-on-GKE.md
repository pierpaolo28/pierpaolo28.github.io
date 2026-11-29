---
title: "Getting Started with Agent Substrate and Agent Executor (AX) on GKE"
layout: post
permalink: blog/blog101/
categories: [Generative AI]
---

![Cover: Running stateful AI agents on GKE with Agent Substrate and AX, displaying live benchmark readings from an ephemeral GKE 1.37.2 cluster.](https://ppiconsulting.dev/assets/img/posts/blog101/cover.png)<br><em>Live walkthrough covering gVisor isolation, egress allowlists, suspend/resume latency, and Cloud Storage snapshots.</em>

<!--end_excerpt-->

## Introduction

Autonomous coding and tool-using agents break the stateless scheduling model built for Kubernetes microservices. Unlike a web server that handles steady traffic and drops state after each response, an agent keeps working files, shell history, and memory alive across long turns, runs untrusted generated code, and spends most of its wall time blocked on model tokens, external APIs, or human approval.

Why do standard pods struggle with that pattern? Giving every agent session a dedicated pod wastes CPU and memory whenever that session sits idle. Creating and deleting pods per turn moves Kubernetes scheduling, etcd writes, and image pulls directly into the request path, adding seconds of delay and discarding local disk state. Plain Linux containers also share the host kernel, leaving a thin boundary if a prompt-injected agent runs arbitrary shell commands and inspects environment variables for secrets.

Two open-source projects from Google tackle separate layers of this problem. Agent Substrate ([github.com/agent-substrate/substrate](https://github.com/agent-substrate/substrate), Apache 2.0, CNCF Sandbox, v1.x) is the framework-agnostic Kubernetes compute runtime handling sandboxed actors, warm worker pools, state snapshotting, cryptographic identity, and egress credential injection. AX, short for Agent Executor ([github.com/google/ax](https://github.com/google/ax), Apache 2.0, [agentexecutor.io](https://agentexecutor.io)), adds a declarative orchestration layer (ax.io/v1alpha1) built around four Kubernetes-style YAML resources: Workspace, Task, Gateway, and Model.

> **Terminology note:** AX here means google/ax (Agent Executor), not the "Agent Experience" design term or LangChain's older *AgentExecutor* class.

Below, we deploy Agent Substrate v1.0.0 (using pre-built ghcr.io images and gVisor isolation) alongside AX v0.4.0-rc.2 on a fresh Google Kubernetes Engine (GKE) 1.37.2 cluster in europe-west2-a. We verify digest pinning, workspace pre-warming, allowlisted versus default-deny egress, four suspend/resume cycles, Cloud Storage snapshot footprint, and teardown. All the companion YAML manifests used throughout this walkthrough are available on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX). Command output comes from our live run, with project IDs and bucket names swapped for generic placeholders (example-gcp-project and snapshot-substrate-example-gcp-project), and wide tables, long paths, and describe blocks trimmed for width.

## Layer 1: How Agent Substrate decouples state from compute

Agent Substrate separates long-lived logical agent instances (actors) from a smaller pool of standby Kubernetes pods (workers). Instead of asking kubelet and the Kubernetes scheduler to create a pod when a wakeup request arrives, ate-controller reconciles declarative WorkerPool (ate.dev/v1) and SandboxConfig custom resources ahead of time so warm sandbox pods sit ready on worker nodes. Dynamic, high-frequency state (Actor, Worker, ActorAssignment) lives in PostgreSQL behind a dedicated gRPC API server (ate-api-server), avoiding etcd write saturation. ActorTemplate definitions are also managed through the Substrate gRPC API via `kubectl-ate` rather than as Kubernetes objects.

The [upstream documentation](https://ate.dev) reports up to 10x higher density than standard containers, resume times under 500ms, and more than 500 activations per second. Its included counter demo packs roughly 250 stateful actors across 8 worker pods (described upstream as 10x to 30x oversubscription). Its longer-term design targets are 100ms p95 activation latency, 1 billion total active and idle actors per cluster, and 1,000 wakeups per second.

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/01_pod_vs_actor_architecture.png" alt="Architecture diagram comparing traditional Pod-per-agent deployments against Agent Substrate&#x27;s Actor and WorkerPool multiplexing across three isolated GKE node pools and Cloud Storage delta snapshots." /><figcaption><em>Figure 1: Pod-per-agent scheduling compared with Agent Substrate's Actor and WorkerPool multiplexing across isolated GKE node pools.</em></figcaption></figure>

Agent Substrate keeps its security boundaries outside the untrusted workload by default. Plain Linux containers are disallowed: every actor runs inside either gVisor (runsc, user-space syscall interception) or a Cloud Hypervisor microVM (via Kata, requiring nested virtualization on supported machine types such as n2 or c3, not e2). Each active actor gets a short-lived SPIFFE X.509 certificate, and the egress gateway can mint per-actor ES256 JWTs scoped to the actor and its atespace (Substrate's namespace boundary). The API server (ate-api-server) authenticates callers over mTLS and OIDC and checks every RPC per atespace against an embedded OpenFGA model.

Credentials and network access stay locked down the same way. Actors never hold API keys, cloud tokens, or identity certs inside the sandbox; atenet-egress intercepts approved outbound HTTPS traffic outside the boundary and injects real headers from a registered credential provider (default-deny Kubernetes Secrets via k8s-credential-provider out of the box). Inbound traffic enters only through Envoy TLS ingress (atenet-router) for clients whose pod certificate SPIFFE ID is explicitly allowlisted, with no lateral actor-to-actor traffic and no control-plane access from worker pods. Even in-cluster callers reaching `api.ate-system.svc:443` must sit in a namespace labeled `ate.dev/api-access=true`.

From Substrate v0.6.0 onward, atelet (the node-level DaemonSet handling checkpoints and local cache) also drops project-wide and bucket-wide storage roles; ate-api-server mints scoped per-actor snapshot credentials via the dedicated ate-snapshot-transfer Google service account.

Suspending idle pods saves CPU and memory at the cost of moving snapshot state (per the [upstream repository docs](https://github.com/agent-substrate/substrate)). Local snapshot copies kept by atelet avoid an object-store round trip when an actor wakes on the same node, while durable checkpoints stream to Cloud Storage.

High-density nodes also hit Linux kernel limits. Upstream single-node benchmarks on c3-standard-192-metal (see [agent-substrate/substrate](https://github.com/agent-substrate/substrate)) showed default Container-Optimized OS sysctls (ARP neighbor table and inotify limits) running out at around 800 to 1,000 live sandboxes per node. The setup-gcp tool automatically raises those sysctls on new substrate-node-pool nodes, which sustained 1,500 concurrent sandboxes per node in upstream testing.

## Layer 2: Declarative agent resources with AX (google/ax)

Agent Substrate runs any standard OCI container image, whether it wraps ADK, LangChain, coding CLIs, or MCP servers. If you want reusable git-repo setup, egress rules, model definitions, and a simpler CLI, you add an orchestration layer on top.

AX is Google's open-source orchestrator for Substrate. We tested v0.4.0-rc.2 on November 28, 2026; the latest stable tag is v0.3.1, and the README warns that breaking changes remain likely before 1.0. AX defines four ax.io/v1alpha1 resources applied with a kubectl-style CLI over gRPC:

- **Workspace:** Immutable environment spec declaring a digest-pinned image profile, shallow-cloned git repos, inline files (such as `AGENTS.md`), skill registries, deterministic setup shell commands, and MCP server metadata. When applied, ax-server spawns a temporary setup actor, runs `spec.setup` in `/workspace`, checkpoints it into a tagged snapshot, and deletes the setup actor. Tasks binding that workspace at `/workspace` and omitting their own `spec.profile` start directly from the warm snapshot without re-running setup.
- **Task:** The isolated execution unit mapping one-to-one to a Substrate actor. New tasks always start in the Suspended phase until resumed with `ax resume task <name>`. Sizing accepts `limits` only (defaulting to 1 CPU and 512Mi memory); `requests` is rejected. Setting `debug: true` enables `ax ssh`.
- **Gateway:** An explicit outbound allowlist copied onto the task at creation time, so editing a Gateway later never mutates running tasks. It supports HTTP, HTTPS (intercepted outside the sandbox for secret-header injection), and TLS passthrough (`tlsPassthrough`, with explicit ports). `ax apply` rejects bare `*` wildcards, raw IP addresses, localhost, cleartext header injection, and wildcard-host header injection. A task without a Gateway has no external network access.
- **Model:** Centralizes LLM provider settings and secret references (`spec.secretKey`) so keys stay out of plain-text task specs (`spec.config` is stored in plain text and visible in `ax describe`).

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/02_ax_primitives_boundary.png" alt="Diagram of the four AX v1alpha1 resources showing Workspace pre-warming, Task sizing, Model config, and Gateway egress enforcement sitting outside the gVisor sandbox boundary." /><figcaption><em>Figure 2: The four AX v1alpha1 resources and the egress trust boundary outside the gVisor sandbox.</em></figcaption></figure>

## Prerequisites and live GKE bootstrap

The deployment pairs [ai-on-gke/substrate-gke](https://github.com/ai-on-gke/substrate-gke) (the official GKE packaging repository containing `tools/setup-gcp` and `teardown.sh`) with [agent-substrate/substrate](https://github.com/agent-substrate/substrate) checked out at v1.0.0 (commit b34fbee). Patch release v1.0.1 shipped on November 20, 2026, while both substrate-gke's pinned default and AX's `examples/workerpool.yaml` digest target v1.0.0. Matching those manifests with pre-built `ghcr.io/agent-substrate/substrate:v1.0.0` images saves building control-plane containers from source.

You need Go 1.27+ (tested on go1.27.4), gcloud with valid Application Default Credentials (`gcloud auth application-default login`), kubectl, gke-gcloud-auth-plugin, and a billed Google Cloud project. To start, we clone both repositories and install the `kubectl-ate` and `ax` CLIs:

```bash
git clone --depth 1 https://github.com/ai-on-gke/substrate-gke.git
git clone --depth 1 --branch v1.0.0 https://github.com/agent-substrate/substrate.git substrate-v1.0.0

# Build the kubectl-ate plugin matching v1.0.0
(cd substrate-v1.0.0 && GOBIN="$HOME/.local/bin" go install ./cmd/kubectl-ate)

# Inspect install.sh first if preferred, then install AX CLI (SHA-256 verified)
curl -fsSL https://raw.githubusercontent.com/google/ax/main/install.sh | AX_VERSION=v0.4.0-rc.2 sh
export PATH="$HOME/.ax/bin:$HOME/.local/bin:$PATH"
ax version
```

Running `ax version` returned `ax version v0.4.0-rc.2 (API v1alpha1)`.

Next, we export the environment variables shared by setup-gcp, ate-setup, and `teardown.sh`. Keep `BUCKET_NAME` at 56 characters or fewer because setup-gcp creates `${BUCKET_NAME}-assets` beside it. Setting `CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False` prevents SSL upload errors on workstations behind corporate SSL proxies or Google Cloud Context-Aware Access.

```bash
export PROJECT_ID="example-gcp-project"
export PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
export GCE_REGION="europe-west2"
export CLUSTER_LOCATION="europe-west2-a"
export NETWORK="default"
export SUBNETWORK="default"
export CLUSTER_NAME="substrate-blog-demo"
export CLUSTER_VERSION="1.37"
export RELEASE_CHANNEL="rapid"
export NODE_POOL_NAME="substrate-node-pool"
export NODE_MACHINE_TYPE="c3-standard-4"
export ENABLE_NESTED_VIRTUALIZATION="false"   # set true for microVM workers
export SEPARATE_SYSTEM_NODES="true"
export BUCKET_NAME="snapshot-substrate-example-gcp-project"
export SNAPSHOT_LOCATION="gs://${BUCKET_NAME}/"
export SNAPSHOT_TRANSFER_GSA_NAME="ate-snapshot-transfer"
export NODE_GSA_NAME="ate-gke-node"
export CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED="False"
```

At this point, we are ready to run the 9-step idempotent bootstrap from substrate-gke. GKE 1.37+ is required on both the control plane and every node pool so ClusterTrustBundle and PodCertificateRequest are served under certificates.k8s.io/v1:

```bash
cd substrate-gke
go -C tools/setup-gcp run . bootstrap
```

In our run, the bootstrap completed all 9 steps in 400.6 seconds (about 6.7 minutes). It enabled 12 APIs, provisioned a GKE 1.37 cluster with a DNS-only control-plane endpoint, and created both GCS buckets. It also set up the least-privilege ate-gke-node and ate-snapshot-transfer service accounts with Workload Identity bindings and installed three Cloud Monitoring dashboards (Substrate gRPC Server, Substrate Routing & E2E Latency, and Substrate Snapshot Size & QPS).

### Gotcha: DNS-endpoint clusters and gcloud ADC config

When we fetched cluster credentials with `gcloud container clusters get-credentials`, it failed right away:

```text
ERROR: (gcloud.container.clusters.get-credentials) Only one of --dns-endpoint or USE_APPLICATION_DEFAULT_CREDENTIALS should be set at a time.
```

Because setup-gcp creates a DNS-only control-plane endpoint, any workstation with `container/use_application_default_credentials = true` in `~/.config/gcloud` hits that conflict. We can override it inline without modifying the global profile:

```bash
export CLOUDSDK_CONTAINER_USE_APPLICATION_DEFAULT_CREDENTIALS=false
gcloud container clusters get-credentials "${CLUSTER_NAME}" \
  --location "${CLUSTER_LOCATION}" --project "${PROJECT_ID}"

gcloud container node-pools list \
  --cluster "${CLUSTER_NAME}" --location "${CLUSTER_LOCATION}" --project "${PROJECT_ID}" \
  --format="table(name,config.machineType,version,initialNodeCount,status,management.autoUpgrade)"
```

```text
NAME                 MACHINE_TYPE   NODE_VERSION        INITIAL_NODE_COUNT  STATUS   AUTO_UPGRADE
substrate-node-pool  c3-standard-4  1.37.2-gke.1606000  2                   RUNNING  True
ate-postgres         e2-standard-4  1.37.2-gke.1606000  1                   RUNNING  True
ate-system-infra     e2-standard-4  1.37.2-gke.1606000  1                   RUNNING  True
```

> **Production note:** AUTO_UPGRADE defaults to True. As warned in the setup-gcp README, when a worker pod receives SIGTERM during a node upgrade or preemption, the control plane gives awake actors 30 minutes to suspend; any actor still awake moves to terminal `ACTOR_STATE_CRASHED` with no built-in recovery command. On a production cluster, skip Spot or preemptible VMs and turn off auto-upgrade on the worker pool right after bootstrap:

```bash
gcloud container node-pools update substrate-node-pool \
  --cluster "${CLUSTER_NAME}" --location "${CLUSTER_LOCATION}" \
  --project "${PROJECT_ID}" \
  --no-enable-autoupgrade
```

## Deploying Agent Substrate v1.0.0 and a gVisor WorkerPool

Once the cluster is ready, we move into the `substrate-v1.0.0` checkout and deploy the control plane using pre-built release images and `--sandbox-classes=gvisor` (skipping the optional microVM asset download). Setting `ATE_INSTALL_CORDON_SYSTEM_INFRA_COMPONENTS=true` pins Substrate's system pods and bundled PostgreSQL onto their dedicated tainted node pools so a workload escaping a sandbox on a worker node does not land on the same host as the control plane:

```bash
cd ../substrate-v1.0.0
export ATE_INSTALL_CORDON_SYSTEM_INFRA_COMPONENTS=true

go run ./cmd/ate-setup deploy ate-system \
  --credential-provider='{"name":"k8s.io"}' \
  --ingress-allowed-spiffe-ids=spiffe://cluster.local/ns/ax-system/sa/ax-server,spiffe://cluster.local/ns/ate-system/sa/atenet-client \
  --sandbox-classes=gvisor \
  --image-repo ghcr.io/agent-substrate/substrate \
  --image-tag v1.0.0
```

That finished in 96.6 seconds and saved the install config under `~/.cache/ate-setup/installs/`. Watch the stderr warning during install: by default ate-system:ate-client is registered as a bootstrap owner so demos work without extra plumbing. On any shared or production cluster, pass `--ateapi-authz-bootstrap-owners` scoped to your operators' own principals.

Next, we can check pod placement across the three node pools:

```bash
kubectl get pods -n ate-system -o wide
```

```text
NAME                                       READY   STATUS    NODE
ate-api-server-57ff8cb4d9-jztqm            2/2     Running   gke-...-ate-system-infra-...-d7sx
ate-api-server-57ff8cb4d9-qcz86            2/2     Running   gke-...-ate-system-infra-...-d7sx
ate-controller-54b9bd948b-hmd75            1/1     Running   gke-...-ate-system-infra-...-d7sx
ate-idp-server-865cbb8779-4nvsx            1/1     Running   gke-...-ate-system-infra-...-d7sx
ate-idp-server-865cbb8779-hwz2k            1/1     Running   gke-...-ate-system-infra-...-d7sx
atelet-njvgl                               2/2     Running   gke-...-substrate-node-p-...-6wdq
atelet-tzhpq                               2/2     Running   gke-...-substrate-node-p-...-w3h1
atenet-egress-7bf8cd9f88-h5q72             3/3     Running   gke-...-ate-system-infra-...-d7sx
atenet-router-686dd7df9d-ffc52             2/2     Running   gke-...-ate-system-infra-...-d7sx
k8s-credential-provider-76d64bf4c7-fwqfz   1/1     Running   gke-...-ate-system-infra-...-d7sx
postgres-0                                 2/2     Running   gke-...-ate-postgres-...-6vg7
```

Extra columns are trimmed for width; every pod had 0 restarts, and `kubectl get sandboxconfigs` reported gvisor-default (class gvisor, version v7).

Neither setup-gcp nor ate-setup creates a WorkerPool automatically; skipping this step causes the first `ax resume` to fail with `ResourceExhausted: no free workers available`. Here we apply a two-replica gVisor pool pinned to the published v1.0.0 worker digest (`workerpool.yaml` from google/ax/examples):

<script src="https://gist.github.com/pierpaolo28/573d6c8232c525d40abda60dcea84cc2.js"></script>

```bash
kubectl apply -f workerpool.yaml
kubectl get workerpools -A
kubectl ate get workers
```

Both worker pods came up 1/1 Running in 16 seconds across the two c3-standard-4 nodes:

```text
NAMESPACE   NAME      DESIRED   REPLICAS   READY   SANDBOXCONFIG    RESOLVED   AGE
default     ax-pool   2         2          2       gvisor-default   True       17s

NAME                                   POOL      STATE                 ACTORS   CPU(MILLICORES)   MEMORY    POD                                AGE
fcc5e272-175e-4b6d-a26d-79348d4f8914   ax-pool   WORKER_STATE_ACTIVE   0/1000   0/1000            0/960Mi   default/ax-pool-78f6c76d79-qjlt2   17s
cd92ebff-90e9-4ad5-bfd2-2e4cfbd52bf5   ax-pool   WORKER_STATE_ACTIVE   0/1000   0/1000            0/960Mi   default/ax-pool-78f6c76d79-twzh6   18s
```

Each worker pod advertises 1,000 actor slots and 960Mi schedulable memory (below the 1Gi pod limit to leave headroom for worker runtime overhead).

## Installing AX and running a live stateful task

Installing AX on the active Kubernetes context takes a single command:

```bash
ax install
```

```text
==> Configuring Agent Substrate permissions for ax-system/ax-server...
==> Registered system:serviceaccount:ax-system:ax-server in ate-api-server --authz-bootstrap-owners; waiting for rollout...
==> Updated k8s-credential-provider-namespace-policy for namespace "ax-system"; restarting k8s-credential-provider...
==> Deploying ax-postgres in namespace "ax-system"...
==> Deploying ax-server (ghcr.io/google/ax/ax-server:v0.4.0-rc.2@sha256:0f2e31a9c6e143df613dd7cb03460b8ea48169305268022f92a96503894aefbd)...
==> AX is ready in namespace "ax-system".
```

Installation finished in 72.6 seconds. Both ax-postgres-0 and ax-server reached 1/1 Running in the ax-system namespace, and ax automatically sets up a background loopback tunnel per kube context (`ax ctx` prints the active cluster).

### Checking that mutable tags are rejected

Before deploying the full manifest, we submitted a Task referencing a tag-only image (`ghcr.io/google/ax/ax-runner:v0.4.0-rc.2`) without a digest. Substrate rejected it in 1.1 seconds:

```text
Error: applying document 1: rpc error: code = Internal desc = provisioning task on substrate: ensuring actor template: creating actor template default/ax-d00c168ad583dfd8: rpc error: code = InvalidArgument desc = actor_template.containers[0].image: Invalid value: "ghcr.io/google/ax/ax-runner:v0.4.0-rc.2": must be pinned by digest (changing the image invalidates snapshots)
```

Because snapshots capture deltas against a root image, letting a floating tag move underneath hibernated actors would silently corrupt restores. Always pin images with `@sha256:...`.

### Multi-resource manifest: Gateway, pre-warmed Workspace, and two Tasks

With digest pinning verified, save the following manifest as `ax_demo_manifest.yaml` (both `workerpool.yaml` and `ax_demo_manifest.yaml` are also in the [companion folder on my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX)). Document order matters because `ax apply` submits entries top to bottom, so declare Gateway and Workspace before the Task resources that reference them:

<script src="https://gist.github.com/pierpaolo28/0e9c0950791488ca512c67bbd7bbfafb.js"></script>

At this point, we can apply the manifest and check its initial status:

```bash
ax apply -f ax_demo_manifest.yaml
ax describe workspace tutorial-ws
ax get tasks
```

Running `ax apply` completed in 39.7 seconds (pulling the runner image, pre-warming the workspace, and uploading its snapshot):

```text
gateway.ax.io/docs-egress-gw created
workspace.ax.io/tutorial-ws created
task.ax.io/warm-task created
task.ax.io/isolated-task created
```

`ax describe workspace tutorial-ws` confirmed SnapshotReady:

```text
Conditions:
  TYPE           STATUS  REASON         MESSAGE
  SetupComplete  True    SetupComplete  Workspace setup completed
  SnapshotReady  True    SnapshotReady  Snapshot tag ws-338d64fe6d63cec5-126e9c58bf398a30-r1 ready
```

Both tasks start in Suspended without using worker capacity:

```text
NAME            ATESPACE   STATE       ACTOR           AGE
isolated-task   default    Suspended   isolated-task   0s
warm-task       default    Suspended   warm-task       0s
```

Now we resume warm-task, which omits `spec.profile` so it inherits the pre-warmed snapshot path:

```bash
ax resume task warm-task
ax describe task warm-task
```

First resume returned in 2.83 seconds (isolated-task, resumed without a pre-warmed workspace, took 4.91 seconds; this is a single-run reading across two different worker pods, so cold runner image pull time on the second node can also contribute to that gap):

```text
Name:         warm-task
Atespace:     default
State:        Running
Actor:        warm-task
Actor UID:    40ea0537-2091-418e-bd65-34d1b2d57bba
Template:     default/ax-b2f48a53c4da4de5
Workspace:    tutorial-ws  path=/workspace
Gateway:      docs-egress-gw
Conditions:
  TYPE            STATUS  REASON         MESSAGE
  WorkspaceReady  True    SetupComplete  Workspace seeded from snapshot tag ws-338d64fe6d63cec5-126e9c58bf398a30-r1
  Ready           True    TaskRunning    Task is running and its workspace is ready
```

## Testing egress isolation, suspend/resume latency, and snapshot size

Inside warm-task (bound to docs-egress-gw, allowing only example.com), we can test outbound HTTPS against both an allowed host and a blocked host:

```bash
ax ssh warm-task -- sh -c "
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' --max-time 10 https://example.com
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' --max-time 10 https://httpbin.org/get || echo BLOCKED
"
```

```text
HTTP 200
curl: (6) Could not resolve host: httpbin.org
HTTP 000
BLOCKED
```

To confirm the default-deny path, we resume isolated-task (no Gateway) and run the same check against example.com:

```bash
ax resume task isolated-task
ax ssh isolated-task -- sh -c \
  "curl -sS -o /dev/null -w 'HTTP %{http_code}\n' --max-time 8 https://example.com 2>&1; echo exit=\$?"
```

Even example.com fails closed at DNS:

```text
curl: (6) Could not resolve host: example.com
HTTP 000
exit=6
```

Next, we wrote `turn=1 host=actor` to `/workspace/state.log` and ran the first suspend/resume cycle on warm-task. Between cycle 1 and cycle 2, we verified `state.log` and created a second file (`/workspace/post_resume.txt`), then ran cycles 2 through 4 and checked both files again after cycle 4. Every file came back intact.

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/03_live_timings.png" alt="Inline measured latency chart comparing first resume times (warm-task 2.83s vs isolated-task 4.91s) and four consecutive ax suspend and ax resume CLI wall-clock cycles on GKE 1.37.2." /><figcaption><em>Figure 3: Measured first-resume times and four consecutive ax suspend / ax resume CLI wall-clock cycles on GKE 1.37.2.</em></figcaption></figure>

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/table_01_testing_egress_isolation_suspend_resume_.png" alt="Table: Cycle, ax suspend CLI wall time, ax resume CLI wall time (5 rows)." /></figure>

Our 2.73s mean `ax resume` CLI wall time is much higher than Substrate's under-500ms actor-restore benchmark. End-to-end `ax resume` times include the client RPC round trip through the background tunnel to GKE, Substrate actor scheduling and restore, waiting for ax-runner guest services to pass `/readyz`, and status reconciliation back to the CLI. All four resumes stayed clustered between 2.7s and 2.8s, while `ax suspend` spanned 0.2s to 3.1s (exact readings in the table above), reflecting snapshot flush and object-store upload variance across the small four-cycle sample.

### Two pre-release quirks on v0.4.0-rc.2

1. **Snapshot file ownership flips to 1000:1000 across suspend/resume.** Non-interactive `ax ssh` runs as `uid=0(root)`, so creating `/workspace/post_resume.txt` after cycle 1 wrote `-rw-r--r-- 1 root root`. After cycles 2 through 4, both `state.log` and `post_resume.txt` remained intact but came back owned by 1000:1000 (`-rw-r--r-- 1 1000 1000`). Inside this restricted gVisor sandbox, uid 0 did not override file-owner write permissions on the restored 0644 file, so appending to `state.log` failed with `sh: 1: cannot create /workspace/state.log: Permission denied`; reading existing files and creating new files inside `drwxrwxrwx /workspace` both worked. On v0.4.0-rc.2, run your agent process as uid 1000 or write new revisioned files rather than appending in place.
2. **Slow one-shot SSH calls over a remote tunnel.** Even though `ax get tasks` returned in under 0.1s and `ax resume` took 2.7s, one-shot `ax ssh <task> -- sh -c ...` calls took 21s to 80s end to end over the remote GKE tunnel. Waiting up to 80 seconds per command makes interactive shell scripting painful, so route automated turns through direct runner commands or the atenet router instead.

Between those two quirks and AX's pre-1.0 warning about breaking changes, Substrate v1.0.0 feels much closer to stable infrastructure than AX v0.4.0-rc.2 right now. Pin both digests and test upgrades on a staging cluster before moving real traffic onto AX.

### Inspecting the Substrate layer and Cloud Storage snapshots

Listing active actors and workers with `kubectl ate` shows the one-to-one mapping between AX tasks and Substrate actors:

```bash
kubectl ate get actors -a default
kubectl ate get workers
```

```text
ATESPACE   NAME            TEMPLATE                      STATE                 WORKER POD                         VERSION   AGE
default    isolated-task   default/ax-297068ca5b549f5a   ACTOR_STATE_RUNNING   default/ax-pool-78f6c76d79-qjlt2   3         7m22s
default    warm-task       default/ax-b2f48a53c4da4de5   ACTOR_STATE_RUNNING   default/ax-pool-78f6c76d79-twzh6   20        7m22s

NAME                                   POOL      STATE                 ACTORS   CPU(MILLICORES)   MEMORY        POD
fcc5e272-175e-4b6d-a26d-79348d4f8914   ax-pool   WORKER_STATE_ACTIVE   1/1000   500/1000          512Mi/960Mi   default/ax-pool-78f6c76d79-qjlt2
cd92ebff-90e9-4ad5-bfd2-2e4cfbd52bf5   ax-pool   WORKER_STATE_ACTIVE   1/1000   1000/1000         512Mi/960Mi   default/ax-pool-78f6c76d79-twzh6
```

Here warm-task reached version 20 across our suspend/resume cycles, and both worker rows reflect the declared CPU and memory limits for isolated-task and warm-task.

Finally, we can inspect the Cloud Storage bucket to see the size of the delta-compressed ROOTFS snapshots (`gcloud storage du` expects `--readable-sizes`, not `-lh`):

```bash
gcloud storage du --readable-sizes --summarize "gs://${BUCKET_NAME}"
gcloud storage ls -l --readable-sizes "gs://${BUCKET_NAME}/**" | head -n 9
```

```text
7.79kiB      gs://snapshot-substrate-example-gcp-project

   109.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../fs/fscheckpoint.pb.zstd
   345.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../fs/multitar.img.zstd
   269.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../fs/pages.img.zstd
    96.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../fs/pages_meta.img.zstd
   663.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../manifest.json
   101.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../rootfs/fscheckpoint.pb.zstd
   740.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../rootfs/multitar.img.zstd
   618.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../rootfs/pages.img.zstd
    96.00B  2026-11-28T21:41:51Z  gs://.../actors/40ea0537-.../snapshots/74b0ce1e-.../rootfs/pages_meta.img.zstd
```

Across one live actor checkpoint and three tagged snapshots stored under `tags/` during the `ax apply` pre-warm and task-setup steps (36 objects total: 32 `.zstd` delta files and 4 uncompressed `manifest.json` metadata files), total Cloud Storage usage was 7,975 bytes (7.79 KiB). AX snapshots default to ROOTFS mode, which persists filesystem diffs against the pinned base image rather than live process RAM, so full memory/VM checkpoints would be far larger. Even for disk diffs, real repositories with compiled caches, `node_modules`, or local datasets produce much larger objects than a few text files, so measure against an actual working tree before estimating bucket spend.

## Choosing the right runtime on Google Cloud

Standing up three GKE node pools and a snapshot bucket only pays off once you manage fleets of stateful, mostly idle sandboxes; stateless request/response agents are far simpler elsewhere:

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/table_02_choosing_the_right_runtime_on_google_clo.png" alt="Table: Runtime option, Isolation boundary, Idle state cost, Best fit (5 rows)." /></figure>

If you prefer developing locally before moving to GKE, `ax local start` boots a local Kind cluster with Substrate and AX, `ax studio` opens a browser UI on 127.0.0.1:8080, and `ax promote task <name> --to <remote-context>` copies the task manifest and bindings to your GKE context without copying sandbox state or Gateway Secrets.

## Tearing down the cluster

Leaving four nodes running (two c3-standard-4 and two e2-standard-4) keeps incurring GKE charges. Once you finish experimenting, return to the parent directory containing `substrate-gke`, stop the local AX tunnel, and run the teardown script (`--cluster-scoped` keeps shared dashboards and service accounts if other Substrate clusters share the project; `--all` removes everything):

```bash
cd ..
ax tunnel stop

# NO_DEV_ENV=1 skips sourcing any local .ate-dev-env.sh so exported vars stay in effect
NO_DEV_ENV=1 ./substrate-gke/tools/setup-gcp/teardown.sh --all
```

Once teardown finishes, confirm nothing billable remains:

```bash
gcloud container clusters list --project="${PROJECT_ID}"
gcloud storage ls "gs://${BUCKET_NAME}" "gs://${BUCKET_NAME}-assets"
gcloud iam service-accounts list --project="${PROJECT_ID}" --filter="email:ate-*"
```

In our run, `teardown.sh --all` finished in about 11 minutes (661.9 seconds), and the checks above confirmed no remaining clusters, snapshot buckets, or `ate-*` service accounts. To remove only AX while keeping GKE and Substrate, run `ax uninstall` (which retains the ax-postgres PVC and Secret by default). To drop only the Substrate control plane, run `go run ./cmd/ate-setup delete ate-system` from your `substrate-v1.0.0` checkout.

## Get started

- **Companion manifests:** [pierpaolo28/Artificial-Intelligence-Projects (Google AI tools/Agent-Substrate-and-AX)](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX) containing `workerpool.yaml` and `ax_demo_manifest.yaml`
- **Agent Substrate repository & docs:** [github.com/agent-substrate/substrate](https://github.com/agent-substrate/substrate) and [ate.dev](https://ate.dev)
- **GKE installer & manual scripts:** [github.com/ai-on-gke/substrate-gke](https://github.com/ai-on-gke/substrate-gke) and the [GKE installation guide](https://docs.cloud.google.com/kubernetes-engine/ai-ml/install-overview-substrate)
- **AX (Agent Executor) repository & docs:** [github.com/google/ax](https://github.com/google/ax), [agentexecutor.io](https://agentexecutor.io), [github.com/agentexecutor/images](https://github.com/agentexecutor/images), and [github.com/agentexecutor/studio](https://github.com/agentexecutor/studio)
- **Google Cloud announcement:** [Agent Executor on Google Cloud Blog](https://cloud.google.com/blog/products/ai-machine-learning/agent-executor-googles-distributed-agent-runtime)
- **Upstream Kubernetes SIGs effort:** [github.com/kubernetes-sigs/agent-sandbox](https://github.com/kubernetes-sigs/agent-sandbox)

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
