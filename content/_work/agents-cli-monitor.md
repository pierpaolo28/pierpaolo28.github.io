---
layout: post_body
date: 2026-05-13
title: Agents CLI Monitor
tags: [Artificial Intelligence]
featured-img: agents_cli_monitor
img-type: jpg
summary: An automated monitoring agent that discovers and tracks third-party community content about Google Agents CLI.
github: https://github.com/pierpaolo28/agents-cli-monitor
---

Built with [`agents-cli`](https://github.com/google/agents-cli) on top of [Google ADK](https://google.github.io/adk-docs/). Runs comprehensive web searches, validates relevance, and maintains a curated list of community mentions. Deploys to Cloud Run and runs daily sweeps via Cloud Scheduler.

![agents-cli-monitor demo](/assets/img/posts/agents_cli_monitor_demo.gif)

## How the monitoring works

1. **Batch Search** - Runs 41 queries targeting third-party platforms (Medium, InfoQ, YouTube, Reddit, etc.)
2. **Pattern Detection** - Validates that content explicitly mentions "agents-cli" with three-tier confidence scoring
3. **First-Party Filter** - Excludes all Google-owned domains (google.github.io, docs.cloud.google.com, adk.dev, etc.)
4. **Title Extraction** - Parses actual page titles from Gemini's formatted responses
5. **Deduplication** - MD5-based URL tracking prevents duplicates
6. **Save to GCS/Local** - Stores results chronologically in markdown format

## Why third-party only?

We want to measure **community adoption**, not Google's promotion of its own tools. First-party content (official docs, blogs, repositories) is already well known. The interesting signal is whether external developers, bloggers, and creators are discovering, using, and writing about Agents CLI organically.
