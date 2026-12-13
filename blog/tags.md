---
layout: page
title: Projects Categories
permalink: /tags/
nav: Projects
wide: true
description: Projects by Pier Paolo Ippolito, grouped by tag.
---
{%- assign tags = "" | split: "" -%}
{%- for p in site.work %}{% for t in p.tags %}{% assign tags = tags | push: t %}{% endfor %}{% endfor -%}
{%- assign tags = tags | uniq | sort_natural -%}
<div class="container">
  <nav class="topic-nav chips" aria-label="Project tags">
    {%- for t in tags %}{% assign n = site.work | where_exp: "p", "p.tags contains t" | size %}<a class="chip" href="#{{ t | slugify }}">{{ t }}<span class="chip__count">{{ n }}</span></a>{% endfor %}
  </nav>
  {%- for t in tags %}
  {%- assign tagged = site.work | where_exp: "p", "p.tags contains t" -%}
  {%- assign tagged_pinned = tagged | where: "pinned", true -%}
  {%- assign tagged_recent = tagged | where_exp: "p", "p.pinned != true" | sort: 'date' | reverse -%}
  {%- assign items = tagged_pinned | concat: tagged_recent %}
  <section class="topic" id="{{ t | slugify }}" aria-labelledby="h-{{ t | slugify }}">
    <div class="topic__head">
      <h2 id="h-{{ t | slugify }}">{{ t }}</h2>
      <span class="label">{{ items.size }} {% if items.size == 1 %}project{% else %}projects{% endif %}</span>
    </div>
    <ul class="index-list">
      {%- for p in items %}
      <li><a class="index-row" href="{{ p.url | relative_url }}"><time class="index-row__date" datetime="{{ p.date | date_to_xmlschema }}">{{ p.date | date: '%Y' }}</time><span class="index-row__title"><span>{{ p.title }}</span></span><span class="index-row__kind">Project</span></a></li>
      {%- endfor %}
    </ul>
  </section>
  {%- endfor %}
</div>
