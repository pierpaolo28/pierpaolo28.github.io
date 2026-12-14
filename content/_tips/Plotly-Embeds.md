---
layout: post
date: 2020-06-11
---

# Plotly Embeds

<aside class="note" role="note">
<p class="note__label">Update</p>
<div class="note__body">
<p><a href="https://plotly.com/chart-studio-updates/" target="_blank" rel="noopener">Plotly shut down Chart Studio on October 31, 2025</a>, so <code>chart_studio</code> cloud uploads and <code>plotly.com/~user/*.embed</code> iframes no longer work. Use self-hosted HTML exports with Plotly's standard Python library instead.</p>
</div>
</aside>

## Self-hosting interactive Plotly embeds

Export any Plotly figure directly to a standalone HTML file using `write_html`:

```python
import plotly.express as px

df = px.data.iris()
fig = px.scatter_3d(df, x="sepal_length", y="sepal_width", z="petal_length", color="species")

# Lightweight file (~10-50 KB) loading Plotly.js from a pinned CDN version,
# or pass include_plotlyjs="/assets/charts/plotly-2.35.2.min.js" to self-host the JS bundle too.
fig.write_html("chart.html", include_plotlyjs="cdn", full_html=True)
```

Host `chart.html` alongside your site (for example under `/assets/charts/` on GitHub Pages) and embed it with a regular same-origin `<iframe>`:

```html
<iframe src="/assets/charts/your-chart.html" title="Interactive 3D scatter plot" width="100%" height="560" loading="lazy"></iframe>
```

For platforms that do not allow custom HTML or JavaScript embeds (such as Medium), export a static high-resolution image with `fig.write_image("chart.png", scale=2)` and link to your self-hosted interactive version in the caption.

## Legacy method (Plotly Chart Studio, retired)

Before Chart Studio was shut down in October 2025, plots were uploaded with `chart_studio` using a Chart Studio username and API key:

```python
import chart_studio
import plotly.express as px
import chart_studio.plotly as py
chart_studio.tools.set_credentials_file(username='TODO', api_key='TODO')
py.plot(fig, filename='Your plot name', auto_open=True)
```
