---
layout: page
title: Categories
permalink: /categories/
nav: Writing
wide: true
description: Essays by Pier Paolo Ippolito, grouped by category.
---
{%- assign cats = site.categories | sort -%}
<div class="container">
  <nav class="topic-nav chips" aria-label="Categories">
    {%- for c in cats %}<a class="chip" href="#{{ c[0] | slugify }}">{{ c[0] }}<span class="chip__count">{{ c[1].size }}</span></a>{% endfor %}
  </nav>
  {%- for c in cats %}
  <section class="topic" id="{{ c[0] | slugify }}" aria-labelledby="h-{{ c[0] | slugify }}">
    <div class="topic__head">
      <h2 id="h-{{ c[0] | slugify }}">{{ c[0] }}</h2>
      <span class="label">{{ c[1].size }} {% if c[1].size == 1 %}essay{% else %}essays{% endif %}</span>
    </div>
    <ul class="index-list">
      {%- for post in c[1] %}
      <li><a class="index-row" href="{{ post.url | relative_url }}"><time class="index-row__date" datetime="{{ post.date | date_to_xmlschema }}">{{ post.date | date: '%b %Y' }}</time><span class="index-row__title"><span>{{ post.title }}</span></span><span class="index-row__kind">{{ post.reading_minutes }} min</span></a></li>
      {%- endfor %}
    </ul>
  </section>
  {%- endfor %}
</div>
