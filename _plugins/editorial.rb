# frozen_string_literal: true

# Editorial post-processing for the archive.
#
# 1. Generator: before rendering, inspects each post/tip's converted HTML and
#    records `cover` (src/alt/caption), `dek` and `image` (for social cards)
#    so listings and <head> can use them. Also builds site.data["archive"],
#    the dataset behind the home-page chart.
# 2. post_convert hook: applies the matching DOM changes to the article body —
#    lifts the cover out (the layout renders it), drops a duplicated title
#    heading, normalises heading levels, wraps tables, lazy-loads images,
#    right-sizes Medium CDN images and labels code blocks.

require "nokogiri"
require "cgi"
require "fileutils"

module Editorial
  STORY_COLLECTIONS = %w(posts tips).freeze
  MEDIUM_MAX = 1400

  BUCKETS = {
    "Generative AI" => "genai",
    "Machine Learning" => "ml", "Deep Learning" => "ml", "Reinforcement Learning" => "ml",
    "Artificial Intelligence" => "ml", "Robotics" => "ml", "Deployment" => "ml",
    "Data Science" => "ds", "Data Engineering" => "ds", "Finance" => "ds", "Medicine" => "ds",
  }.freeze

  module_function

  def norm(text)
    text.to_s.downcase.gsub(/&[a-z]+;/, " ").gsub(/[^a-z0-9]+/, " ").strip
  end

  def credit?(text)
    text.to_s.strip.match?(/\A\(?\s*(photo|image|source|credit|ai generated|gif|video|figure|picture)/i)
  end

  def medium_resize(src)
    src.to_s.sub(%r{(cdn-images-1\.medium\.com/max/)(\d+)/}) do
      w = Regexp.last_match(2).to_i
      "#{Regexp.last_match(1)}#{[w, MEDIUM_MAX].min}/"
    end
  end

  def blank_node?(node)
    (node.text? && node.text.strip.empty?) || node.comment? || (node.element? && node.name == "br")
  end

  def first_element(frag)
    frag.children.find { |n| n.element? || (n.text? && !n.text.strip.empty?) }
  end

  # Mutates `frag`; returns {cover:, dek:} it extracted.
  def extract(frag, title)
    out = {}
    first = first_element(frag)

    # Cover: leading <p> whose first meaningful child is an <img> (optionally
    # wrapped in a link), or a leading <figure> with an image.
    if first&.element? && %w(p figure).include?(first.name)
      img = first.at_css("img")
      lead = first.children.find { |n| !blank_node?(n) }
      lead_is_img = lead && (lead.name == "img" || (lead.name == "a" && lead.at_css("img") && lead.text.strip.empty?))
      if img && lead_is_img
        src = img["src"].to_s
        alt = img["alt"].to_s
        lead.remove
        caption_html = nil
        dek = nil
        if first.name == "figure"
          caption_html = first.at_css("figcaption")&.inner_html
        else
          first.children.each { |n| n.remove if n.element? && n.name == "br" }
          rest = first.inner_html.strip
          if rest.empty?
            nil
          elsif (em = first.at_css("> em")) && first.children.reject { |n| blank_node?(n) }.size == 1 && !credit?(em.text)
            dek = em.inner_html.strip
          else
            caption_html = rest.sub(/\A(<br\s*\/?>|\s)+/, "")
          end
        end
        first.remove
        # A following legacy caption span belongs to the cover.
        nxt = first_element(frag)
        span = nil
        if nxt&.element?
          span = nxt if nxt.name == "span" && nxt["class"].to_s.include?("figcaption_hack")
          span ||= nxt.at_css("> span.figcaption_hack") if nxt.name == "p" && nxt.text.strip == nxt.at_css("> span.figcaption_hack")&.text.to_s.strip
        end
        if span
          cap = span.inner_html.gsub(/\A(\s|<br\s*\/?>)+/, "").strip
          caption_html = cap unless cap.empty?
          (nxt.name == "p" ? nxt : span).remove
        elsif nxt&.element? && nxt.name == "p" && credit?(nxt.text) && nxt.text.length < 200 && caption_html.nil?
          caption_html = nxt.inner_html.strip
          nxt.remove
        end
        out[:cover] = { "src" => medium_resize(src), "alt" => alt, "caption" => caption_html }
        out[:dek] = dek if dek
      end
    end

    # Duplicated title as an in-body H1/H2, optionally followed by a subtitle.
    head = first_element(frag)
    if head&.element? && %w(h1 h2).include?(head.name) && title && norm(head.text) == norm(title)
      level = head.name[1].to_i
      head.remove
      sub = first_element(frag)
      if sub&.element? && sub.name == "h#{level + 1}" && !out[:dek]
        out[:dek] = sub.inner_html.strip
        sub.remove
      end
    end
    out
  end

  def normalise_headings(frag)
    heads = frag.css("h1, h2, h3, h4, h5, h6")
    return if heads.empty?
    min = heads.map { |h| h.name[1].to_i }.min
    shift = min - 2
    return if shift.zero?
    heads.each do |h|
      lvl = (h.name[1].to_i - shift).clamp(2, 6)
      h.name = "h#{lvl}"
    end
  end

  def enhance(frag)
    frag.css("img").each do |img|
      img["loading"] ||= "lazy"
      img["decoding"] ||= "async"
      img["src"] = medium_resize(img["src"]) if img["src"]
      img["alt"] ||= ""
    end
    # Medium-era "📝 Please Note" boxes were built as one-cell tables; turn
    # them into a semantic callout so they read as a note, not as data.
    frag.css("table").each do |t|
      head = t.at_css("thead")
      next unless head && head.text.strip.end_with?("Please Note")
      cell = t.at_css("tbody td")
      next unless cell
      aside = Nokogiri::XML::Node.new("aside", t.document)
      aside["class"] = "note"
      aside["role"] = "note"
      label = Nokogiri::XML::Node.new("p", t.document)
      label["class"] = "note__label"
      label.content = "Please Note"
      aside.add_child(label)
      body = Nokogiri::XML::Node.new("div", t.document)
      body["class"] = "note__body"
      cell.css("ul").each { |ul| ul.replace(ul.children) if ul.css("li").empty? }
      inner = cell.inner_html.strip
      body.inner_html = inner.start_with?("<p") ? inner : "<p>#{inner}</p>"
      aside.add_child(body)
      t.replace(aside)
    end
    frag.css("table").each do |t|
      next if t.parent && t.parent["class"].to_s.include?("table-wrap")
      next if t.ancestors("pre, .gist, .highlight").any?
      wrap = Nokogiri::XML::Node.new("div", t.document)
      wrap["class"] = "table-wrap"
      t.add_previous_sibling(wrap)
      wrap.add_child(t)
    end
    # Scrollable code must be reachable by keyboard (WCAG 2.1.1).
    frag.css("pre").each do |pre|
      pre["tabindex"] ||= "0"
    end
    frag.css("div.highlighter-rouge").each do |div|
      lang = div["class"].to_s[/language-([\w+-]+)/, 1]
      div["data-lang"] = lang if lang && !%w(plaintext text).include?(lang)
    end
    frag.css("a[target=_blank]").each do |a|
      rel = a["rel"].to_s.split
      a["rel"] = (rel | %w(noopener)).join(" ")
    end
    frag.css("iframe").each do |f|
      f["loading"] ||= "lazy"
      f["title"] ||= f["src"].to_s.include?("youtube") ? "YouTube video" : "Embedded content"
    end
  end

  def story?(doc)
    doc.respond_to?(:collection) && doc.collection && STORY_COLLECTIONS.include?(doc.collection.label)
  end

  def html_doc?(doc)
    doc.output_ext == ".html"
  end
end

Jekyll::Hooks.register :documents, :post_convert do |doc|
  next unless Editorial.html_doc?(doc)
  frag = Nokogiri::HTML::DocumentFragment.parse(doc.content)
  if Editorial.story?(doc)
    Editorial.extract(frag, doc.data["title"])
    Editorial.normalise_headings(frag)
  end
  Editorial.enhance(frag)
  doc.content = frag.to_html
end

Jekyll::Hooks.register :pages, :post_convert do |page|
  next unless page.output_ext == ".html" && page.content.include?("<")
  next unless page.respond_to?(:path) && page.path.end_with?(".md")
  frag = Nokogiri::HTML::DocumentFragment.parse(page.content)
  Editorial.enhance(frag)
  page.content = frag.to_html
end

module Editorial
  class Generator < Jekyll::Generator
    priority :low
    safe true

    def generate(site)
      md = site.find_converter_instance(Jekyll::Converters::Markdown)
      STORY_COLLECTIONS.each do |label|
        coll = site.collections[label]
        next unless coll
        coll.docs.each do |doc|
          html = md.convert(doc.content.to_s.gsub(/\{%.*?%\}/m, ""))
          frag = Nokogiri::HTML::DocumentFragment.parse(html)
          found = Editorial.extract(frag, doc.data["title"])
          if found[:cover]
            doc.data["cover"] ||= found[:cover]
            doc.data["image"] ||= found[:cover]["src"]
          end
          doc.data["dek"] ||= Nokogiri::HTML.fragment(found[:dek]).text.strip if found[:dek]
          if doc.data["description"].to_s.empty?
            desc = doc.data["dek"] || doc.data["summary"]
            desc ||= frag.css("p").map(&:text).find { |t| t.strip.length > 60 }
            doc.data["description"] = desc.to_s.strip.gsub(/\s+/, " ")[0, 240] if desc
          end
          words = frag.text.split.size
          doc.data["reading_minutes"] = [(words / 230.0).ceil, 1].max
        end
      end
      build_archive(site)
    end

    def bucket_for(doc)
      cats = Array(doc.data["categories"])
      BUCKETS[cats.first] || "other"
    end

    def build_archive(site)
      posts = site.posts.docs.sort_by(&:date)
      tips = site.collections["tips"]&.docs&.sort_by(&:date) || []
      items = posts.map do |d|
        { "t" => d.data["title"].to_s, "u" => d.url, "d" => d.date.strftime("%Y-%m-%d"),
          "y" => d.date.year, "b" => bucket_for(d), "k" => "essay" }
      end
      tip_items = tips.map do |d|
        { "t" => d.data["title"].to_s, "u" => d.url, "d" => d.date.strftime("%Y-%m-%d"),
          "y" => d.date.year, "b" => "tip", "k" => "tip" }
      end
      years = (items.map { |i| i["y"] }.min..[items.map { |i| i["y"] }.max, Time.now.year].min).to_a
      by_year = years.map do |y|
        row = items.select { |i| i["y"] == y }
        counts = %w(ds ml genai other).to_h { |b| [b, row.count { |i| i["b"] == b }] }
        { "year" => y, "count" => row.size, "buckets" => counts }
      end
      peak = by_year.max_by { |r| r["count"] }
      recent_from = years.last - 1
      recent = items.select { |i| i["y"] >= recent_from }
      first_genai = items.find { |i| i["b"] == "genai" }
      ds_early = items.select { |i| i["y"] <= years.first + 1 }
      before_cut = first_genai ? first_genai["y"] - 1 : years.last
      before = items.select { |i| i["y"] <= before_cut }
      site.data["archive"] = {
        "before_genai_year" => before_cut,
        "before_genai_total" => before.size,
        "before_genai_dsml" => before.count { |i| %w(ds ml).include?(i["b"]) },
        "items" => items,
        "tips" => tip_items,
        "years" => by_year,
        "total" => items.size,
        "tips_total" => tip_items.size,
        "first_year" => years.first,
        "last_year" => years.last,
        "peak_year" => peak["year"],
        "peak_count" => peak["count"],
        "early_ds" => ds_early.count { |i| i["b"] == "ds" },
        "early_total" => ds_early.size,
        "recent_from" => recent_from,
        "recent_total" => recent.size,
        "recent_genai" => recent.count { |i| i["b"] == "genai" },
        "first_genai_year" => first_genai && first_genai["y"],
        "genai_total" => items.count { |i| i["b"] == "genai" },
        "first_tip_year" => tip_items.first && tip_items.first["y"],
      }
    end
  end
end

# ---------------------------------------------------------------------------
# Isolated exports: legacy Jupyter / reveal.js exports ship global CSS (Bootstrap,
# reveal themes) that would restyle the whole site. Documents flagged with
# `isolate: true` are written to a standalone sibling document and embedded via
# a same-origin iframe that main.js sizes to its content.
module EditorialIsolate
  STASH = {}

  def self.frame_url(doc)
    doc.url.sub(/\.html\z/, "").sub(%r{/\z}, "") + "-notebook.html"
  end

  def self.slides?(doc)
    doc.data["isolate"] == "slides"
  end

  def self.page(doc, raw)
    title = doc.data["title"].to_s
    <<~HTML
      <!doctype html>
      <html lang="en">
      <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta name="robots" content="noindex">
      <link rel="canonical" href="#{doc.site.config['url']}#{doc.url}">
      <base target="_top">
      <title>#{CGI.escapeHTML(title)} — notebook</title>
      #{slides?(doc) ? "<style>html,body{margin:0;height:100%}</style>" : "<style>html,body{margin:0;background:#fff;height:auto!important;min-height:0!important}body{padding:16px;overflow-x:auto}</style>"}
      </head>
      <body>
      #{raw}
      </body>
      </html>
    HTML
  end
end

Jekyll::Hooks.register :documents, :pre_render do |doc|
  next unless doc.data["isolate"]
  EditorialIsolate::STASH[doc.url] = [doc, doc.content]
  src = EditorialIsolate.frame_url(doc)
  title = CGI.escapeHTML(doc.data["title"].to_s)
  doc.content = <<~HTML
    <div class="nb-embed">
    <iframe class="nb-frame#{EditorialIsolate.slides?(doc) ? ' nb-frame--slides' : ''}" src="#{doc.site.baseurl}#{src}" title="#{title} — notebook" loading="lazy"></iframe>
    <p class="nb-embed__open"><a href="#{doc.site.baseurl}#{src}">Open the notebook on its own page</a></p>
    </div>
  HTML
end

Jekyll::Hooks.register :site, :post_write do |site|
  EditorialIsolate::STASH.each_value do |doc, raw|
    path = File.join(site.dest, EditorialIsolate.frame_url(doc))
    FileUtils.mkdir_p(File.dirname(path))
    File.write(path, EditorialIsolate.page(doc, raw))
  end
  EditorialIsolate::STASH.clear
end
