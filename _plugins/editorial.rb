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
#    serves smaller copies of large images and labels code blocks.

require "nokogiri"
require "cgi"
require "fileutils"
require "json"
require "uri"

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

  # Legacy Medium CDN URLs (cdn-images-1.medium.com/max/N/<id>) are served from
  # Medium's current CDN instead (miro.medium.com/v2/resize:fit:N/<id>), which
  # never upscales past the original and isn't rate-limited like the old host.
  MEDIUM_LEGACY = %r{\Ahttps?://cdn-images-1\.medium\.com/max/(\d+)/(.+)\z}.freeze

  def medium_url(src, width)
    m = src.to_s.match(MEDIUM_LEGACY)
    m ? "https://miro.medium.com/v2/resize:fit:#{width}/#{m[2]}" : src
  end

  # Storyblok-hosted images requested at quality(100) are several times heavier
  # than quality(80) with no visible difference at article sizes.
  STORYBLOK_Q100 = %r{\A(https://a\.storyblok\.com/.+filters:[^ ]*?)quality\(100\)}.freeze

  def medium_resize(src)
    src = src.to_s.sub(STORYBLOK_Q100, '\\1quality(80)')
    m = src.match(MEDIUM_LEGACY)
    m ? medium_url(src, [m[1].to_i, MEDIUM_MAX].min) : src
  end

  # Set from the site once it is read: the source folder (to find local image
  # copies) and _data/image_dims.json.
  class << self
    attr_accessor :source, :dims
  end

  # A local image may have smaller copies next to it, named by width
  # (chart.png -> chart-700.png, chart-1400.png), as script/medium-images.mjs
  # writes them. Returns { 700 => "/…/chart-700.png", … } for those that exist.
  LOCAL_RESPONSIVE = %r{\A(/[^?#"]+)\.(png|jpe?g|webp)\z}i.freeze

  def local_variants(src)
    m = src.to_s.match(LOCAL_RESPONSIVE)
    return {} unless m && Editorial.source
    SRCSET_WIDTHS.each_with_object({}) do |w, found|
      path = "#{m[1]}-#{w}.#{m[2]}"
      found[w] = path if File.file?(File.join(Editorial.source, path))
    end
  end

  # srcset for a local image with copies: the copies plus the full image at
  # its natural width. Default src is the 1400px copy if there is one (enough
  # for a text column on a 2x screen); returns nil when there's nothing to offer.
  def local_srcset(src, natural)
    variants = local_variants(src)
    return nil if variants.empty?
    set = variants.map { |w, path| "#{path} #{w}w" }
    set << "#{src} #{natural}w" if natural.to_i.positive?
    [variants[1400] || src, set.join(", ")]
  end

  # The cover a layout renders above the article. An animation with a video
  # copy (x.mp4, or x.gif next to x.mp4) plays as a video, with its poster
  # frame as the still image used by listings and social cards.
  def cover_for(src, alt, caption)
    cover = { "src" => medium_resize(src), "alt" => alt, "caption" => caption }
    d = dims_for(Editorial.dims, src)
    cover["width"], cover["height"] = d.map(&:to_i) if d
    anim = src.match(%r{\A(/[^?#"]+)\.(mp4|gif)\z}i)
    if anim && Editorial.source && File.file?(File.join(Editorial.source, "#{anim[1]}.mp4"))
      cover["video"] = "#{anim[1]}.mp4"
      poster = "#{anim[1]}.poster.jpg"
      cover["src"] = poster if File.file?(File.join(Editorial.source, poster))
    elsif (local = local_srcset(src, d&.first))
      cover["src"], cover["srcset"] = local
      cover["sizes"] = SIZES["wide"]
    end
    cover
  end

  # Images still on Medium's CDN work, but readers' browsers then contact
  # Medium. The build names any page that has some left.
  MEDIUM_IMG = %r{<img[^>]+src="https?://(?:cdn-images-1|miro)\.medium\.com/}.freeze

  def warn_medium(html, path)
    n = html.to_s.scan(MEDIUM_IMG).size
    Jekyll.logger.warn "Medium images:", "#{path} has #{n} on Medium's CDN; run npm run medium-images" if n.positive?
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
        out[:cover] = cover_for(src, alt, caption_html)
        out[:dek] = dek if dek
      end
    end

    # Duplicated title as an in-body H1/H2, optionally followed by a subtitle.
    head = first_element(frag)
    if head&.element? && %w(h1 h2).include?(head.name) && title && norm(head.text) == norm(title)
      level = head.name[1].to_i
      head.remove
      sub = first_element(frag)
      # Guest posts put a "Please Note" box between the title and the subtitle.
      if sub&.element? && sub.name == "table" && sub.at_css("thead")&.text.to_s.strip.end_with?("Please Note")
        sub = sub.xpath("following-sibling::*").first
      end
      # A Medium subtitle is either the only heading at its level (sections
      # sit deeper) or is followed straight away by a higher-level section
      # heading. If the next heading shares its level it is itself a section
      # heading ("Introduction", "Set-Up", …) and must stay.
      next_head = sub&.element? ? sub.xpath("following-sibling::*[self::h1 or self::h2 or self::h3 or self::h4 or self::h5 or self::h6]").first : nil
      sub_level = sub&.element? && sub.name.match?(/\Ah[1-6]\z/) ? sub.name[1].to_i : 0
      subtitle = frag.css(sub&.name.to_s).size == 1 ||
                 (next_head && next_head.name[1].to_i < sub_level && sub.text.split.size >= 4)
      # Usually one level below the title, sometimes two (# title, ### subtitle).
      if [level + 1, level + 2].include?(sub_level) && !out[:dek] && subtitle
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

  # libxml2 caps text nodes at 10,000,000 bytes unless HUGE is set, and it
  # truncates silently. Some project pages inline multi-MB scripts (Plotly),
  # so always parse with HUGE.
  PARSE_OPTIONS = Nokogiri::XML::ParseOptions::DEFAULT_HTML | Nokogiri::XML::ParseOptions::HUGE

  def parse(html)
    Nokogiri::HTML4::DocumentFragment.parse(html.to_s, "UTF-8", PARSE_OPTIONS)
  end

  # --- Figure sizing ---------------------------------------------------------
  # Image-only paragraphs/figures are "figures". Each gets intrinsic width/height
  # (from _data/image_dims.json, written by script/image-dims.mjs) and a size:
  #   explicit:  {: .wide} / {: .full} / {: .narrow} on the paragraph or image
  #   automatic: large landscape images (>= WIDE_MIN px, ratio >= WIDE_RATIO) go wide
  # Front matter `images: text` turns the automatic rule off for a page.
  WIDE_MIN = 1200
  WIDE_RATIO = 1.2
  SIZES = {
    "text" => "(min-width: 46rem) 43rem, calc(100vw - 2.5rem)",
    "wide" => "(min-width: 76rem) 72rem, calc(100vw - 2.5rem)",
    "full" => "100vw",
  }.freeze
  SRCSET_WIDTHS = [700, 1400, 2400].freeze

  def dims_for(dims, src)
    return nil unless dims && src
    key = src.start_with?("/") ? File.expand_path(src.split(/[?#]/).first, "/") : src
    d = dims[src] || dims[key]
    d if d.is_a?(Array) && d.size == 2 && d.all? { |v| v.to_i.positive? }
  end

  def figure_container(img)
    holder = img.parent && img.parent.name == "a" ? img.parent : img
    box = holder.parent
    return nil unless box && %w(p figure).include?(box.name)
    others = box.children.reject { |n| n == holder || blank_node?(n) }
    return box if box.name == "p" && others.empty?
    return box if box.name == "figure" && others.all? { |n| n.name == "figcaption" }
    return to_figure(box, holder, others) if box.name == "p" && caption_nodes?(box, holder, others)
    nil
  end

  # Medium-era captions live in the image's paragraph, after a <br>:
  #   <p><img><br><span class="figcaption_hack">…</span></p>  or  <p><img><br><em>…</em></p>
  def caption_nodes?(box, holder, others)
    return false unless box.children.index(holder) < box.children.index(others.first)
    return true if others.all? { |n| n.element? && (n["class"].to_s.include?("figcaption_hack") || n.name == "em") }
    # Plain text straight after the image that repeats its alt text is its caption.
    img = holder.name == "img" ? holder : holder.at_css("img")
    others.size == 1 && others.first.text? && img && !img["alt"].to_s.strip.empty? &&
      norm(others.first.text) == norm(img["alt"])
  end

  def to_figure(box, holder, others)
    fig = Nokogiri::XML::Node.new("figure", box.document)
    fig["class"] = box["class"] if box["class"]
    cap = Nokogiri::XML::Node.new("figcaption", box.document)
    cap.inner_html = others.map { |n| n.text? ? CGI.escapeHTML(n.text) : n.inner_html }.join(" ").strip
    # A caption that repeats the alt text would be read twice by screen readers.
    img = holder.name == "img" ? holder : holder.at_css("img")
    img["alt"] = "" if img && !img["alt"].to_s.strip.empty? && norm(img["alt"]) == norm(cap.text)
    fig.add_child(holder)
    fig.add_child(cap)
    box.replace(fig)
    fig
  end

  def size_figures(frag, dims, auto: true)
    frag.css("img").each do |img|
      next if img.ancestors("table, li, pre, .nb-embed").any?
      src = img["src"].to_s
      d = dims_for(dims, src)
      box = figure_container(img)
      if d && !img["width"]
        w, h = d.map(&:to_i)
        img["width"] = w.to_s
        img["height"] = h.to_s
      end
      next unless box
      classes = (box["class"].to_s.split + img["class"].to_s.split)
      size =
        if classes.include?("full") then "full"
        elsif classes.include?("wide") then "wide"
        elsif classes.include?("narrow") then "text"
        elsif auto && d && d[0].to_i >= WIDE_MIN && d[0].to_f / d[1].to_f >= WIDE_RATIO then "wide"
        else "text"
        end
      box["class"] = (box["class"].to_s.split - %w(wide full narrow) + ["fig", "fig--#{size}"]).uniq.join(" ")
      img["class"] = (img["class"].to_s.split - %w(wide full narrow)).join(" ")
      img.remove_attribute("class") if img["class"].empty?
      if src.match?(MEDIUM_LEGACY)
        natural = d ? d[0].to_i : src[%r{/max/(\d+)/}, 1].to_i
        widths = SRCSET_WIDTHS.select { |x| x < natural }
        widths << [natural, SRCSET_WIDTHS.last].min if widths.empty? || natural.between?(widths.last + 1, SRCSET_WIDTHS.last)
        img["srcset"] = widths.uniq.map { |x| "#{medium_url(src, x)} #{x}w" }.join(", ")
        img["sizes"] = SIZES[size]
      elsif d && (local = local_srcset(src, d[0]))
        img["src"], img["srcset"] = local
        img["sizes"] = SIZES[size]
      end
    end
  end

  # Headings may only go one level deeper at a time (h2 -> h3, never h2 -> h4),
  # so the outline stays valid for screen readers and the contents list. A
  # clamped heading keeps its original look through an `is-hN` class.
  def fix_heading_jumps(frag)
    prev = 1 # the page title (h1) is rendered by the layout
    frag.css("h1, h2, h3, h4, h5, h6").each do |h|
      next if h.ancestors("pre, table, .nb-embed, blockquote").any?
      lvl = h.name[1].to_i
      if lvl > prev + 1
        h["class"] = (h["class"].to_s.split | ["is-h#{lvl}"]).join(" ")
        lvl = prev + 1
        h.name = "h#{lvl}"
      end
      prev = lvl
    end
  end

  def enhance(frag)
    fix_heading_jumps(frag)
    frag.css("img").each do |img|
      img["loading"] ||= "lazy"
      img["decoding"] ||= "async"
      img["src"] = medium_resize(img["src"]) if img["src"]
      # Images outside figures (tables, lists) get the 1400px copy, if any.
      img["src"] = local_variants(img["src"])[1400] || img["src"] if img["src"] && !img["srcset"]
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
      gate_embed(f)
    end
    # X/Twitter widgets set cookies; the quoted tweet stays readable without them.
    frag.css("script[src*='platform.twitter.com']").each do |sc|
      sc["data-src"] = sc["src"]
      sc.remove_attribute("src")
      %w(async defer charset).each { |a| sc.remove_attribute(a) }
      sc["type"] = "text/plain"
      sc["data-consent"] = "embeds"
    end
  end

  # Third-party players that set cookies. YouTube becomes a click-to-play
  # facade (privacy-enhanced youtube-nocookie.com, loaded only on click); the
  # rest wait for consent behind a placeholder with a direct link.
  YOUTUBE_EMBED = %r{\Ahttps?://(?:www\.)?youtube(?:-nocookie)?\.com/embed/([\w-]{6,})}.freeze
  plotly = ["Plotly", ->(u) { u.sub(/\.embed\z/, "") }]
  GATED_EMBEDS = {
    "open.spotify.com" => ["Spotify", ->(u) { u.sub(%r{/embed(?:-podcast)?/}, "/").sub(/\?.*\z/, "") }],
    "www.linkedin.com" => ["LinkedIn", ->(u) { u.sub("/embed/feed/", "/feed/") }],
    "prezi.com" => ["Prezi", ->(u) { u.sub(%r{/embed/?\z}, "/") }],
    "plot.ly" => plotly,
    "plotly.com" => plotly,
    "chart-studio.plotly.com" => plotly,
    "datawrapper.dwcdn.net" => ["Datawrapper", ->(u) { u }],
    "datapane.com" => ["Datapane", ->(u) { u.sub(%r{/embed/?\z}, "/") }],
    "public.tableau.com" => ["Tableau", ->(u) { u.sub(/\?.*\z/, "") }],
  }.freeze

  def gate_embed(f)
    src = f["src"].to_s
    if (m = src.match(YOUTUBE_EMBED))
      id = m[1]
      title = f["title"] == "YouTube video" ? "YouTube video" : "#{f['title']} — YouTube video"
      f.replace(Nokogiri::HTML4::DocumentFragment.parse(
        %(<a class="yt-facade" href="https://www.youtube.com/watch?v=#{id}" data-yt="#{id}" target="_blank" rel="noopener">) +
        %(<img src="https://i.ytimg.com/vi/#{id}/hqdefault.jpg" alt="#{CGI.escapeHTML(title)}" loading="lazy" decoding="async" width="480" height="360">) +
        %(<span class="yt-facade__play">Play video</span></a>)
      ))
      return
    end
    src = "https:#{src}" if src.start_with?("//")
    host = src[%r{\Ahttps?://([^/]+)}, 1]
    provider, page_for = GATED_EMBEDS[host]
    return unless provider
    f["data-consent-src"] = src
    f.remove_attribute("src")
    link = page_for.call(src)
    gate = Nokogiri::HTML4::DocumentFragment.parse(
      %(<div class="embed-gate" data-provider="#{provider}"><div class="embed-gate__ph">) +
      %(<p>This content is loaded from #{provider}, which may set its own cookies.</p>) +
      %(<p class="btn-row"><button type="button" class="btn" data-consent-once>Load #{provider}</button> ) +
      %(<button type="button" class="btn" data-consent-allow>Always allow</button></p>) +
      %(<p class="consent-note">“Always allow” loads embeds, comments and chat on every page. Change it any time in <button type="button" class="link-button" data-consent-open>Cookie settings</button>.</p>) +
      %(<p><a class="arrow-link" href="#{CGI.escapeHTML(link)}" target="_blank" rel="noopener">Open on #{provider}</a></p>) +
      %(</div></div>)
    ).children.first
    f.replace(gate)
    gate.add_child(f)
  end

  def story?(doc)
    doc.respond_to?(:collection) && doc.collection && STORY_COLLECTIONS.include?(doc.collection.label)
  end

  def html_doc?(doc)
    doc.output_ext == ".html"
  end

  # Large animated GIFs are served as video: a GIF with a sibling .mp4 (made
  # from it, see CONTRIBUTING.md) is replaced by a muted, looping <video> that
  # main.js plays only while on screen. The GIF itself stays published, so
  # any outside page embedding its URL keeps working. An image pointing
  # straight at an .mp4 (as script/medium-images.mjs writes them) is treated
  # the same way.
  GIF_LOCAL = %r{\A(?:https?://(?:www\.)?ppiconsulting\.dev)?(/[^?#"]+)\.(?:gif|mp4)\z}i.freeze

  def gif_videos(frag, source, page_url = "/")
    frag.css("img").each do |img|
      src_attr = img["src"].to_s
      next unless src_attr.match?(/\.(gif|mp4)\z/i)
      # Relative paths ("../../assets/x.gif") resolve against the page URL.
      unless src_attr.start_with?("/") || src_attr.match?(%r{\Ahttps?://}i)
        src_attr = (URI.join("https://ppiconsulting.dev#{page_url}", src_attr).path rescue next)
      end
      m = src_attr.match(GIF_LOCAL) or next
      base = m[1]
      next unless File.file?(File.join(source, "#{base}.mp4"))
      doc = img.document
      video = Nokogiri::XML::Node.new("video", doc)
      video["class"] = img["class"] if img["class"]
      %w(width height).each { |a| video[a] = img[a] if img[a] }
      unless video["width"]
        # GIF logical screen size: little-endian width/height at bytes 6-9.
        head = File.binread(File.join(source, "#{base}.gif"), 10) rescue nil
        if head && head.bytesize == 10 && head.start_with?("GIF")
          w, h = head.byteslice(6, 4).unpack("v2")
          video["width"], video["height"] = w.to_s, h.to_s
        end
      end
      %w(muted loop playsinline controls).each { |a| video[a] = "" }
      video["preload"] = "none"
      poster = "#{base}.poster.jpg"
      video["poster"] = poster if File.file?(File.join(source, poster))
      alt = img["alt"].to_s.strip
      video["aria-label"] = alt.empty? ? "Animation" : alt
      video["data-gif"] = ""
      src = Nokogiri::XML::Node.new("source", doc)
      src["src"] = "#{base}.mp4"
      src["type"] = "video/mp4"
      video.add_child(src)
      # Shown only by browsers that cannot play video.
      fallback = Nokogiri::XML::Node.new("a", doc)
      fallback["href"] = File.file?(File.join(source, "#{base}.gif")) ? "#{base}.gif" : "#{base}.mp4"
      fallback.content = "View the animation"
      video.add_child(fallback)
      img.replace(video)
    end
  end
end

Jekyll::Hooks.register :site, :post_read do |site|
  Editorial.source = site.source
  Editorial.dims = site.data["image_dims"]
end

Jekyll::Hooks.register :documents, :post_convert do |doc|
  next unless Editorial.html_doc?(doc)
  Editorial.warn_medium(doc.content, doc.relative_path)
  frag = Editorial.parse(doc.content)
  if Editorial.story?(doc)
    Editorial.extract(frag, doc.data["title"])
    Editorial.normalise_headings(frag)
  end
  Editorial.size_figures(frag, doc.site.data["image_dims"], auto: doc.data["images"] != "text")
  Editorial.enhance(frag)
  Editorial.gif_videos(frag, doc.site.source, doc.url)
  doc.content = frag.to_html
end

Jekyll::Hooks.register :pages, :post_convert do |page|
  next unless page.output_ext == ".html" && page.content.include?("<")
  next unless page.respond_to?(:path) && page.path.end_with?(".md")
  Editorial.warn_medium(page.content, page.path)
  frag = Editorial.parse(page.content)
  Editorial.enhance(frag)
  Editorial.gif_videos(frag, page.site.source, page.url)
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
          # Without a `title:` in front matter Jekyll titleizes the filename
          # ("Aws For Machine Learning Engineers"); the article's own heading
          # ("AWS for Machine Learning Engineers") is the real title.
          if doc.data["title"].to_s.empty? || doc.data["title"] == Jekyll::Utils.titleize_slug(doc.data["slug"].to_s)
            probe = Editorial.parse(html)
            Editorial.extract(probe, nil)
            head = Editorial.first_element(probe)
            if head&.element? && %w(h1 h2).include?(head.name)
              real = head.text.gsub(/\s+/, " ").strip
              doc.data["title"] = real unless real.empty?
            end
          end
          frag = Editorial.parse(html)
          found = Editorial.extract(frag, doc.data["title"])
          if found[:cover]
            doc.data["cover"] ||= found[:cover]
            doc.data["image"] ||= found[:cover]["src"]
          end
          doc.data["dek"] ||= Nokogiri::HTML.fragment(found[:dek]).text.strip if found[:dek]
          if doc.data["description"].to_s.empty?
            desc = doc.data["dek"] || doc.data["summary"]
            desc ||= frag.css("p").map(&:text).find { |t| t.strip.length > 60 }
            doc.data["description"] = EditorialSEO.cap(desc, 240) if desc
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

# ---------------------------------------------------------------------------
# Share cards. Every content page gets a 1200x630 card rendered by
# script/og-cards.mjs into assets/img/og/<slug>.jpg. This generator:
#   1. points page.image (used by jekyll-seo-tag for og:image/twitter:image)
#      at the page's card when it exists, else the cover, else the site default;
#   2. publishes /og-manifest.json, which the card script renders from.
# Opt a page out with `og_card: false`.
module EditorialShare
  COLLECTIONS = {
    "posts" => "Essay", "tips" => "Tip", "work" => "Project",
    "publications" => "Publications & Talks", "books" => "Book notes",
  }.freeze
  SKIP_PAGES = %w(/ /404.html).freeze

  def self.slug(url)
    s = url.to_s.sub(/\.html\z/, "").gsub(%r{\A/+|/+\z}, "").gsub(/[^A-Za-z0-9_-]+/, "-")
    s.empty? ? "home" : s
  end

  class Generator < Jekyll::Generator
    priority :lowest
    safe true

    def generate(site)
      items = []
      default = site.config["image"] && { "path" => site.config["image"], "width" => 1200, "height" => 630, "alt" => site.config["title"].to_s }
      targets = []
      COLLECTIONS.each do |label, kind|
        (site.collections[label]&.docs || []).each { |d| targets << [d, kind] }
      end
      site.pages.each do |p|
        p.data["image"] ||= default if p.output_ext == ".html" # home, 404 etc. share the site card
        next unless p.output_ext == ".html" && p.data["title"] && !p.data["redirect_to"]
        next if SKIP_PAGES.include?(p.url) || p.data["sitemap"] == false
        targets << [p, nil]
      end

      targets.each do |doc, kind|
        next if doc.data["og_card"] == false
        url = doc.url
        slug = EditorialShare.slug(url)
        title = Nokogiri::HTML.fragment(doc.data["title"].to_s).text.strip
        cats = Array(doc.data["categories"]) + Array(doc.data["tags"])
        kicker =
          if kind == "Essay" || kind == "Project" then [kind, cats.first].compact.join(" · ")
          elsif kind then kind
          else (doc.data["eyebrow"] || doc.data["nav"] || "").to_s
          end
        cover = doc.data["cover"].is_a?(Hash) ? doc.data["cover"]["src"] : nil
        if !cover && doc.data["featured-img"]
          cover = "/assets/img/posts/#{doc.data['featured-img']}_md.#{doc.data['img-type'] || 'jpg'}"
        end
        card = "/assets/img/og/#{slug}.jpg"
        if File.exist?(File.join(site.source, card))
          doc.data["image"] = { "path" => card, "width" => 1200, "height" => 630, "alt" => title }
        elsif !doc.data["image"]
          doc.data["image"] = cover || default
        end
        items << { "slug" => slug, "url" => url, "kicker" => Nokogiri::HTML.fragment(kicker).text,
                   "title" => title, "cover" => cover,
                   "date" => doc.respond_to?(:date) && doc.date && kind ? doc.date.strftime("%Y") : nil }
      end

      manifest = Jekyll::PageWithoutAFile.new(site, site.source, "", "og-manifest.json")
      manifest.content = JSON.pretty_generate(items)
      manifest.data["layout"] = nil
      manifest.data["sitemap"] = false
      site.pages << manifest
    end
  end
end

# {{ 2928 | thousands }} -> "2,928"
module EditorialFilters
  def thousands(input)
    input.to_i.to_s.reverse.scan(/\d{1,3}/).join(",").reverse
  end

  # Rounded down to two significant figures, never overstating:
  # {{ 2928 | approx }} -> "2,900+", {{ 1031 | approx }} -> "1,000+", {{ 3000 | approx }} -> "3,000"
  def approx(input)
    n = input.to_i
    return n.to_s if n < 100
    step = 10**(n.to_s.length - 2)
    floor = (n / step) * step
    thousands(floor) + (floor < n ? "+" : "")
  end

  # Compact form for the facts row, matching "1.5M+": {{ 2578 | compact }} -> "2.5K+"
  def compact(input)
    n = input.to_i
    return approx(n) if n < 1000
    unit, div = n >= 1_000_000 ? ["M", 1_000_000] : ["K", 1000]
    tenths = (n * 10) / div
    value = tenths % 10 == 0 ? (tenths / 10).to_s : format("%.1f", tenths / 10.0)
    value + unit + (tenths * div / 10 < n ? "+" : "")
  end
end
Liquid::Template.register_filter(EditorialFilters)

# ---------------------------------------------------------------------------
# Search metadata. Runs after jekyll-seo-tag has rendered the <head>:
#   * <title>: drops the " | Site" suffix when the full title would be truncated
#     in results (> 65 chars), and disambiguates titles shared by two pages;
#   * description / og:description / twitter:description capped at 160 chars on
#     a word boundary (seo-tag otherwise falls back to a whole first paragraph);
#   * pages without a description use their dek.
# Visible page copy is never changed.
module EditorialSEO
  TITLE_MAX = 65
  DESC_MAX = 160
  KIND = EditorialShare::COLLECTIONS

  def self.cap(text, max = DESC_MAX)
    t = CGI.unescapeHTML(text.to_s).gsub(/\s+/, " ").strip
    return t if t.length <= max
    cut = t[0, max - 1]
    cut = cut.sub(/\s+\S*\z/, "") if cut.include?(" ")
    cut.sub(/[\s,;:.\-–—]+\z/, "") + "…"
  end

  def self.html_page?(item)
    item.output_ext == ".html" && item.output.to_s.include?("</head>")
  end

  class Generator < Jekyll::Generator
    priority :lowest
    safe true

    def generate(site)
      site.pages.each do |p|
        next unless p.output_ext == ".html"
        p.data["description"] = p.data["dek"] if p.data["description"].to_s.empty? && p.data["dek"]
      end
      # Titles shared by two indexable pages get their section appended.
      items = site.pages.select { |p| p.output_ext == ".html" && p.data["title"] && !p.data["redirect_to"] }
      KIND.each_key { |label| items.concat((site.collections[label]&.docs || []).reject { |d| d.data["redirect_to"] }) }
      items.group_by { |i| Nokogiri::HTML.fragment(i.data["title"].to_s).text.strip.downcase }.each_value do |group|
        next if group.size < 2
        group.each do |i|
          label = i.respond_to?(:collection) && i.collection ? i.collection.label : nil
          next if label == "posts" # essays keep the plain title
          i.data["seo_title_kind"] = KIND[label] || i.data["eyebrow"] || i.data["nav"]
        end
      end
    end
  end

  def self.rewrite(item)
    out = item.output
    head_end = out.index("</head>")
    return unless head_end
    head = out[0...head_end]
    site_title = item.site.config["title"].to_s
    head = head.sub(%r{<title>(.*?)</title>}m) do
      full = CGI.unescapeHTML(Regexp.last_match(1).strip)
      base, sep, suffix = full.rpartition(" | ")
      base, suffix = full, "" if sep.empty?
      base = "#{base} · #{item.data['seo_title_kind']}" if item.data["seo_title_kind"] && suffix == site_title
      title = suffix.empty? ? base : "#{base} | #{suffix}"
      title = base if title.length > TITLE_MAX && suffix == site_title && base != site_title
      "<title>#{CGI.escapeHTML(title)}</title>"
    end
    head = head.gsub(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")([^"]*)(")/) do
      "#{Regexp.last_match(1)}#{CGI.escapeHTML(cap(Regexp.last_match(2)))}#{Regexp.last_match(3)}"
    end
    item.output = head + out[head_end..]
  end
end

Jekyll::Hooks.register [:pages, :documents], :post_render do |item|
  EditorialSEO.rewrite(item) if EditorialSEO.html_page?(item)
end

# ---------------------------------------------------------------------------
# Markdown copies for AI agents and readers-as-tools. Every article in the
# content collections is also published as clean Markdown next to its page
# (/blog/x/ -> /blog/x/index.md, /Projects/p.html -> /Projects/p.md), linked
# from the page with <link rel="alternate" type="text/markdown"> and listed in
# /llms.txt. Large HTML exports (notebooks, interactive plots) are skipped.
module EditorialMarkdown
  COLLECTIONS = EditorialShare::COLLECTIONS.keys
  MAX_BYTES = 400_000
  STASH = {}

  def self.url_for(doc)
    doc.url.end_with?("/") ? "#{doc.url}index.md" : doc.url.sub(/\.html\z/, "") + ".md"
  end

  def self.eligible?(doc)
    raw = doc.content.to_s
    !doc.data["isolate"] && !doc.data["redirect_to"] && doc.data["sitemap"] != false &&
      raw.bytesize <= MAX_BYTES && !raw.lstrip.start_with?("<")
  end

  def self.clean(raw, site_url)
    s = raw.dup
    s.gsub!(/\{\{\s*["']([^"']+)["']\s*\|\s*(?:relative|absolute)_url\s*\}\}/) { Regexp.last_match(1) }
    s.gsub!(/\{%-?\s*raw\s*-?%\}|\{%-?\s*endraw\s*-?%\}/, "")
    s.gsub!(/\{%.*?%\}/m, "")
    s.gsub!(/\{\{.*?\}\}/m, "")
    s.gsub!(/<!--end_excerpt-->/, "")
    s.gsub!(/(\]\(|src="|href=")\/(?!\/)/) { "#{Regexp.last_match(1)}#{site_url}/" }
    s.gsub!(%r{https?://cdn-images-1\.medium\.com/max/\d+/([^\s)"']+)}) { "https://miro.medium.com/v2/resize:fit:1400/#{Regexp.last_match(1)}" }
    s.gsub!(/\n{3,}/, "\n\n")
    s.strip
  end

  def self.document(doc)
    site = doc.site
    url = site.config["url"].to_s
    title = Nokogiri::HTML.fragment(doc.data["title"].to_s).text.strip
    meta = ["Source: #{url}#{doc.url}"]
    meta << "Published: #{doc.date.strftime('%Y-%m-%d')}" if doc.respond_to?(:date) && doc.date
    meta << "Author: #{site.config.dig('author', 'name')}"
    desc = [doc.data["description"], doc.data["summary"]].map { |v| v.to_s.strip }.find { |v| !v.empty? }.to_s
    out = +"# #{title}\n\n"
    out << "> #{EditorialSEO.cap(desc, 300)}\n\n" unless desc.empty?
    out << meta.join("  \n") << "\n\n---\n\n"
    out << clean(doc.content.to_s, url) << "\n"
  end

  class Generator < Jekyll::Generator
    priority :lowest
    safe true

    def generate(site)
      STASH.clear
      COLLECTIONS.each do |label|
        (site.collections[label]&.docs || []).each do |doc|
          next unless EditorialMarkdown.eligible?(doc)
          doc.data["markdown_url"] = EditorialMarkdown.url_for(doc)
          STASH[doc.data["markdown_url"]] = EditorialMarkdown.document(doc)
        end
      end
    end
  end
end

Jekyll::Hooks.register :site, :post_write do |site|
  EditorialMarkdown::STASH.each do |url, body|
    path = File.join(site.dest, url)
    FileUtils.mkdir_p(File.dirname(path))
    File.write(path, body)
  end
end
