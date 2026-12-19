---
layout: page
title: Products
permalink: /products/
nav: Products
wide: true
description: "Catalogue of free/paid products I helped developing."
redirect_from:
  - /sections/products_list.html
---

<div class="container">

<section class="block block__grid" aria-label="Introduction">
  <div class="block__aside"><p class="label">Index</p></div>
  <div class="prose" markdown="1">

If you are interested in developing a product with me, feel free to explore the [services page](/services/){:target="\_blank"}.

  </div>
  <div class="block__aside"></div>
  <ol class="product-index">
    <li><a href="#agents-cli-in-agent-platform-google">Agents CLI in Agent Platform (Google)</a></li>
    <li><a href="#google-adk-recipes-google">ADK Recipes (Google)</a></li>
    <li><a href="#google-adk-dev-skills">ADK Dev Skills (Google)</a></li>
    <li><a href="#awesome-forward-deployment-engineering-fde">Awesome Forward Deployment Engineering (FDE)</a></li>
    <li><a href="#linkaout">Linkaout</a></li>
    <li><a href="#sapienslink">SapiensLink</a></li>
    <li><a href="#machine-learning-visualization">Machine Learning Visualization</a></li>
    <li><a href="#population-modeling-and-simulations-in-python">Population Modeling and Simulations in Python</a></li>
    <li><a href="#applied-data-science-in-tourism">Applied Data Science in Tourism</a></li>
    <li><a href="#api-as-a-product-towards-data-science-article-to-markdown-blog-converter">API as a product: Towards Data Science Article to Markdown Blog converter</a></li>
    <li><a href="#notion-study-review-system">Notion Study Review System</a></li>
    <li><a href="#pier-s-data-blog-newsletter">Pier's Data Blog newsletter</a></li>
    <li><a href="#blog-articles-mailing-list">Blog Articles mailing list</a></li>
  </ol>
</section>

<section class="block block__grid" id="agents-cli-in-agent-platform-google" aria-labelledby="agents-cli-in-agent-platform-google-h">
  <div class="block__aside"><p class="label">01</p><h2 class="block__title" id="agents-cli-in-agent-platform-google-h">Agents CLI in Agent Platform (Google)</h2></div>
  <div class="prose" markdown="1">

At Google Cloud Next 2026, we announced the launch of **Agents CLI in Agent Platform**. Agents CLI provides the essential command-line tools and skills required for building, testing, and deploying agents on the Gemini Enterprise Agent Platform. It truly offers an end-to-end workflow from creation to production in a single CLI. The community response was overwhelming, with the open-source repository reaching over 1K stars on GitHub in just 48 hours of launch!

