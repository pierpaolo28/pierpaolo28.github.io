# frozen_string_literal: true

# Build-time semantic index for the archive.
#
# Runs once per Jekyll build using Ruby stdlib only (zero extra gems, zero
# model weights in Git, ~45-70 KB written only to _site/assets/data/semantic.json):
#
#   1. Extracts weighted unigrams and bigrams from every essay, tip, project,
#      publication and book note.
#   2. Computes L2-normalised TF-IDF vectors and a deterministic 24-dim Latent
#      Semantic Analysis (LSA) embedding via deflated power iteration on the
#      N x N document Gram matrix.
#   3. Attaches cross-collection `semantic_related` links (with shared concept
#      labels) and `semantic_revisited` links (for older essays revisited in
#      newer writing) to every document for static HTML rendering.
#   4. Lays out the home-page archive (essays + tips) as a 2D semantic
#      constellation (LSA spectral init + force-directed kNN refinement) and
#      writes _site/assets/data/semantic.json for interactive exploration in
#      assets/js/chart.js.

require "json"
require "fileutils"
require "nokogiri"

module EditorialSemantic
  COLLECTIONS = {
    "posts"        => "Essay",
    "tips"         => "Tip",
    "work"         => "Project",
    "books"        => "Book",
    "publications" => "Publication",
  }.freeze

  # Short domain acronyms preserved despite being 2-3 chars.
  ACRONYMS = %w[
    ai ml dl rl nlp llm rag adk mcp gcp aws sql gpu cpu api cli eeg ar vr
    iot cnn rnn svm pca gan xgb jax fde pm roi kpi ci cd ux ui db os k8s
    nlp llm api sdk onnx cuda bert gpt tpu
  ].each_with_object({}) { |w, h| h[w] = true }.freeze

  # Display casing overrides for readable concept pills.
  DISPLAY_CASE = {
    "ai" => "AI", "ml" => "ML", "dl" => "Deep Learning", "rl" => "RL",
    "nlp" => "NLP", "llm" => "LLM", "llms" => "LLMs", "rag" => "RAG",
    "adk" => "ADK", "mcp" => "MCP", "gcp" => "GCP", "aws" => "AWS",
    "sql" => "SQL", "gpu" => "GPU", "api" => "API", "cli" => "CLI",
    "eeg" => "EEG", "ar" => "AR", "vr" => "VR", "iot" => "IoT",
    "cnn" => "CNN", "rnn" => "RNN", "svm" => "SVM", "pca" => "PCA",
    "gan" => "GAN", "jax" => "JAX", "fde" => "FDE", "pm" => "PM",
    "onnx" => "ONNX", "bert" => "BERT", "gpt" => "GPT", "sdlc" => "SDLC",
    "pytorch" => "PyTorch", "tensorflow" => "TensorFlow", "scikit" => "scikit-learn",
    "sklearn" => "scikit-learn", "xgboost" => "XGBoost", "pandas" => "Pandas",
    "numpy" => "NumPy", "plotly" => "Plotly", "streamlit" => "Streamlit",
    "gradio" => "Gradio", "jupyter" => "Jupyter", "docker" => "Docker",
    "kubernetes" => "Kubernetes", "postgresql" => "PostgreSQL", "spark" => "Spark",
    "kafka" => "Kafka", "lora" => "LoRA", "openai" => "OpenAI", "gemini" => "Gemini",
    "google" => "Google", "python" => "Python", "julia" => "Julia",
    "javascript" => "JavaScript", "rshiny" => "R Shiny", "mlops" => "MLOps",
    "genai" => "Generative AI", "deepfake" => "Deepfake", "blockchain" => "Blockchain",
    "bitcoin" => "Bitcoin", "harbor" => "Harbor", "langchain" => "LangChain",
    "bigquery" => "BigQuery", "vertex" => "Vertex AI", "fastapi" => "FastAPI",
    "flask" => "Flask", "dash" => "Dash", "ray" => "Ray", "gke" => "GKE",
    "rpa" => "RPA", "uipath" => "UiPath", "k8s" => "Kubernetes",
  }.freeze

  # Common English & technical-blog boilerplate words excluded from similarity.
  STOPWORDS = %w[
    a about above across after again against all almost alone along already also
    although always am among an and another any anyone anything anywhere are
    around as ask at away back be became because become becomes been before
    being below between beyond both but by call came can cannot could did do
    does doing done down during each early either else enough especially etc
    even ever every everyone everything everywhere example examples few find
    first five for form found four from full further gave general get gets
    getting give given go goes going good got great had has have having he
    help her here hers herself him himself his how however i ie if important
    in include including indeed into is it its itself just keep kept know known
    large last later least less let like likely line little long look looking
    made make makes making many may maybe me might more most mostly much must
    my myself name near need needed needs never new next no non none nor not
    nothing now number of off often oh ok on once one only onto open or order
    other others our ours out over own page part particular per perhaps place
    please point possible present problem put quite rather really right said
    same saw say says second see seem seemed seems seen set several shall she
    should show showed shown shows side since six small so some someone
    something sometimes somewhere soon still such sure take taken taking tell
    ten than that the their theirs them themselves then there therefore these
    they thing things think third this those though three through thus time
    times to today together too took top toward towards try trying two under
    until up upon us use used useful uses using usually value values various
    very want wanted wants was way ways we well went were what whatever when
    where whether which while who whole whom whose why will with within without
    work working works would write written wrote year years yes yet you your
    yours yourself
    article articles blog blogs post posts section sections figure figures fig
    image images photo credit source link links github repository repo url http
    https www com org dev html css json file files code snippet output input
    data-set dataset datasets result results step steps tutorial guide introduction
    conclusion summary overview note notes read reading click button tab
    following shown below above previous next different similar simple easy
    common main key basic free open-source
    takeaway takeaways points quote quotes book books chapter chapters author
  ].each_with_object({}) { |w, h| h[w] = true }.freeze

  # Canonical concept normalisation so UK/US spellings and inflections align.
  SYNONYMS = {
    "modelling" => "model", "modeling" => "model", "models" => "model", "modelled" => "model",
    "optimisation" => "optimiz", "optimization" => "optimiz", "optimise" => "optimiz",
    "optimize" => "optimiz", "optimising" => "optimiz", "optimizing" => "optimiz",
    "visualisation" => "visualiz", "visualization" => "visualiz", "visualise" => "visualiz",
    "visualize" => "visualiz", "visualisations" => "visualiz", "visualizations" => "visualiz",
    "evaluating" => "eval", "evaluation" => "eval", "evaluations" => "eval", "evals" => "eval",
    "evaluate" => "eval", "evaluator" => "eval",
    "agents" => "agent", "agentic" => "agent",
    "causality" => "causal", "causation" => "causal",
    "embeddings" => "embed", "embedding" => "embed",
    "classifiers" => "classif", "classification" => "classif", "classifier" => "classif",
    "clustering" => "cluster", "clusters" => "cluster",
    "predictions" => "predict", "prediction" => "predict", "predictive" => "predict", "predicting" => "predict",
    "simulations" => "simulat", "simulation" => "simulat", "simulating" => "simulat", "simulate" => "simulat",
    "algorithms" => "algorithm", "algorithmic" => "algorithm",
    "networks" => "network", "neural" => "neural",
    "llms" => "llm", "transformers" => "transformer",
    "deployments" => "deploy", "deployment" => "deploy", "deploying" => "deploy", "deployed" => "deploy",
    "dashboards" => "dashboard", "notebooks" => "notebook",
    "features" => "feature", "datasets" => "dataset",
    "testing" => "test", "tests" => "test", "tested" => "test",
    "training" => "train", "trained" => "train",
    "tuning" => "tune", "finetuning" => "finetun", "fine-tuning" => "finetun",
    "startups" => "startup", "founders" => "founder", "investing" => "invest", "investment" => "invest",
    "investors" => "invest", "investor" => "invest",
    "products" => "product", "managers" => "manager", "management" => "manag",
    "kubernetes" => "kubernetes", "containers" => "container", "docker" => "docker",
    "streaming" => "stream", "streams" => "stream",
    "automating" => "automat", "automation" => "automat", "automated" => "automat",
    "compliance" => "complianc", "regulatory" => "regulat", "regulations" => "regulat",
    "cybersecurity" => "cybersecur", "security" => "secur", "privacy" => "privac",
    "federated" => "federat", "differential" => "differenti",
    "reinforcement" => "reinforc", "bayesian" => "bayesian", "statistical" => "statist",
    "statistics" => "statist", "probability" => "probabil", "probabilistic" => "probabil",
    "geospatial" => "geospati", "timeseries" => "time series",
    "augmenting" => "augment", "augmentation" => "augment",
    "hyperparameters" => "hyperparamet", "hyperparameter" => "hyperparamet",
    "autoencoders" => "autoencod", "autoencoder" => "autoencod",
    "recommendations" => "recommend", "recommender" => "recommend",
    "explainable" => "explain", "explainability" => "explain", "interpretability" => "interpret",
    "orchestration" => "orchestr", "orchestrating" => "orchestr",
    "monitoring" => "monitor", "observability" => "observ",
    "prompting" => "prompt", "prompts" => "prompt",
    "reasoning" => "reason", "inference" => "infer",
    "generative" => "generat",
  }.freeze

  STASH = {}

  module_function

  def stem(word)
    w = word.downcase
    return SYNONYMS[w] if SYNONYMS.key?(w)
    return w if w.length <= 4 || ACRONYMS[w]

    # Gentle suffix stripping (avoids over-stemming technical terms).
    s = w.dup
    if s.end_with?("ies") && s.length > 5
      s = s[0..-4] + "y"
    elsif s.end_with?("ing") && s.length > 6
      s = s[0..-4]
    elsif s.end_with?("tion") && s.length > 7
      s = s[0..-5]
    elsif s.end_with?("ment") && s.length > 7
      s = s[0..-5]
    elsif s.end_with?("ness") && s.length > 7
      s = s[0..-5]
    elsif s.end_with?("ed") && s.length > 5 && !s.end_with?("eed")
      s = s[0..-3]
    elsif s.end_with?("es") && s.length > 5 && s.match?(/(sh|ch|x|z|s)es\z/)
      s = s[0..-3]
    elsif s.end_with?("s") && !s.end_with?("ss", "us", "is") && s.length > 4
      s = s[0..-2]
    end
    SYNONYMS[s] || s
  end

  def strip_markdown(text)
    s = text.to_s.dup
    s.gsub!(/```[\s\S]*?```/, " ")
    s.gsub!(/~~~[\s\S]*?~~~/, " ")
    s.gsub!(/`[^`\n]+`/, " ")
    s.gsub!(/\{%[\s\S]*?%\}/, " ")
    s.gsub!(/\{\{[\s\S]*?\}\}/, " ")
    s.gsub!(/!\[[^\]]*\]\([^)]*\)/, " ")
    s.gsub!(/\[([^\]]+)\]\([^)]*\)/, '\1')
    s.gsub!(%r{https?://\S+}, " ")
    s.gsub!(/<script[\s\S]*?<\/script>/i, " ")
    s.gsub!(/<style[\s\S]*?<\/style>/i, " ")
    s.gsub!(/<[^>]+>/, " ")
    s.gsub!(/&[a-z#0-9]+;/i, " ")
    s
  end

  # Returns array of [stemmed_token, raw_display_word] pairs.
  def tokenize(text)
    out = []
    text.to_s.downcase.scan(/[a-z][a-z0-9+#-]{1,28}/) do |raw|
      w = raw.gsub(/\A-+|-+\z/, "")
      next if w.empty? || w.match?(/\A\d+\z/)
      if w.include?("-") && !SYNONYMS.key?(w)
        parts = w.split("-").reject(&:empty?)
        parts.each do |p|
          next if (p.length < 3 && !ACRONYMS[p]) || STOPWORDS[p]
          out << [stem(p), p]
        end
        next
      end
      next if (w.length < 3 && !ACRONYMS[w]) || STOPWORDS[w]
      out << [stem(w), w]
    end
    out
  end

  def format_display(term, display_counts)
    if term.include?(" ")
      term.split(" ").map { |p| format_display(p, display_counts) }.join(" ")
    else
      best = display_counts[term]&.max_by { |_, c| c }&.first || term
      DISPLAY_CASE[best] || DISPLAY_CASE[term] || best
    end
  end

  # Deterministic PRNG (xorshift32) for reproducible SVD and 2D layout.
  class RNG
    def initialize(seed = 28_042_026)
      @state = seed & 0xffff_ffff
      @state = 1 if @state.zero?
    end

    def next_f
      x = @state
      x ^= (x << 13) & 0xffff_ffff
      x ^= (x >> 17) & 0xffff_ffff
      x ^= (x << 5) & 0xffff_ffff
      @state = x
      (x.to_f / 0xffff_ffff)
    end
  end

  # Extracts top-k eigenpairs of symmetric NxN matrix `g` using deflated power iteration.
  def top_eigen(g, n, k)
    k = [k, n].min
    work = Array.new(n) { |i| g[i].dup }
    rng = RNG.new(2026_0502)
    vals = []
    vecs = []

    k.times do
      v = Array.new(n) { rng.next_f - 0.5 }
      # Orthogonalise against previously found eigenvectors
      vecs.each do |u|
        dot = 0.0
        n.times { |i| dot += v[i] * u[i] }
        n.times { |i| v[i] -= dot * u[i] }
      end
      norm = Math.sqrt(v.sum { |x| x * x })
      break if norm < 1e-10
      n.times { |i| v[i] /= norm }

      lambda_val = 0.0
      45.times do
        w = Array.new(n, 0.0)
        n.times do |i|
          row = work[i]
          acc = 0.0
          n.times { |j| acc += row[j] * v[j] }
          w[i] = acc
        end
        vecs.each do |u|
          dot = 0.0
          n.times { |i| dot += w[i] * u[i] }
          n.times { |i| w[i] -= dot * u[i] }
        end
        nrm = Math.sqrt(w.sum { |x| x * x })
        break if nrm < 1e-10
        diff = 0.0
        n.times do |i|
          nv = w[i] / nrm
          diff += (nv - v[i]).abs
          v[i] = nv
        end
        lambda_val = nrm
        break if diff < 1e-5
      end

      break if lambda_val < 1e-6

      # Rayleigh quotient sign check (PSD matrix should have positive eigenvalue)
      rq = 0.0
      n.times do |i|
        row = work[i]
        acc = 0.0
        n.times { |j| acc += row[j] * v[j] }
        rq += v[i] * acc
      end
      break if rq <= 1e-6

      # Canonical sign: largest-magnitude entry positive for deterministic orientation.
      max_i = (0...n).max_by { |i| v[i].abs }
      if v[max_i] < 0
        n.times { |i| v[i] = -v[i] }
      end

      vals << rq
      vecs << v

      # Deflate: work -= rq * v * v^T
      n.times do |i|
        vi = v[i] * rq
        row = work[i]
        n.times { |j| row[j] -= vi * v[j] }
      end
    end

    [vals, vecs]
  end

  # Force-directed kNN semantic layout initialised from top 2 LSA coordinates.
  def layout_2d(lsa_vecs, sim_matrix, indices)
    m = indices.size
    return {} if m.zero?

    # Initialise from first 2 LSA axes (with gentle jitter to break any ties).
    rng = RNG.new(13_371_993)
    xs = Array.new(m) { |a| (lsa_vecs[indices[a]][0] || 0.0) * 2.4 + (rng.next_f - 0.5) * 0.08 }
    ys = Array.new(m) { |a| (lsa_vecs[indices[a]][1] || 0.0) * 2.4 + (rng.next_f - 0.5) * 0.08 }

    # Precompute top-6 semantic neighbours within the constellation subset.
    knn = Array.new(m) do |a|
      row = sim_matrix[indices[a]]
      pairs = []
      m.times do |b|
        next if a == b
        s = row[indices[b]]
        pairs << [b, s] if s > 0.10
      end
      pairs.sort_by { |_, s| -s }.first(6)
    end

    # Force-directed refinement: pull semantic neighbours together, push all
    # dots gently apart so clusters separate cleanly with zero overlap.
    110.times do |iter|
      step = 0.16 * (1.0 - iter.to_f / 120.0)
      fx = Array.new(m, 0.0)
      fy = Array.new(m, 0.0)

      # All-pairs gentle repulsion (m ~ 125 => ~7,700 pairs, instant in Ruby)
      m.times do |a|
        xa = xs[a]
        ya = ys[a]
        ((a + 1)...m).each do |b|
          dx = xa - xs[b]
          dy = ya - ys[b]
          d2 = dx * dx + dy * dy + 0.008
          inv = 0.022 / d2
          rx = dx * inv
          ry = dy * inv
          fx[a] += rx
          fy[a] += ry
          fx[b] -= rx
          fy[b] -= ry
        end
      end

      # Semantic kNN springs
      m.times do |a|
        xa = xs[a]
        ya = ys[a]
        knn[a].each do |b, s|
          dx = xs[b] - xa
          dy = ys[b] - ya
          d = Math.sqrt(dx * dx + dy * dy + 1e-6)
          target = 0.14 + (1.0 - [s, 0.95].min) * 0.55
          force = (d - target) * (0.28 + s * 0.85)
          ax = (dx / d) * force
          ay = (dy / d) * force
          fx[a] += ax
          fy[a] += ay
        end
        # Weak gravity toward origin to prevent outlier drift
        fx[a] -= xa * 0.04
        fy[a] -= ya * 0.04
      end

      m.times do |a|
        mag = Math.sqrt(fx[a] * fx[a] + fy[a] * fy[a])
        cap = [step, mag].min
        next if mag < 1e-8
        xs[a] += (fx[a] / mag) * cap
        ys[a] += (fy[a] / mag) * cap
      end
    end

    # Normalise into [0.06, 0.94] preserving aspect spread cleanly.
    min_x, max_x = xs.minmax
    min_y, max_y = ys.minmax
    span_x = [max_x - min_x, 1e-6].max
    span_y = [max_y - min_y, 1e-6].max

    coords = {}
    m.times do |a|
      nx = 0.07 + 0.86 * ((xs[a] - min_x) / span_x)
      ny = 0.09 + 0.82 * ((ys[a] - min_y) / span_y)
      coords[indices[a]] = [nx.round(4), ny.round(4)]
    end
    coords
  end

  class Generator < Jekyll::Generator
    # Run after Editorial::Generator (:low) so covers, deks, reading_minutes
    # and site.data["archive"] are already computed.
    priority :lowest
    safe true

    def generate(site)
      STASH.clear
      docs = collect_docs(site)
      return if docs.size < 4

      display_counts = Hash.new { |h, k| h[k] = Hash.new(0) }
      raw_tfs = docs.map { |entry| extract_terms(entry, display_counts) }

      # Document frequency across corpus
      df = Hash.new(0)
      raw_tfs.each do |tf|
        tf.each_key { |term| df[term] += 1 }
      end

      n = docs.size
      max_df = (n * 0.65).floor
      # Keep terms appearing in >= 2 docs and <= 65% of docs (bigrams also >= 2)
      vocab = df.select { |_, c| c >= 2 && c <= max_df }.keys
      return if vocab.empty?

      idf = {}
      vocab.each { |t| idf[t] = Math.log((n + 1.0) / (df[t] + 1.0)) + 1.0 }

      # L2-normalised TF-IDF sparse vectors
      tfidf = raw_tfs.map do |tf|
        vec = {}
        norm2 = 0.0
        tf.each do |term, weight|
          next unless idf.key?(term)
          # Boost informative bigrams slightly
          w = (1.0 + Math.log(weight)) * idf[term] * (term.include?(" ") ? 1.2 : 1.0)
          vec[term] = w
          norm2 += w * w
        end
        if norm2 > 0
          inv = 1.0 / Math.sqrt(norm2)
          vec.transform_values! { |v| v * inv }
        end
        vec
      end

      # Gram matrix G = X * X^T (exact TF-IDF cosine similarity matrix)
      tfidf_sim = Array.new(n) { Array.new(n, 0.0) }
      n.times do |i|
        tfidf_sim[i][i] = 1.0
        vi = tfidf[i]
        next if vi.empty?
        ((i + 1)...n).each do |j|
          vj = tfidf[j]
          next if vj.empty?
          small, big = vi.size < vj.size ? [vi, vj] : [vj, vi]
          dot = 0.0
          small.each { |k, v| b = big[k]; dot += v * b if b }
          tfidf_sim[i][j] = dot
          tfidf_sim[j][i] = dot
        end
      end

      # Truncated SVD / LSA via top-24 eigenpairs of G
      vals, vecs = EditorialSemantic.top_eigen(tfidf_sim, n, 24)
      k_dim = vals.size
      lsa = Array.new(n) do |i|
        z = Array.new(k_dim) { |d| Math.sqrt(vals[d]) * vecs[d][i] }
        nrm = Math.sqrt(z.sum { |x| x * x })
        nrm > 1e-8 ? z.map { |x| x / nrm } : z
      end

      # Hybrid semantic similarity: 0.62 LSA + 0.38 TF-IDF
      sim = Array.new(n) { Array.new(n, 0.0) }
      n.times do |i|
        sim[i][i] = 1.0
        zi = lsa[i]
        ((i + 1)...n).each do |j|
          zj = lsa[j]
          ldot = 0.0
          k_dim.times { |d| ldot += zi[d] * zj[d] }
          ldot = 0.0 if ldot < 0.0
          s = 0.62 * ldot + 0.38 * tfidf_sim[i][j]
          sim[i][j] = s
          sim[j][i] = s
        end
      end

      attach_bridges(docs, tfidf, sim, display_counts)
      build_constellation_json(site, docs, tfidf, lsa, sim, display_counts)
    end

    private

    def collect_docs(site)
      out = []
      COLLECTIONS.each do |label, kind|
        (site.collections[label]&.docs || []).each do |doc|
          next if doc.data["redirect_to"] || doc.data["sitemap"] == false
          out << {
            doc: doc,
            collection: label,
            kind: kind,
            url: doc.url,
            title: Nokogiri::HTML.fragment(doc.data["title"].to_s).text.strip,
            year: doc.respond_to?(:date) && doc.date ? doc.date.year : nil,
            date: doc.respond_to?(:date) && doc.date ? doc.date.strftime("%Y-%m-%d") : nil,
          }
        end
      end
      out
    end

    def extract_terms(entry, display_counts)
      doc = entry[:doc]
      tf = Hash.new(0.0)

      add = lambda do |text, weight|
        toks = EditorialSemantic.tokenize(text)
        toks.each do |st, raw|
          tf[st] += weight
          display_counts[st][raw] += 1
        end
        # Meaningful bigrams from adjacent tokens
        (0...(toks.size - 1)).each do |i|
          a, b = toks[i][0], toks[i + 1][0]
          next if a == b
          bg = "#{a} #{b}"
          tf[bg] += weight * 0.75
        end
      end

      add.call(entry[:title], 4.5)
      cats = Array(doc.data["categories"]) + Array(doc.data["tags"])
      add.call(cats.join(" "), 3.0) unless cats.empty?

      summary = [doc.data["dek"], doc.data["summary"], doc.data["description"]].compact.join(" ")
      add.call(summary, 2.0) unless summary.strip.empty?

      # Skip raw multi-MB HTML notebooks; their title/summary/tags still index cleanly.
      raw = doc.content.to_s
      if !doc.data["isolate"] && raw.bytesize <= 300_000
        headings = raw.scan(/^\#{1,3}\s+(.+)$/).flatten.join(" ")
        add.call(headings, 2.0) unless headings.empty?
        body = EditorialSemantic.strip_markdown(raw)
        # Cap very long essays so one massive post doesn't skew norms.
        body = body[0, 18_000] if body.length > 18_000
        add.call(body, 1.0)
      end

      tf
    end

    def shared_concepts(vi, vj, display_counts, limit = 2)
      shared = []
      vi.each do |term, wi|
        wj = vj[term]
        next unless wj
        # Prefer informative bigrams slightly over bare unigrams when close
        boost = term.include?(" ") ? 1.25 : 1.0
        shared << [term, wi * wj * boost]
      end
      shared.sort_by! { |_, score| -score }

      # Prefer distinct concepts (avoid repeating any root word already shown).
      picked = []
      used_words = {}
      shared.each do |term, _|
        parts = term.split(" ")
        next if parts.any? { |p| used_words[p] }
        label = EditorialSemantic.format_display(term, display_counts)
        next if picked.any? { |p| p.downcase == label.downcase }
        picked << label
        parts.each { |p| used_words[p] = true }
        break if picked.size >= limit
      end
      picked
    end

    def attach_bridges(docs, tfidf, sim, display_counts)
      n = docs.size
      n.times do |i|
        me = docs[i]
        candidates = []
        n.times do |j|
          next if i == j
          s = sim[i][j]
          next if s < 0.11
          # Slight penalty if identical title across e.g. publication & essay still useful, keep!
          candidates << [j, s]
        end
        candidates.sort_by! { |_, s| -s }

        # Select 4 bridges: up to 2 cross-collection gems (when similarity >= 0.16)
        # alongside the strongest overall matches, ordered by score.
        chosen = []
        cross = candidates.select { |j, s| docs[j][:collection] != me[:collection] && s >= 0.16 }
        same  = candidates.select { |j, _| docs[j][:collection] == me[:collection] }

        # Pick top 2 same-collection + up to 2 cross-collection (or fill from best remaining)
        same.first(2).each { |c| chosen << c }
        cross.first(2).each { |c| chosen << c }
        if chosen.size < 4
          chosen_ids = chosen.map(&:first)
          candidates.each do |c|
            next if chosen_ids.include?(c[0])
            chosen << c
            chosen_ids << c[0]
            break if chosen.size >= 4
          end
        end
        chosen.sort_by! { |_, s| -s }

        bridges = chosen.first(4).map do |j, s|
          other = docs[j]
          d = other[:doc]
          cover = d.data["cover"].is_a?(Hash) ? d.data["cover"]["src"] : nil
          if !cover && d.data["featured-img"]
            cover = "/assets/img/posts/#{d.data['featured-img']}_md.#{d.data['img-type'] || 'jpg'}"
          end
          why = shared_concepts(tfidf[i], tfidf[j], display_counts, 2)
          {
            "title" => other[:title],
            "url" => other[:url],
            "kind" => other[:kind],
            "collection" => other[:collection],
            "date" => other[:date],
            "year" => other[:year],
            "reading_minutes" => d.data["reading_minutes"],
            "cover" => cover,
            "score" => s.round(3),
            "why" => why,
          }
        end
        me[:doc].data["semantic_related"] = bridges

        # "Revisited later": for older essays (<= 2023), surface a strong newer essay (>= 2 years later).
        if me[:collection] == "posts" && me[:year] && me[:year] <= 2023
          newer = candidates.find do |j, s|
            o = docs[j]
            o[:collection] == "posts" && o[:year] && (o[:year] - me[:year]) >= 2 && s >= 0.24
          end
          if newer
            j, s = newer
            o = docs[j]
            me[:doc].data["semantic_revisited"] = {
              "title" => o[:title],
              "url" => o[:url],
              "year" => o[:year],
              "score" => s.round(3),
              "why" => shared_concepts(tfidf[i], tfidf[j], display_counts, 2),
            }
          end
        end
      end
    end

    def build_constellation_json(site, docs, tfidf, lsa, sim, display_counts)
      archive = site.data["archive"]
      return unless archive

      # Match the exact node order of chart.js: essays followed by tips in archive years.
      years = archive["years"].map { |y| y["year"] }
      chart_urls = archive["items"].map { |it| it["u"] } +
                   archive["tips"].select { |it| years.include?(it["y"]) }.map { |it| it["u"] }

      idx_by_url = {}
      docs.each_with_index { |d, i| idx_by_url[d[:url]] = i }

      chart_doc_indices = chart_urls.map { |u| idx_by_url[u] }
      valid_indices = chart_doc_indices.compact
      return if valid_indices.size < 4

      coords = EditorialSemantic.layout_2d(lsa, sim, valid_indices)

      # Map doc index -> chart node index (0...chart_urls.size)
      chart_pos_by_doc = {}
      chart_doc_indices.each_with_index { |di, ci| chart_pos_by_doc[di] = ci if di }

      nodes = chart_doc_indices.map.with_index do |di, ci|
        unless di && coords[di]
          next { "x" => 0.5, "y" => 0.5, "n" => [], "t" => [], "c" => [] }
        end

        # Top 4 semantic neighbours inside the chart constellation (score >= 0.20)
        nbrs = []
        valid_indices.each do |dj|
          next if dj == di
          s = sim[di][dj]
          next if s < 0.20
          nbrs << [chart_pos_by_doc[dj], s.round(3)]
        end
        nbrs.sort_by! { |_, s| -s }

        # Top 14 compact terms (stemmed) + weights for instant client-side semantic search
        # plus top 3 clean human-readable concept tags.
        top_terms = tfidf[di].sort_by { |_, w| -w }.first(14)
        terms = top_terms.map { |term, w| [term, w.round(3)] }
        concepts = []
        used = {}
        top_terms.each do |term, _|
          parts = term.split(" ")
          next if parts.all? { |p| used[p] }
          label = EditorialSemantic.format_display(term, display_counts)
          next if concepts.any? { |c| c.downcase == label.downcase }
          concepts << label
          parts.each { |p| used[p] = true }
          break if concepts.size >= 3
        end

        x, y = coords[di]
        entry = docs[di]
        {
          "x" => x,
          "y" => y,
          "u" => entry[:url],
          "title" => entry[:title],
          "k" => entry[:kind],
          "yr" => entry[:year],
          "m" => entry[:doc].data["reading_minutes"] || 4,
          "n" => nbrs.first(4),
          "t" => terms,
          "c" => concepts,
        }
      end

      # Compute subtle thematic region anchors (centroids of each topic bucket + tips).
      bucket_meta = [
        ["genai", "Generative AI & Agents"],
        ["ml",    "Machine & Deep Learning"],
        ["ds",    "Data Science & Engineering"],
        ["other", "Strategy & Foundations"],
      ]
      all_chart_items = archive["items"] + archive["tips"].select { |it| years.include?(it["y"]) }
      regions = bucket_meta.filter_map do |bucket, label|
        pts = []
        all_chart_items.each_with_index do |it, ci|
          next unless it["b"] == bucket && nodes[ci]
          pts << [nodes[ci]["x"], nodes[ci]["y"]]
        end
        next if pts.size < 3
        # Trimmed mean (drop farthest 20% outliers) so label sits cleanly over cluster core.
        cx = pts.sum(&:first) / pts.size
        cy = pts.sum(&:last) / pts.size
        core = pts.sort_by { |px, py| (px - cx)**2 + (py - cy)**2 }.first([(pts.size * 0.75).ceil, 3].max)
        lx = (core.sum(&:first) / core.size).round(3)
        ly = (core.sum(&:last) / core.size).round(3)
        { "b" => bucket, "label" => label, "x" => lx, "y" => ly }
      end

      # Compact cross-collection entries (projects, books, publications) so
      # constellation search, blog study tracks, and services advisor can surface them too.
      extras = []
      docs.each_with_index do |entry, di|
        next if %w[posts tips].include?(entry[:collection])
        top_terms = tfidf[di].sort_by { |_, w| -w }.first(12)
        nbrs = []
        valid_indices.each do |dj|
          s = sim[di][dj]
          nbrs << [chart_pos_by_doc[dj], s.round(3)] if s >= 0.22
        end
        nbrs.sort_by! { |_, s| -s }
        words = entry[:doc].content.to_s.split.size
        mins = entry[:doc].data["reading_minutes"] || [(words / 230.0).ceil, 2].max.clamp(2, 12)
        extras << {
          "t" => entry[:title],
          "u" => entry[:url],
          "k" => entry[:kind],
          "y" => entry[:year],
          "m" => mins,
          "w" => top_terms.map { |term, w| [term, w.round(3)] },
          "n" => nbrs.first(3),
        }
      end

      payload = {
        "v" => 1,
        "synonyms" => SYNONYMS,
        "regions" => regions,
        "nodes" => nodes,
        "extras" => extras,
      }
      STASH["/assets/data/semantic.json"] = JSON.generate(payload)
    end
  end
end

Jekyll::Hooks.register :site, :post_write do |site|
  EditorialSemantic::STASH.each do |url, body|
    path = File.join(site.dest, url)
    FileUtils.mkdir_p(File.dirname(path))
    File.write(path, body)
  end
end
