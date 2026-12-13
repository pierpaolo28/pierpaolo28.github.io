source "https://rubygems.org"

ruby ">= 3.1"

gem "jekyll", "~> 4.3"

group :jekyll_plugins do
  gem "jekyll-sitemap",   "~> 1.4"
  gem "jekyll-seo-tag",   "~> 2.8"
  gem "jemoji",           "~> 0.13"
  gem "jekyll-feed",      "~> 0.17"
  gem "jekyll-redirect-from", "~> 0.16"
end

gem "webrick", "~> 1.8"
gem "nokogiri", ">= 1.16"   # used by _plugins/editorial.rb

# Windows / JRuby only
gem "tzinfo", ">= 1", "< 3", platforms: [:mingw, :x64_mingw, :mswin, :jruby]
gem "tzinfo-data",         platforms: [:mingw, :x64_mingw, :mswin, :jruby]
gem "wdm", "~> 0.1.1",     platforms: [:mingw, :x64_mingw, :mswin]
gem "http_parser.rb",      platforms: [:jruby]
