# Local development image. Builds natively on Intel and Apple Silicon.
FROM ruby:3.3-alpine

RUN apk add --no-cache build-base libffi-dev libxml2-dev libxslt-dev git gcompat

WORKDIR /site

COPY Gemfile Gemfile.lock ./
RUN bundle config set --local deployment false && bundle install --jobs 4

COPY . .

EXPOSE 4000 35729
CMD ["bundle", "exec", "jekyll", "serve", "--host", "0.0.0.0", "--port", "4000", "--livereload", "--force_polling"]