You can find the project repository at [GitHub - google/agents-cli](https://github.com/google/agents-cli), the extensions catalog at [GitHub - google/agents-cli-extensions](https://github.com/google/agents-cli-extensions), and the complete documentation at [Google Agents CLI Docs](https://google.github.io/agents-cli/).

<a class="yt-facade" href="https://www.youtube.com/watch?v=ECYKo70pPNc" data-yt="ECYKo70pPNc" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/ECYKo70pPNc/hqdefault.jpg" alt="Agents CLI in Agent Platform — YouTube video" loading="lazy" decoding="async" width="480" height="360"><span class="yt-facade__play">Play video</span></a>

### Extensions & Multi-Framework Walkthrough

Walkthrough on [@GoogleCloudTech](https://www.youtube.com/@GoogleCloudTech) showing how Agents CLI extensions bring ADK, LangGraph, and Claude Agent SDK agents onto one shared Google Cloud lifecycle with automated pre-deploy security gates, paired with the Google Cloud Blog guide [Run LangGraph, Claude Agent SDK agents with Agents CLI](https://cloud.google.com/blog/topics/developers-practitioners/run-langgraph-claude-agent-sdk-agents-with-agents-cli).

<a class="yt-facade" href="https://www.youtube.com/watch?v=sxV65DC2gdY" data-yt="sxV65DC2gdY" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/sxV65DC2gdY/maxresdefault.jpg" alt="Why AI agent prototypes fail in production (and how Agents CLI fixes it) — YouTube video" loading="lazy" decoding="async" width="1280" height="720"><span class="yt-facade__play">Play video</span></a>

### Google I/O 2026 Coverage

*   [Agent-first workflows from prompt to production](https://io.google/2026/explore/technical-session-46)
*   [What Google I/O '26 means for developing agents on Google Cloud](https://cloud.google.com/blog/topics/developers-practitioners/io26-news-for-agent-developers-on-google-cloud?e=48754805)

### Google Cloud NEXT Coverage

*   [A closer look at Agents CLI](https://www.youtube.com/watch?v=X-5C_LZK_Js)
*   [What is Agent Platform explainer](https://www.youtube.com/watch?v=j8qW5poBkEU&t=178s)

### Community Coverage

*   [AI Agents from Prototype to Production](https://www.youtube.com/watch?v=s89yER2PYAM) (FDE of NY, Datadog HQ)
*   [Fix Silent Agent Bugs and Cut Token Spend with Agents CLI](https://adventofagents.com/2026/12/06) (Advent of Agents 2026, Day 6)
*   More on the [Speaker Sessions](/blog/publications/Speaker-Sessions/) and [Honorable Mentions](/blog/publications/Honorable-Mentions/) pages

### Resources & Documentation

*   **Launch Blogpost:** [Create to production in one CLI](https://developers.googleblog.com/agents-cli-in-agent-platform-create-to-production-in-one-cli/)
*   **Gemini Enterprise Agent Platform Docs:**
    *   [Quickstart](https://docs.cloud.google.com/gemini-enterprise-agent-platform/agents/quickstart-adk)
    *   [Runtime](https://docs.cloud.google.com/gemini-enterprise-agent-platform/build/runtime)
    *   [Deploy an Agent](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/runtime/deploy-an-agent)
    *   [Agent Garden](https://docs.cloud.google.com/gemini-enterprise-agent-platform/build/agent-garden)
*   **Gemini Enterprise Docs:** [Register and manage an ADK agent](https://docs.cloud.google.com/gemini/enterprise/docs/register-and-manage-an-adk-agent)
*   **ADK Docs:**
    *   [Agents CLI](https://adk.dev/deploy/agent-runtime/agents-cli/)
    *   [Coding with AI](https://adk.dev/tutorials/coding-with-ai/#agents-cli)

  </div>
</section>

<section class="block block__grid" id="google-adk-recipes-google" aria-labelledby="google-adk-recipes-google-h">
  <div class="block__aside"><p class="label">02</p><h2 class="block__title" id="google-adk-recipes-google-h">ADK Recipes (Google)</h2></div>
  <div class="prose" markdown="1">

Product Manager for [google/adk-recipes](https://github.com/google/adk-recipes), an open-source repository that serves as the single source of truth for building and shipping production AI agents with the Agent Development Kit (ADK).

The repo is structured into three layers:

| Layer | Description |
| :--- | :--- |
| **core/** | Reference patterns and canonical agent examples |
| **plugins/** | Installable vertical skills (e.g. retail product search, virtual try-on) for coding assistants |
| **contrib/** | Deployable, production-ready agent services across multiple languages |

The repository streamlines the entire agent development workflow — from initial scaffolding to full deployment on Google Cloud infrastructure. The restructuring and launch was announced on the [Google Developers Blog](https://developers.googleblog.com/three-layers-one-repo-a-tour-of-googleadk-recipes/).

  </div>
</section>

<section class="block block__grid" id="google-adk-dev-skills" aria-labelledby="google-adk-dev-skills-h">
  <div class="block__aside"><p class="label">03</p><h2 class="block__title" id="google-adk-dev-skills-h">ADK Dev Skills (Google)</h2></div>
  <div class="prose" markdown="1">

Was the Product Manager behind the Google launch of "[ADK Dev Skills](https://adk.dev/tutorials/coding-with-ai/#adk-dev-skills)". Google Agent Development Kit (ADK) provides a set of development skills that cover APIs, coding patterns, deployment, and evaluation. The skills work with any compatible tool, including Gemini CLI, Antigravity, Claude Code, and Cursor. More details about the technical implementation are available [at this link.](/blog/blog98/)

To install the ADK development skills, run the following in your project directory:

```bash
npx skills add google/adk-docs/skills -y -g
```

Browse the [ADK Dev Skills on GitHub](https://github.com/google/adk-docs/tree/main/skills), which include:

| Skill | Description |
| :--- | :--- |
| **adk-cheatsheet** | Python API quick reference and docs index |
| **adk-deploy-guide** | Agent Engine and Cloud Run deployment |
| **adk-dev-guide** | Development lifecycle and coding guidelines |
| **adk-eval-guide** | Evaluation methodology and scoring |
| **adk-observability-guide** | Tracing, logging, and integrations |
| **adk-scaffold** | Project scaffolding |

  </div>
</section>

<section class="block block__grid" id="awesome-forward-deployment-engineering-fde" aria-labelledby="awesome-forward-deployment-engineering-fde-h">
  <div class="block__aside"><p class="label">04</p><h2 class="block__title" id="awesome-forward-deployment-engineering-fde-h">Awesome Forward Deployment Engineering (FDE)</h2></div>
  <div class="prose" markdown="1">

The definitive guide and "Special Ops" field manual to becoming a Forward Deployed Engineer in the AI and enterprise space. Inspired by field-engineering roles at high-growth companies like Palantir, OpenAI, and Scale AI, this open-source curriculum bridges the gap between software engineering, data architecture, and client-facing strategic consulting.

It provides a structured learning path covering:
- **Technical Foundations:** Data engineering (SQL, modeling, distributed systems) and Cloud Architecture (GCP, Kubernetes, Terraform).
- **Applied AI:** Deep dives into AI agent orchestration, LLM evaluation, and enterprise RAG implementation.
- **Consultative Strategy:** Scoping, communication frameworks (e.g. Pyramid Principle), and managing complex client engagements.
- **Resources & Interview Prep:** Scoping templates, case studies, and interview guides.

Find the repository on [GitHub - pierpaolo28/Awesome-FDE-Roadmap](https://github.com/pierpaolo28/Awesome-FDE-Roadmap?ref=producthunt).

Presented at the FDE of NY meetup at Datadog HQ, followed by the panel [The FDE Operating Model](https://www.youtube.com/watch?v=a0IVSuvEwjk).

<a href="https://www.producthunt.com/products/awesome-forward-deployment-engineering?embed=true&amp;utm_source=badge-featured&amp;utm_medium=badge&amp;utm_campaign=badge-awesome-forward-deployment-engineering" target="_blank" rel="noopener noreferrer" class="ph-badge"><img loading="lazy" alt="Awesome Forward Deployment Engineering - The definitive guide to becoming an AI FDE | Product Hunt" width="250" height="54" src="/assets/img/producthunt/awesome-fde-featured.svg"></a>

  </div>
</section>

<section class="block block__grid" id="linkaout" aria-labelledby="linkaout-h">
  <div class="block__aside"><p class="label">05</p><h2 class="block__title" id="linkaout-h">Linkaout</h2></div>
  <div class="prose" markdown="1">

Want to go out but don’t know what’s happening in your city? Linkaout helps you find events on a map, join to make new friends, and share events with a link so your friends can join too!

Features:
- Find Events on a Map - Explore what’s happening nearby!
- Join & Make Friends - Meet new people by attending events together.
- Easy Event Sharing - Send a link and invite friends instantly.
- Stay Updated - Never miss an event with real-time notifications.

Now available for [web](https://linkaout.com/){:target="\_blank"} and [iOS](https://apps.apple.com/gb/app/linkaout/id6740182553){:target="\_blank"}!

<a href="https://www.producthunt.com/products/linkaout?utm_source=badge-follow&utm_medium=badge&utm_souce=badge-linkaout" target="_blank" rel="noopener" class="ph-badge"><img loading="lazy" src="/assets/img/producthunt/linkaout-follow.svg" alt="Linkaout - Find&#0032;Events&#0032;Nearby | Product Hunt" width="250" height="54" /></a>

[![Linkaout](/assets/testimonials/img/linkaout.png)](https://linkaout.com/){:target="\_blank"}

  </div>
</section>

<section class="block block__grid" id="sapienslink" aria-labelledby="sapienslink-h">
  <div class="block__aside"><p class="label">06</p><h2 class="block__title" id="sapienslink-h">SapiensLink</h2></div>
  <div class="prose" markdown="1">

[SapiensLink](/assets/testimonials/img/sapienslink_demo.mp4) was created by a team of highly interdisciplinary individuals who are passionate about learning and sharing knowledge.

The main objective is to make complex educational content accessible and to empower individual creators to make their creations accessible to wider audiences without losing their ownership. In order to unlock this vision, we are planning to create a space where information can be consumed in different possible ways and Sapionauts can be provided with automatically generated tests to validate and prove newly acquired expertise. 

SapiensLink is an open source project, any contribution is welcome on GitHub at [this link.](https://github.com/pierpaolo28/sapiensLink)

[![SapiensLink](/assets/testimonials/img/sapienslink.png)](/assets/testimonials/img/sapienslink_demo.mp4){:target="\_blank"}

  </div>
</section>

<section class="block block__grid" id="machine-learning-visualization" aria-labelledby="machine-learning-visualization-h">
  <div class="block__aside"><p class="label">07</p><h2 class="block__title" id="machine-learning-visualization-h">Machine Learning Visualization</h2></div>
  <div class="prose" markdown="1">

As part of any data science project, data visualization plays an important part in order to learn more about the available data and to identify any main pattern. Wouldn't it be great to also make as visually intuitive as possible the machine learning part of the analysis?

[In this course](https://learning.anaconda.cloud/machine-learning-visualization), we are going to explore some techniques that could help us to face this challenge, such as summarizing Hyperparameter Tuning searches, drawing ANNs graphs, creating visual interfaces for ML models and many more.

[![Machine Learning Visualization](/assets/testimonials/img/ML_Visualization_Anaconda.png)](https://learning.anaconda.cloud/machine-learning-visualization){:target="\_blank"}

  </div>
</section>

<section class="block block__grid" id="population-modeling-and-simulations-in-python" aria-labelledby="population-modeling-and-simulations-in-python-h">
  <div class="block__aside"><p class="label">08</p><h2 class="block__title" id="population-modeling-and-simulations-in-python-h">Population Modeling and Simulations in Python</h2></div>
  <div class="prose" markdown="1">

One of the main limitations of the current state of machine learning and deep learning is the constant need for new data. How can we make predictions when we don’t have any data available? This lack of data is more common than we would normally think.

In [this project](https://www.educative.io/projects/population-modeling-and-simulations-in-python), we’ll learn about modeling and simulations and how they can be applied in various population analysis scenarios, such as understanding how diseases can spread within a community, prey/predator dynamics, and Conway’s Game of Life. Throughout the project, we will make sure that everything is interactive and shareable on the web. To do so, we will learn to use libraries such as SciPy, Matplotlib, Plotly, Streamlit, Datapane, and others.

[![Population Modeling and Simulations in Python](/assets/testimonials/img/population_modeling.png)](https://www.educative.io/projects/population-modeling-and-simulations-in-python){:target="\_blank"}

  </div>
</section>

<section class="block block__grid" id="applied-data-science-in-tourism" aria-labelledby="applied-data-science-in-tourism-h">
  <div class="block__aside"><p class="label">09</p><h2 class="block__title" id="applied-data-science-in-tourism-h">Applied Data Science in Tourism</h2></div>
  <div class="prose" markdown="1">

[![Applied Data Science in Tourism](/assets/testimonials/img/ds_tourism.PNG)](http://www.datascience-in-tourism.com/){:target="\_blank"}

Contributed to the publication of ["Applied Data Science in Tourism"](http://www.datascience-in-tourism.com/) comprising Springer’s series ”Tourism on the
Verge”. As part of this project, I covered the 12th chapter of the book, in which were discussed some of the most common
Hyperparameter Tuning techniques used in Machine Learning and how they can be applied in various tourism related data-driven applications.

<p class="actions"><a href="https://link.springer.com/book/10.1007/978-3-030-88389-8" class="btn" target="_blank" rel="noopener">Springer</a> <a target="_blank" rel="noopener" href="https://www.amazon.co.uk/Applied-Data-Science-Tourism-Interdisciplinary/dp/3030883884/ref=sr_1_1?crid=3EV9N4MFS7L6H&keywords=applied+data+science+in+tourism&qid=1647767830&sprefix=applied+data+science+in+tourism%2Caps%2C84&sr=8-1" class="btn">Amazon</a></p>

  </div>
</section>

<section class="block block__grid" id="api-as-a-product-towards-data-science-article-to-markdown-blog-converter" aria-labelledby="api-as-a-product-towards-data-science-article-to-markdown-blog-converter-h">
  <div class="block__aside"><p class="label">10</p><h2 class="block__title" id="api-as-a-product-towards-data-science-article-to-markdown-blog-converter-h">API as a product: Towards Data Science Article to Markdown Blog converter</h2></div>
  <div class="prose" markdown="1">

[![API as a product: Towards Data Science Article to Markdown Blog converter](/assets/testimonials/img/APIconverter.PNG)](https://rapidapi.com/pierpaolo28/api/towards-data-science-article-to-markdown-blog-converter/){:target="\_blank"}

Are you a writer for an online publication such as Towards Data Science and at the same time you run your own personal blog? If that's the case, you probably had to go through the manual process of converting your articles from one platform to another.

In order to solve this problem, I created the "Towards Data Science Article to Markdown Blog converter" API. Using this API it can in fact be possible to start an automatic conversion of articles published on Towards Data Science into a Markdown format suitable for blogging platforms such as Jekyll and GitHub pages by just giving the program 3 input parameters:

- The full name of the writer on Medium.
- The username of the writer on Medium.
- A link to the Towards Data Science article you want to convert to Markdown from Medium.

This Software as a Service is served over HTTP and hosted using an AWS Lambda function. If you are interested in trying the API yourself, a free tier of up to 20 requests per month is [available on RapidAPI](https://rapidapi.com/pierpaolo28/api/towards-data-science-article-to-markdown-blog-converter/){:target="\_blank"} (alternatively paid plan options are also offered).

  </div>
</section>

<section class="block block__grid" id="notion-study-review-system" aria-labelledby="notion-study-review-system-h">
  <div class="block__aside"><p class="label">11</p><h2 class="block__title" id="notion-study-review-system-h">Notion Study Review System</h2></div>
  <div class="prose" markdown="1">

[![Notion Study Review System](/assets/testimonials/img/notion_template.png)](https://pierpaolo28.gumroad.com/l/kpaXhZ){:target="\_blank"}

Notion is a free application able to provide such as notes, kanban boards, calendars, etc.. As part of this product, I created a Notion template to help you guide you through your learning path (e.g. online courses, university, etc...). Making use of this template will help you to keep track of the activities completed and review for an exam. Additionally, the template acts as a built-in database in order to quickly access notes from past courses anytime after completion.

<p class="actions"><a class="btn btn--solid" href="https://gumroad.com/l/kpaXhZ" target="_blank" rel="noopener">Buy my product</a></p>

  </div>
</section>

<section class="block block__grid" id="pier-s-data-blog-newsletter" aria-labelledby="pier-s-data-blog-newsletter-h">
  <div class="block__aside"><p class="label">12</p><h2 class="block__title" id="pier-s-data-blog-newsletter-h">Pier's Data Blog newsletter</h2></div>
  <div class="prose" markdown="1">

<p class="actions"><a class="btn btn--solid" href="https://pierpaolo28.substack.com/" target="_blank" rel="noopener">pierpaolo28.substack.com</a></p>

  </div>
</section>

<section class="block block__grid" id="blog-articles-mailing-list" aria-labelledby="blog-articles-mailing-list-h">
  <div class="block__aside"><p class="label">13</p><h2 class="block__title" id="blog-articles-mailing-list-h">Blog Articles mailing list</h2></div>
  <div class="prose" markdown="1">

<p>Subscribe to my mailing list to be updated about my new blog posts!</p>
<form class="form form--inline" action="https://gmail.us3.list-manage.com/subscribe/post?u=ef500ef45f8aed2f720046461&amp;id=f27cd55314" method="post" target="_blank" rel="noopener">
  <p class="form__note"><span aria-hidden="true">*</span> indicates required</p>
  <div class="field"><label for="mce-EMAIL">Email Address <span aria-hidden="true">*</span></label><input class="input" type="email" name="EMAIL" id="mce-EMAIL" required autocomplete="email"></div>
  <div class="field"><label for="mce-FNAME">Name</label><input class="input" type="text" name="FNAME" id="mce-FNAME" autocomplete="given-name"></div>
  <div class="hp" aria-hidden="true"><input type="text" name="b_ef500ef45f8aed2f720046461_f27cd55314" tabindex="-1" value=""></div>
  <div><button class="btn btn--solid" type="submit">Subscribe</button></div>
</form>

  </div>
</section>

</div>
