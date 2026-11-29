---
title: "Getting Started with Agent Substrate and Agent Executor (AX) on GKE"
layout: post
permalink: blog/blog101/
categories: [Generative AI]
---

![Cover visual summarizing the layered Agent Substrate v1.0.0 and AX v0.4.0-rc.2 stack on GKE 1.37.2 with live latency and snapshot readings from the Flask 3.1.3 walkthrough.](https://ppiconsulting.dev/assets/img/posts/blog101/cover.png)<br><em>Live walkthrough covering a pre-warmed Flask 3.1.3 workspace, secret-header injection outside gVisor, snapshot fan-out, and Cloud Storage sizing.</em>

<!--end_excerpt-->

## Introduction

Running autonomous coding agents on Kubernetes feels very different from running stateless web services. A typical microservice handles steady requests and drops local state after every response. A coding agent keeps repositories, installed packages, test outputs, and shell history alive across multiple turns, runs untrusted generated code, and spends most of its time waiting on model responses, external APIs, or human approval.

Standard Kubernetes pods struggle with that pattern in three ways. Giving every agent session its own dedicated pod wastes CPU and memory whenever the session sits idle. Creating and deleting pods per turn pushes scheduling, etcd writes, image pulls, and dependency installs back into the request path. Plain Linux containers also share the host kernel, leaving a thin boundary if a prompt-injected agent runs arbitrary shell commands or inspects environment variables for API keys.

Two open-source projects from Google split that problem into separate layers. Agent Substrate ([github.com/agent-substrate/substrate](https://github.com/agent-substrate/substrate), Apache 2.0, CNCF Sandbox) is a framework-agnostic Kubernetes compute runtime providing sandboxed actors, warm worker pools, filesystem snapshots, cryptographic identity, and egress credential injection. AX, short for Agent Executor ([github.com/google/ax](https://github.com/google/ax), Apache 2.0, [agentexecutor.io](https://agentexecutor.io)), sits on top as a declarative orchestration layer (ax.io/v1alpha1) built around four Kubernetes-style resources: Workspace, Task, Gateway, and Model.

> **Terminology note:** AX here means google/ax (Agent Executor), not the "Agent Experience" design term or LangChain's older *AgentExecutor* class.

In this tutorial, we walk through the architecture of both layers and deploy a hands-on coding-agent setup on Google Kubernetes Engine (GKE). We pre-warm a shallow clone of pallets/flask (3.1.3) with its Python wheel dependencies once, inject a credential header outside gVisor without placing any secret inside the sandbox, and run four suspend/resume cycles on a multi-turn task. We then fan out a second air-gapped task from the same snapshot and measure the resulting Cloud Storage footprint. All of the companion YAML manifests are available on [my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX).

## Layer 1: How Agent Substrate decouples state from compute

Agent Substrate separates long-lived logical agent instances (actors) from a smaller pool of standby Kubernetes pods (workers). Instead of asking kubelet and the Kubernetes scheduler to create a pod when a wakeup arrives, ate-controller reconciles declarative WorkerPool (ate.dev/v1) and SandboxConfig resources ahead of time so warm sandbox pods stay ready on worker nodes.

Dynamic, high-frequency state (Actor, Worker, and ActorAssignment) lives in PostgreSQL behind a dedicated gRPC API server (ate-api-server), keeping high-churn updates off etcd. ActorTemplate definitions are also managed through the Substrate gRPC API via `kubectl-ate` rather than stored as native Kubernetes objects.

The [upstream documentation](https://ate.dev) reports up to 10x higher density than standard containers, core restore times under 500ms, and more than 500 activations per second. Its included counter demo packs roughly 250 stateful actors across 8 worker pods (described upstream as 10x to 30x oversubscription). Longer-term design targets include 100ms p95 activation latency, 1 billion total active and idle actors per cluster, and 1,000 wakeups per second.

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/01_pod_vs_actor_architecture.png" alt="Architecture diagram comparing traditional Pod-per-agent deployments against Agent Substrate&#x27;s Actor and WorkerPool multiplexing across three isolated GKE node pools and Cloud Storage snapshots totaling 16.47 MiB across 27 objects." /><figcaption><em>Figure 1: Pod-per-agent scheduling compared with Agent Substrate's Actor and WorkerPool multiplexing across isolated GKE node pools.</em></figcaption></figure>

Security boundaries stay outside the untrusted workload by default. Plain Linux containers are disallowed, so every actor runs inside either gVisor (runsc, user-space syscall interception) or a Cloud Hypervisor microVM via Kata (which needs nested virtualization on supported machine types such as n2 or c3, not e2). Each active actor receives a short-lived SPIFFE X.509 certificate, and the egress gateway can mint per-actor ES256 JWTs scoped to the actor and its atespace (Substrate's namespace boundary).

The API server (ate-api-server) authenticates callers over mTLS and OIDC and checks every RPC per atespace against an embedded OpenFGA model. Credentials and network access follow the same strict split. Actors never hold API keys, cloud tokens, or identity certificates inside the sandbox. Instead, atenet-egress intercepts approved outbound HTTPS traffic outside the boundary and injects live headers from a registered credential provider (default-deny Kubernetes Secrets via k8s-credential-provider out of the box).

Inbound traffic enters only through Envoy TLS ingress (atenet-router) for clients whose pod certificate SPIFFE ID is explicitly allowlisted. There is no lateral actor-to-actor traffic and no control-plane access from worker pods. Even in-cluster callers reaching `api.ate-system.svc:443` must sit in a namespace labeled `ate.dev/api-access=true`.

From Substrate v0.6.0 onward, atelet (the node-level DaemonSet handling checkpoints and local cache) drops project-wide and bucket-wide storage roles. Instead, ate-api-server mints scoped per-actor snapshot credentials through the dedicated ate-snapshot-transfer Google service account. Local snapshot copies kept by atelet avoid an object-store round trip when an actor wakes on the same node, while durable checkpoints stream to Cloud Storage.

High-density nodes can also hit Linux kernel limits. Upstream single-node benchmarks on c3-standard-192-metal (see [agent-substrate/substrate](https://github.com/agent-substrate/substrate)) showed default Container-Optimized OS sysctls (ARP neighbor table and inotify limits) filling up around 800 to 1,000 live sandboxes per node. The setup-gcp bootstrap tool automatically raises those sysctls on new substrate-node-pool nodes, which sustained 1,500 concurrent sandboxes per node in upstream testing.

## Layer 2: Declarative agent resources with AX (google/ax)

Agent Substrate can run any standard OCI container image, whether it wraps ADK, LangChain, coding CLIs, or MCP servers. Once we want reusable Git repository setup, declarative egress rules, centralized model definitions, and a simpler CLI, we add an orchestration layer on top.

AX is Google's open-source orchestrator for Substrate. In our live run on November 29, 2026, we tested v0.4.0-rc.2. The latest stable tag is v0.3.1, and the upstream README notes that breaking changes remain likely before 1.0. AX exposes four ax.io/v1alpha1 resources applied with a kubectl-style CLI over gRPC:

- **Workspace:** An immutable environment specification declaring a digest-pinned image profile, shallow-cloned Git repositories, inline files (such as `AGENTS.md`), skill registries, deterministic setup commands, and an optional setup-only Gateway. When applied, ax-server launches a temporary setup actor, runs `spec.setup` in `/workspace`, checkpoints it into a tagged snapshot, and removes the setup actor. Tasks binding that workspace at `/workspace` without setting their own `spec.profile` boot straight from the warm snapshot without repeating setup.
- **Task:** The isolated execution unit mapping one-to-one to a Substrate actor. New tasks always start in the Suspended phase until resumed with `ax resume task <name>`. Sizing accepts `limits` only (defaulting to 1 CPU and 512Mi memory), and `requests` is rejected. Setting `debug: true` enables `ax ssh`.
- **Gateway:** An explicit outbound allowlist copied onto the task at creation time, so editing a Gateway later never alters running tasks. It supports HTTP, HTTPS (terminated outside the sandbox for secret-header injection), and TLS passthrough (`tlsPassthrough`, with explicit ports). `ax apply` rejects bare `*` wildcards, raw IP addresses, localhost, cleartext header injection, and wildcard-host header injection. A task without a Gateway has no external network access.
- **Model:** A centralized LLM provider definition referencing Kubernetes Secrets (`spec.secretKey`) so keys stay out of plain-text task specs (`spec.config` is stored in plain text and visible in `ax describe`).

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/02_ax_primitives_boundary.png" alt="Diagram of the four AX v1alpha1 resources showing the immutable flask-dev-ws workspace, pr-agent task holding only a placeholder key, runtime-api-gw injecting x-api-key outside gVisor, blocked setup-only hosts, and air-gapped isolated-audit." /><figcaption><em>Figure 2: The four AX v1alpha1 resources and the live egress trust boundary outside the gVisor sandbox.</em></figcaption></figure>

## Prerequisites and live GKE bootstrap

Now that we have covered how Agent Substrate and AX fit together, we are ready to bring up a live cluster. In the walkthrough below, we deploy Agent Substrate v1.0.0 (commit b34fbee, using pre-built ghcr.io images and gVisor isolation) together with AX v0.4.0-rc.2 on a fresh GKE 1.37.2 cluster in europe-west2-a. All command outputs and timings come from our November 29, 2026 run, with generic placeholders swapped in for project and bucket names (example-gcp-project and snapshot-substrate-example-gcp-project) and wide tables trimmed for readability.

We pair [ai-on-gke/substrate-gke](https://github.com/ai-on-gke/substrate-gke) (the official GKE packaging repo providing `tools/setup-gcp` and `teardown.sh`) with [agent-substrate/substrate](https://github.com/agent-substrate/substrate) pinned at v1.0.0. Even though patch release v1.0.1 shipped on November 20, 2026, both substrate-gke's pinned default and AX's `examples/workerpool.yaml` digest target v1.0.0. Matching those manifests with pre-built `ghcr.io/agent-substrate/substrate:v1.0.0` images avoids compiling control-plane containers from source.

Before starting, confirm that you have Go 1.27+ (tested on go1.27.4), kubectl, gke-gcloud-auth-plugin, and a billed Google Cloud project. You also need both an active gcloud user session (`gcloud auth login`, required when disabling ADC for the DNS-endpoint cluster below) and Application Default Credentials (`gcloud auth application-default login`). First, we clone both repositories and install `kubectl-ate` and ax:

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

Next, we export the environment variables shared by setup-gcp, ate-setup, and `teardown.sh`. Keep `BUCKET_NAME` at 56 characters or fewer because setup-gcp also creates `${BUCKET_NAME}-assets` beside it. Exporting `CLOUDSDK_STORAGE_PARALLEL_COMPOSITE_UPLOAD_ENABLED=False` prevents SSL upload errors behind corporate proxies or Google Cloud Context-Aware Access.

```bash
export PROJECT_ID="example-gcp-project"
export PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"  # required by teardown.sh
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

At this point, we run the 9-step idempotent bootstrap from substrate-gke. GKE 1.37+ is required on both the control plane and every node pool so ClusterTrustBundle and PodCertificateRequest are served under certificates.k8s.io/v1:

```bash
cd substrate-gke
go -C tools/setup-gcp run . bootstrap
```

In our run, the bootstrap completed all 9 steps in 346.7 seconds (about 5.8 minutes). It enabled the required Google Cloud APIs, provisioned a GKE 1.37.2 cluster with a DNS-only control-plane endpoint, and created both Cloud Storage buckets. It also configured the least-privilege ate-gke-node and ate-snapshot-transfer service accounts with Workload Identity bindings and installed three Cloud Monitoring dashboards (Substrate gRPC Server, Substrate Routing & E2E Latency, and Substrate Snapshot Size & QPS).

### Handling DNS-endpoint clusters and gcloud ADC config

If your workstation profile sets `container/use_application_default_credentials = true` in `~/.config/gcloud`, running `gcloud container clusters get-credentials` directly against setup-gcp's DNS-only control-plane endpoint fails with:

```text
ERROR: (gcloud.container.clusters.get-credentials) Only one of --dns-endpoint or USE_APPLICATION_DEFAULT_CREDENTIALS should be set at a time.
```

We can override that setting inline without changing the global gcloud profile (relying on the active `gcloud auth login` session) and inspect our three node pools:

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
ate-system-infra     e2-standard-4  1.37.2-gke.1606000  1                   RUNNING  True
substrate-node-pool  c3-standard-4  1.37.2-gke.1606000  2                   RUNNING  True
ate-postgres         e2-standard-4  1.37.2-gke.1606000  1                   RUNNING  True
```

> **Production note:** AUTO_UPGRADE defaults to True. As described in the setup-gcp README, when a worker pod receives SIGTERM during a node upgrade or preemption, the control plane gives awake actors 30 minutes to suspend. Any actor still awake moves to terminal `ACTOR_STATE_CRASHED` with no built-in recovery command. On a production cluster, avoid Spot or preemptible VMs and disable auto-upgrade on the worker pool immediately after bootstrap:

```bash
gcloud container node-pools update substrate-node-pool \
  --cluster "${CLUSTER_NAME}" --location "${CLUSTER_LOCATION}" \
  --project "${PROJECT_ID}" \
  --no-enable-autoupgrade
```

## Deploying Agent Substrate v1.0.0 and a gVisor WorkerPool

Once the cluster is ready, we move into substrate-v1.0.0 and deploy the control plane using pre-built release images and `--sandbox-classes=gvisor` (skipping the optional microVM asset download). Setting `ATE_INSTALL_CORDON_SYSTEM_INFRA_COMPONENTS=true` pins Substrate's system pods and bundled PostgreSQL onto their dedicated tainted node pools so a sandbox breakout on a worker node does not share a host with the control plane:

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

That deployment finished in 84.7 seconds and recorded the install config under `~/.cache/ate-setup/installs/`. During install, watch the stderr note that ate-system:ate-client is registered as a default bootstrap owner so demos work without extra plumbing. On any shared or production cluster, pass `--ateapi-authz-bootstrap-owners` scoped strictly to your own operator principals.

We can now confirm pod placement across the three node pools:

```bash
kubectl get pods -n ate-system -o wide
```

```text
NAME                                       READY   STATUS    NODE
ate-api-server-57ff8cb4d9-b8hz4            2/2     Running   gke-...-ate-system-infra-...-zhr9
ate-api-server-57ff8cb4d9-lrtlk            2/2     Running   gke-...-ate-system-infra-...-zhr9
ate-controller-54b9bd948b-pmw9l            1/1     Running   gke-...-ate-system-infra-...-zhr9
ate-idp-server-865cbb8779-gjdfh            1/1     Running   gke-...-ate-system-infra-...-zhr9
ate-idp-server-865cbb8779-s8g8z            1/1     Running   gke-...-ate-system-infra-...-zhr9
atelet-q46f2                               2/2     Running   gke-...-substrate-node-p-...-s8sm
atelet-wps98                               2/2     Running   gke-...-substrate-node-p-...-nwbt
atenet-egress-7bf8cd9f88-vhbb4             3/3     Running   gke-...-ate-system-infra-...-zhr9
atenet-router-686dd7df9d-wd7nr             2/2     Running   gke-...-ate-system-infra-...-zhr9
k8s-credential-provider-76d64bf4c7-52d9k   1/1     Running   gke-...-ate-system-infra-...-zhr9
postgres-0                                 2/2     Running   gke-...-ate-postgres-...-rkp3
```

Every pod started with zero restarts (extra columns are trimmed above for width), and `kubectl get sandboxconfigs` reported gvisor-default (class gvisor, default v7).

Neither setup-gcp nor ate-setup creates a WorkerPool automatically. Skipping this step causes the first `ax resume` to fail with `ResourceExhausted: no free workers available`. Our Flask workspace needs 1 CPU and 1Gi memory per task, which exceeds the 960Mi left schedulable by the upstream 1Gi worker example. We therefore size a two-replica gVisor `workerpool.yaml` with 2 CPU and 2Gi limits per worker pod, pinned to the published v1.0.0 worker digest:

<script src="https://gist.github.com/pierpaolo28/573d6c8232c525d40abda60dcea84cc2.js"></script>

```bash
kubectl apply -f workerpool.yaml
kubectl get workerpools -A
kubectl ate get workers
```

Both worker pods reached 1/1 Running in 6.3 seconds across our two c3-standard-4 nodes:

```text
NAMESPACE   NAME      DESIRED   REPLICAS   READY   SANDBOXCONFIG    RESOLVED   AGE
default     ax-pool   2         2          2       gvisor-default   True       6s

NAME                                   POOL      STATE                 ACTORS   CPU(MILLICORES)   MEMORY     POD                               AGE
94a6f95b-7261-42d1-9c90-a8e0518f26aa   ax-pool   WORKER_STATE_ACTIVE   0/1000   0/2000            0/1984Mi   default/ax-pool-5c75b4b76-wvw5g   7s
4fee41e3-7697-4778-8c37-27c44e731d74   ax-pool   WORKER_STATE_ACTIVE   0/1000   0/2000            0/1984Mi   default/ax-pool-5c75b4b76-xj9dq   7s
```

Each worker advertises 1,000 actor slots, 2,000 millicores, and 1,984Mi of schedulable memory (reserving 64Mi below the 2Gi pod limit for worker runtime overhead).

## Installing AX and preparing the credential boundary

With the worker pool active, installing AX onto the current Kubernetes context takes one command:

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

Installation completed in 59.1 seconds (with intermediate rollout wait lines trimmed above). Both ax-postgres-0 and ax-server came up 1/1 Running in ax-system, and ax sets up a background loopback tunnel automatically per kube context (`ax ctx` lists the active cluster). Note that default `ax install` schedules ax-postgres-0 and ax-server onto substrate-node-pool rather than the tainted ate-system-infra or ate-postgres pools, so add tolerations and node selectors if you want strict node isolation for AX as well.

Checking the `k8s-credential-provider-namespace-policy` ConfigMap written by `ax install` shows a least-privilege default:

```yaml
policies:
  - atespace: default
    allowedNamespaces:
      - ax-system
      - default
    secretSelector:
      matchLabels:
        ax.io/credential: "true"
```

Rather than exposing every Secret in default, the credential provider only resolves Secrets carrying `ax.io/credential: "true"`. All other Kubernetes Secrets remain unreachable to tasks.

### Checking that mutable image tags are rejected

Before deploying our Flask workspace, we submitted a small test Task pointing to a tag-only image (`ghcr.io/google/ax/ax-runner:v0.4.0-rc.2`) without a digest. Substrate rejected it immediately (1.2 seconds on the first call while opening the tunnel, and 0.13 seconds once the tunnel was warm):

```text
Error: applying document 1: rpc error: code = Internal desc = provisioning task on substrate: ensuring actor template: creating actor template default/ax-d00c168ad583dfd8: rpc error: code = InvalidArgument desc = actor_template.containers[0].image: Invalid value: "ghcr.io/google/ax/ax-runner:v0.4.0-rc.2": must be pinned by digest (changing the image invalidates snapshots)
```

Because snapshots record deltas against a root image, allowing a floating tag to move underneath suspended actors would break restores. Always pin container references with `@sha256:...`.

### Creating a synthetic Kubernetes Secret for header injection

To test outbound secret-header injection without exposing a live provider API key, we create a non-sensitive Kubernetes Secret in default. We leave the `ax.io/credential` label off at first so we can verify default denial before enabling access:

```bash
kubectl create secret generic demo-api-creds -n default \
  --from-literal=api-key=ax-demo-injected-key-outside-gvisor \
  --dry-run=client -o yaml | kubectl apply -f -
```

In production, the exact same pattern injects live credentials into hosts like `generativelanguage.googleapis.com` (`x-goog-api-key`) or `api.github.com` (`Authorization` with `prefix: "Bearer "`). Here, allowlisting postman-echo.com in our test Gateway and sending requests to `https://postman-echo.com/headers` lets us verify the swapped header directly in the echoed response.

## Pre-warming a Flask 3.1.3 repository with two separate Gateways

A common production pattern for coding-agent fleets is splitting build-time and run-time network access. Setup needs GitHub and PyPI to clone the repository and install dependencies once, while running agents should never inherit open package-registry access or see raw API keys inside the container.

Save the five-document manifest below as `ax_demo_manifest.yaml` (both `workerpool.yaml` and `ax_demo_manifest.yaml` are in the [companion folder on my GitHub](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX)). Because `ax apply` submits documents top to bottom, declare both Gateways and the Workspace before the Tasks that bind them:

<script src="https://gist.github.com/pierpaolo28/0e9c0950791488ca512c67bbd7bbfafb.js"></script>

Notice two practical details about this manifest. First, neither pr-agent nor isolated-audit uses a `sleep infinity` loop because ax-runner stays alive as PID 1 and continues serving `ax ssh` even after `spec.commands` finishes. Second, our live run left pytest unpinned above (which installed pytest 9.2.0 and tripped an internal fixture change in Flask 3.1.3's `tests/conftest.py`, explained in the test section below). If you want Flask 3.1.3's upstream test suite to pass unmodified, pin `pytest==8.4.1` in the `pip install` line.

We also ran into a gVisor CPU sizing limit on our first attempt before settling on the manifest above. Creating a full virtualenv with `python3 -m venv /workspace/.venv` and editable `pip install -e /workspace/flask` hit the 5-minute `ax apply` deadline (300.2s elapsed, 296.5s of CPU time on the 1 vCPU limit). It stalled right after shallow-cloning Flask's 829 KB pack, before even contacting PyPI. Skipping ensurepip and bytecode compilation with wheel-only `pip install --target /workspace/.deps --no-compile --only-binary=:all:` let the full pre-warm finish in 269.0 seconds (about 4.5 minutes).

```bash
ax apply -f ax_demo_manifest.yaml
ax describe workspace flask-dev-ws
ax get tasks
```

```text
gateway.ax.io/setup-egress-gw unchanged
gateway.ax.io/runtime-api-gw unchanged
workspace.ax.io/flask-dev-ws created
task.ax.io/pr-agent created
task.ax.io/isolated-audit created
```

*(The two Gateways show unchanged because they carried over from the first timed-out apply.)*

`ax describe workspace flask-dev-ws` confirmed `Phase: Ready` and printed the snapshot tag that both tasks share:

```text
Conditions:
  TYPE           STATUS  REASON         MESSAGE
  SetupComplete  True    SetupComplete  Workspace setup completed
  SnapshotReady  True    SnapshotReady  Snapshot tag ws-781ddaca4a924772-b30f01869fc47659-r1 ready
```

Both tasks start in Suspended without consuming worker CPU or memory:

```text
NAME             ATESPACE   STATE       ACTOR            AGE
isolated-audit   default    Suspended   isolated-audit   0s
pr-agent         default    Suspended   pr-agent         0s
```

Now we resume pr-agent, which omits `spec.profile` so it boots straight from the pre-warmed snapshot:

```bash
ax resume task pr-agent
ax describe task pr-agent
```

Resuming the entire pre-warmed Flask 3.1.3 checkout and Python wheel tree took 3.23 seconds (about 83x faster than repeating the 269.0-second `ax apply` pre-warm):

```text
Name:         pr-agent
Atespace:     default
State:        Running
Actor:        pr-agent
Actor UID:    6587d476-a368-42f6-b281-ed825d83e81e
Template:     default/ax-aad2a57bcccc7a0a
Session ID:   pr-review-001
Workspace:    flask-dev-ws  path=/workspace
Gateway:      runtime-api-gw
Conditions:
  TYPE            STATUS  REASON         MESSAGE
  WorkspaceReady  True    SetupComplete  Workspace seeded from snapshot tag ws-781ddaca4a924772-b30f01869fc47659-r1
  Ready           True    TaskRunning    Task is running and its workspace is ready
```

## Proving secret-header injection and runtime egress isolation

Inside pr-agent, let us verify three boundaries directly:

1. No live secret enters the sandbox environment (`DEMO_API_KEY` stays "placeholder").
2. Setup-only hosts (pypi.org and github.com) are blocked at DNS at runtime.
3. Outbound `x-api-key` header injection fails closed with HTTP 403 until the Kubernetes Secret receives `ax.io/credential=true`, then swaps the placeholder outside gVisor.

First, checking the two setup-only hosts inside pr-agent confirms that setup-egress-gw never leaks past workspace setup:

```bash
ax ssh pr-agent -- sh -c '
  env | grep -iE "DEMO_API_KEY|PYTHONPATH|AX_" | sort
  curl -sS -o /dev/null -w "HTTP %{http_code}\n" --max-time 10 https://pypi.org/simple/ 2>&1; echo exit=$?
  curl -sS -o /dev/null -w "HTTP %{http_code}\n" --max-time 10 https://github.com 2>&1; echo exit=$?
'
```

```text
AX_METADATA_URL=http://127.0.0.1:8099
DEMO_API_KEY=placeholder
PYTHONPATH=/workspace/flask/src:/workspace/.deps
curl: (6) Could not resolve host: pypi.org
HTTP 000
exit=6
curl: (6) Could not resolve host: github.com
HTTP 000
exit=6
```

Next, we send an HTTPS request to `https://postman-echo.com/headers` using Python's standard-library urllib and pre-loading the projected `SSL_CERT_FILE` trust bundle (`/run/ate/egress-trust-bundle/trust-bundle.pem`, set automatically by ax-runner). We use Python urllib instead of curl here because curl inside our 1 vCPU gVisor sandbox hit Envoy's 1-second ClientHello listener timeout (covered under the caveats below), whereas loading the CA bundle before connecting succeeded on the first try. We also pass a custom `User-Agent` so Cloudflare does not block Python's default `Python-urllib` header:

```bash
ax ssh pr-agent -- python3 -c '
import os, ssl, urllib.error, urllib.request
ctx = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE"))
hdrs = {"User-Agent": "substrate-demo/1.0", "Accept": "application/json",
        "x-api-key": os.environ["DEMO_API_KEY"]}
req = urllib.request.Request("https://postman-echo.com/headers", headers=hdrs)
try:
    with urllib.request.urlopen(req, context=ctx, timeout=15) as r:
        srv = r.headers.get("server")
        print(f"HTTP {r.status} server={srv!r}")
        print(r.read().decode().strip())
except urllib.error.HTTPError as e:
    srv = e.headers.get("server")
    print(f"HTTP {e.code} server={srv!r} body={e.read().decode()!r}")
'
```

With demo-api-creds still unlabeled, atenet-egress returns HTTP 403 in 19ms without contacting the upstream host:

```text
HTTP 403 server='envoy' body='egress denied'
```

Checking `kubectl -n ate-system logs deployment/atenet-egress -c ext-proc | grep -v "Checking health"` filters out the per-second health-check lines and shows the exact policy denial (key fields excerpted from the JSON log entry):

```json
{
  "level": "ERROR",
  "msg": "egress denied: credential fetch failed",
  "host": "postman-echo.com",
  "uri": "ate-secret://k8s.io/default/default/demo-api-creds/api-key",
  "err": "rpc error: code = PermissionDenied desc = atespace \"default\" is not permitted to resolve secret default/demo-api-creds"
}
```

Now we add the single label required by secretSelector (without editing the ConfigMap or restarting any pods) and run the Python check twice: once with the placeholder `x-api-key` header and once with `x-api-key` omitted from `hdrs`. The bracketed prefixes below come from our two-call test script:

```bash
kubectl label secret demo-api-creds -n default --overwrite ax.io/credential=true
```

```text
[LABELED_WITH_PLACEHOLDER_HEADER] HTTP 200 server='envoy'
{"headers":{"host":"postman-echo.com","x-api-key":"ax-demo-injected-key-outside-gvisor","accept":"application/json","user-agent":"substrate-demo/1.0","accept-encoding":"gzip, br","x-forwarded-proto":"https"}}
[LABELED_WITHOUT_HEADER] HTTP 200 server='envoy'
{"headers":{"host":"postman-echo.com","accept":"application/json","user-agent":"substrate-demo/1.0","accept-encoding":"gzip, br","x-forwarded-proto":"https"}}
```

Inside the sandbox, `DEMO_API_KEY` remained "placeholder" the entire time. When pr-agent sent `x-api-key: placeholder`, atenet-egress fetched the labeled Secret through k8s-credential-provider and swapped the header outside the gVisor boundary. When the request omitted `x-api-key`, Envoy forwarded it unchanged without attaching any credential.

## Multi-turn workflow, snapshot fan-out, and suspend/resume latency

Next, we test a multi-turn coding workflow on the pre-warmed Flask repository (offline, with no GitHub or PyPI access). On our first Git command, running `git -C /workspace/flask describe --tags --always` surfaced an ownership snag in the restored snapshot:

```text
drwxr-xr-x  9 1000 1000 360 Nov 29 21:32 flask
fatal: detected dubious ownership in repository at '/workspace/flask'
```

Passing `-c safe.directory=/workspace/flask` resolved the commit (22d9247, shallow clone of tag 3.1.3). Creating a branch (`git checkout -b`) and writing into `/workspace/flask/tests/` both failed with permission errors because `ax ssh` runs as uid=0 inside a restricted gVisor sandbox where it cannot modify 0755 directories owned by 1000:1000. Writing our regression test inside `drwxrwxrwx /workspace` worked right away:

```bash
ax ssh pr-agent -- sh -c '
export PYTHONPATH=/workspace/flask/src:/workspace/.deps
cat > /workspace/test_json_error_regression.py <<'\''PY'\''
from flask import Flask, jsonify

def test_custom_json_404_error_handler():
    app = Flask(__name__)

    @app.errorhandler(404)
    def not_found(err):
        return jsonify({"error": "not_found", "code": 404}), 404

    client = app.test_client()
    resp = client.get("/missing-endpoint")
    assert resp.status_code == 404
    assert resp.is_json
    assert resp.get_json() == {"error": "not_found", "code": 404}
PY
python3 -m pytest -q /workspace/test_json_error_regression.py -o cache_dir=/tmp/pytest_cache
'
```

```text
.                                                                        [100%]
1 passed in 1.88s
```

Running Flask's own `flask/tests/test_json.py` right beside it produced 31 setup errors because unpinned `pip install` pulled pytest 9.2.0, which removed the private `_pytest.monkeypatch.notset` attribute referenced by Flask 3.1.3's `tests/conftest.py` line 19. Pinning `pytest==8.4.1` in flask-dev-ws avoids that mismatch if you want to run Flask's bundled fixture file.

Next, we ran four consecutive `ax suspend task pr-agent` and `ax resume task pr-agent` cycles on the full 14.96 MiB working tree (3.02 MiB `flask/` plus 11.94 MiB `.deps/` wheels). After cycle 1, we confirmed `/workspace/test_json_error_regression.py` still passed (`1 passed in 1.87s`) and added `/workspace/turn2_note.txt`. After cycle 4, both files survived intact and the regression test still passed offline.

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/03_live_timings.png" alt="Measured latency chart comparing warm fan-out resume (isolated-audit 3.65s), first warm resume (pr-agent 3.23s), and four consecutive ax suspend and ax resume CLI wall-clock cycles on the pre-warmed Flask 3.1.3 workspace." /><figcaption><em>Figure 3: Measured warm-resume times and four consecutive ax suspend / ax resume CLI wall-clock cycles on GKE 1.37.2.</em></figcaption></figure>

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/table_01_multi_turn_workflow_snapshot_fan_out_and.png" alt="Table: Cycle, ax suspend CLI wall time, ax resume CLI wall time (5 rows)." /></figure>

*(Both means use standard half-up rounding from the four cycle readings above.)*

Our 3.26s mean `ax resume` CLI wall time is higher than Substrate's under-500ms core restore benchmark because it covers the full path: the remote tunnel round trip to GKE, actor scheduling and restore of the multi-megabyte workspace, waiting for ax-runner's `/readyz` probe, and CLI reconciliation. Even so, all four resumes stayed tightly grouped between 3.20s and 3.38s, while `ax suspend` ranged from 0.30s to 2.63s across the four-cycle sample as snapshots flushed and streamed to Cloud Storage.

### Fanning out a second air-gapped task from the same snapshot

To verify that multiple agents can share one pre-warmed snapshot without stepping on each other, we resumed isolated-audit (bound to the exact same flask-dev-ws tag, with no Gateway):

```bash
ax resume task isolated-audit
ax ssh isolated-audit -- sh -c '
  git -c safe.directory=/workspace/flask -C /workspace/flask describe --tags --always
  test ! -e /workspace/test_json_error_regression.py && test ! -e /workspace/turn2_note.txt && echo ISOLATED_COPY_OK
  curl -sS -o /dev/null -w "HTTP %{http_code}\n" --max-time 8 https://postman-echo.com/headers 2>&1; echo exit=$?
'
```

isolated-audit booted directly from snapshot tag `ws-781ddaca4a924772-b30f01869fc47659-r1` in 3.65 seconds (about 74x faster than pre-warming from scratch), running on the other worker pod while pr-agent stayed active on its own pod. Its copy showed commit 22d9247, printed `ISOLATED_COPY_OK` (neither `test_json_error_regression.py` nor `turn2_note.txt` appeared), and was blocked at DNS when contacting postman-echo.com (`curl: (6) Could not resolve host: postman-echo.com`, `exit=6`).

## Four caveats from the live run

Running a full Python repository under gVisor surfaced four quirks that rarely show up in a minimal text-file demo:

1. **Workspace pre-warm CPU budget under 1 vCPU gVisor.** Running `python3 -m venv` (ensurepip) and `pip install -e` pegged our 1 vCPU setup actor at 296.5s of CPU time and hit `ax apply`'s 300-second deadline before reaching PyPI. Prefer wheel-only installs (`--only-binary=:all: --no-compile --no-cache-dir`), bump `spec.profile.resources.limits.cpu` when building heavy stacks, or bake large language toolchains into your digest-pinned runner image.
2. **Restored snapshot ownership flips to 1000:1000.** Both the pre-warmed workspace snapshot and any files created later as uid=0 (`test_json_error_regression.py` and `turn2_note.txt`) came back owned by 1000:1000 across suspend/resume. Inside this restricted gVisor sandbox, uid=0 could not modify 0755 1000:1000 directories (blocking `git checkout -b` and writes inside `/workspace/flask/tests/`), triggered Git's dubious ownership check, and failed to append to restored 0644 files (`sh: 1: cannot create /workspace/turn2_note.txt: Permission denied`). On AX v0.4.0-rc.2, run your agent user process as uid 1000 (matching restored file ownership) rather than relying on root shell commands.
3. **Envoy's 1-second ClientHello timeout can trip curl under 1 vCPU gVisor.** Every curl 8.14.1 (OpenSSL 3.5.9) call to `https://postman-echo.com/headers` exited with status 35 (`curl: (35) Send failure: Broken pipe` on one early run, and `curl: (35) TLS connect error: error:0A000126:SSL routines::unexpected eof while reading` on the rest), even with `--tls-max 1.2` and `--curves X25519`. Inspecting atenet-egress logs showed `details: "filter_chain_not_found"`, `sni: null`, `chain: null`, and `flags: "NR"`. Checking the atenet-egress Envoy ConfigMap explains why: mitm_listener sets `listener_filters_timeout: 1s`, closing tunnels that wait longer than one second after opening TCP before sending TLS ClientHello. Pre-loading `SSL_CERT_FILE` before opening the TCP socket (as Python's `ssl.create_default_context()` does) passed MITM immediately.
4. **Slow one-shot `ax ssh` calls over a remote tunnel.** While `ax get` and `ax describe` returned in under 0.1 seconds and `ax resume` finished in 3.2s to 3.7s, remote one-shot `ax ssh <task> -- ...` calls ranged from 19.0 seconds for a short Python probe to 222.3 seconds for the longest multi-command script (with typical multi-command checks taking 76 to 103 seconds). For production agent turns, drive work through the runner command or the atenet router instead of chaining interactive `ax ssh` invocations.

Between these caveats and AX's pre-1.0 warning about breaking changes, Substrate v1.0.0 feels much closer to stable infrastructure than AX v0.4.0-rc.2 today. Pin every digest and test upgrades in staging before rolling them out to production traffic.

## Inspecting active actors and Cloud Storage snapshot sizing

Listing active actors and workers with `kubectl ate` confirms that both tasks share template `default/ax-aad2a57bcccc7a0a` across the two worker pods:

```bash
kubectl ate get actors -a default
kubectl ate get workers
```

```text
ATESPACE   NAME             TEMPLATE                      STATE                 WORKER POD                        VERSION   AGE
default    isolated-audit   default/ax-aad2a57bcccc7a0a   ACTOR_STATE_RUNNING   default/ax-pool-5c75b4b76-wvw5g   3         14m
default    pr-agent         default/ax-aad2a57bcccc7a0a   ACTOR_STATE_RUNNING   default/ax-pool-5c75b4b76-xj9dq   20        14m

NAME                                   POOL      STATE                 ACTORS   CPU(MILLICORES)   MEMORY       POD
94a6f95b-7261-42d1-9c90-a8e0518f26aa   ax-pool   WORKER_STATE_ACTIVE   1/1000   1000/2000         1Gi/1984Mi   default/ax-pool-5c75b4b76-wvw5g
4fee41e3-7697-4778-8c37-27c44e731d74   ax-pool   WORKER_STATE_ACTIVE   1/1000   1000/2000         1Gi/1984Mi   default/ax-pool-5c75b4b76-xj9dq
```

Here pr-agent reached version 20 across our four suspend/resume cycles, while isolated-audit sat at version 3 after its single fan-out resume.

Finally, inspecting Cloud Storage reveals how much storage space a Python repository and wheel directory occupy compared with an uncompressed working tree (`gcloud storage du` expects `--readable-sizes`, not `-lh`):

```bash
gcloud storage du --readable-sizes --summarize "gs://${BUCKET_NAME}"
gcloud storage ls -l "gs://${BUCKET_NAME}/**"
```

Inside the sandbox, `/workspace` held 15,687,750 bytes (14.96 MiB) uncompressed at the end of the run: 3,163,319 bytes (3.02 MiB) for `flask/`, 12,520,708 bytes (11.94 MiB) for `.deps/`, and 3,723 bytes for root workspace entries (`AGENTS.md`, `.ax/`, `test_json_error_regression.py`, `turn2_note.txt`, directory metadata, and local pytest bytecode such as `__pycache__/`). In Cloud Storage, the entire bucket held 17,268,198 bytes (16.47 MiB) across 27 objects (24 `.zstd` files plus 3 uncompressed manifest.json metadata files):

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/table_02_inspecting_active_actors_and_cloud_stora.png" alt="Table: Snapshot path in bucket, Objects, Workspace fs/, Root overlay rootfs/, manifest.json, Total size (4 rows)." /></figure>

Three numbers stand out for capacity planning:

- **Strong zstd compression on `/workspace`:** The initial 14.96 MiB uncompressed tree (15,684,345 bytes before adding our regression test) compressed into 3.82 MiB (4,000,973 bytes) under fs/, about a 3.9x reduction.
- **Root overlay overhead adds up:** Even with `--no-cache-dir`, the container rootfs/ diff added 3.39 MiB inside the pre-warmed tag (3.65 MiB after running pr-agent), bringing the tagged snapshot to 7.21 MiB.
- **Per-actor checkpoints are self-contained against the base image, and only the latest generation is retained:** After four suspend/resume cycles, Substrate stored only one checkpoint for pr-agent (9.26 MiB), not four stacked copies. Still, that checkpoint is a self-contained disk checkpoint (both fs/ and rootfs/) relative to the base OCI image rather than a small diff layered on top of tags/74b882ff-... (isolated-audit, never suspended, added no extra bytes). Roughly speaking, 1,000 suspended Flask-scale agents need about 9.0 GiB (9.7 GB decimal) of object storage, and larger repositories with compiled caches or `node_modules` scale proportionally. AX snapshots also default to ROOTFS mode (disk diffs rather than live process RAM), so full VM memory checkpoints would be significantly larger.

## Choosing the right runtime on Google Cloud

Standing up three GKE node pools and a snapshot bucket pays off once we run fleets of stateful, mostly idle sandboxes. For stateless request/response agents, lighter options are much simpler to operate:

<figure><img src="https://ppiconsulting.dev/assets/img/posts/blog101/table_03_choosing_the_right_runtime_on_google_clo.png" alt="Table: Runtime option, Isolation boundary, Idle state cost, Best fit (5 rows)." /></figure>

If you prefer experimenting locally before creating a GKE cluster, `ax local start` launches a local Kind cluster with Substrate and AX. From there, `ax studio` opens a browser UI on 127.0.0.1:8080, and `ax promote task <name> --to <remote-context>` copies the task manifest and bindings to GKE without transferring sandbox state or Gateway Secrets.

## Tearing down the cluster

Leaving four nodes running (two c3-standard-4 and two e2-standard-4) continues accruing GKE charges. Once we finish testing, we return to the parent directory containing substrate-gke, stop the local AX tunnel, and run `teardown.sh`. Pass `--cluster-scoped` to keep shared dashboards and service accounts if other Substrate clusters share the project, or `--all` to remove everything:

```bash
cd ..
ax tunnel stop

# NO_DEV_ENV=1 skips sourcing any local .ate-dev-env.sh so exported vars stay in effect
NO_DEV_ENV=1 ./substrate-gke/tools/setup-gcp/teardown.sh --all
```

After teardown finishes, verify that no billable resources remain:

```bash
gcloud container clusters list --project="${PROJECT_ID}"
gcloud storage ls "gs://${BUCKET_NAME}" "gs://${BUCKET_NAME}-assets"
gcloud iam service-accounts list --project="${PROJECT_ID}" --filter="email:ate-*"
```

In our run, `teardown.sh --all` finished in about 10.9 minutes (652.9 seconds), and the checks above confirmed zero remaining clusters, snapshot buckets, or `ate-*` service accounts. To remove only AX while keeping GKE and Substrate, run `ax uninstall` (which retains the ax-postgres PVC and Secret by default). To drop only the Substrate control plane, run `go run ./cmd/ate-setup delete ate-system` from substrate-v1.0.0.

## Conclusion

Overall, pairing Agent Substrate with AX gives us a repeatable way to isolate long-lived coding agents on GKE without holding idle pods or placing API keys inside sandboxes. Running a full Flask 3.1.3 checkout showed both sides of the trade-off: paying the one-time pre-warm makes warm resumes and air-gapped fan-out fast while keeping credentials outside gVisor, yet storage overhead scales per suspended actor and AX v0.4.0-rc.2 still has rough edges around gVisor CPU limits, restored file ownership, and Envoy's 1-second ClientHello window. If you are interested in adapting these manifests to your own repository or testing them locally first, the links below point to the companion manifests and primary documentation.

## Get started

- **Companion manifests:** [pierpaolo28/Artificial-Intelligence-Projects (Google AI tools/Agent-Substrate-and-AX)](https://github.com/pierpaolo28/Artificial-Intelligence-Projects/tree/master/Google%20AI%20tools/Agent-Substrate-and-AX) containing `workerpool.yaml` and `ax_demo_manifest.yaml`.
- **Agent Substrate repository & docs:** [github.com/agent-substrate/substrate](https://github.com/agent-substrate/substrate) and [ate.dev](https://ate.dev).
- **GKE installer & manual scripts:** [github.com/ai-on-gke/substrate-gke](https://github.com/ai-on-gke/substrate-gke) and the [GKE installation guide](https://docs.cloud.google.com/kubernetes-engine/ai-ml/install-overview-substrate).
- **AX (Agent Executor) repository & docs:** [github.com/google/ax](https://github.com/google/ax), [agentexecutor.io](https://agentexecutor.io), [github.com/agentexecutor/images](https://github.com/agentexecutor/images), and [github.com/agentexecutor/studio](https://github.com/agentexecutor/studio).
- **Google Cloud announcement:** [Agent Executor on Google Cloud Blog](https://cloud.google.com/blog/products/ai-machine-learning/agent-executor-googles-distributed-agent-runtime).
- **Upstream Kubernetes SIGs effort:** [github.com/kubernetes-sigs/agent-sandbox](https://github.com/kubernetes-sigs/agent-sandbox).

*Disclaimer: Views and opinions in this post are my own and do not represent Google.*
