// The domains the stack inventory groups dependencies by, in match order: the first pattern that matches a package
// name (npm name, Go module path, PyPI name, crate, or Maven group:artifact) wins. A package no pattern matches goes
// to "other", and the agent assigns it in the assessment file (radar.mjs). Data only.
// To add a domain or a library, add it here; order matters, since the first match wins. The UI framework
// names come from ecosystems.mjs, the one list of them.
import { nameAlternation, UI_FRAMEWORKS } from './ecosystems.mjs';

export const DOMAINS = [
  ['lint-format', 'Lint and format', /eslint|prettier|stylelint|oxlint|oxfmt|biome|commitlint|lint-staged|husky|lefthook|golangci|^ruff$|^black$|flake8|^mypy$|pylint|clippy|checkstyle|spotless|cspell|publint|^knip$|^pre-commit|^pyright$|^tox(?:-|$)/],
  ['testing', 'Testing', /vitest|^jest$|^@jest\/|mocha|^chai$|@testing-library|@vue\/test-utils|playwright|cypress|testify|gomock|mockery|sqlmock|testcontainers|pytest|hypothesis|mockito|junit|assertj|proptest|rstest|mockall|^insta$|^msw$|happy-dom|jsdom|ginkgo|gomega|miniredis|^nock$|supertest|^go-cmp$|google\/go-cmp|^assert_cmd$|^predicates$|^pretty_assertions$|^tempfile$|^serial_test$|^expect-test$/],
  ['build', 'Build and bundling', /^@types\/|^vite$|^@vitejs\/|vite-plugin|^webpack|^rollup|^@rollup\/|esbuild|rolldown|^tsup$|^turbo$|^typescript$|^@babel\/|^unplugin|postcss|tailwindcss|autoprefixer|^sass$|^less$|^@swc\/|vue-tsc|^tsx$|^nx$|^tsdown$|^unbuild$|^vue-tsc$|^cross-env$|^rimraf$|^npm-run-all|^concurrently$|^setuptools$|^hatchling$|^maturin$|^cc$|^build$|^execa$|^find-up$|^get-port$|^is-ci$|^pkg-types$|^@manypkg\/|^@pnpm\/|^@changesets\/|^@jspm\/|^globals$|^cz-git$|^czg$|^circular-dependency-scanner$|^sass-embedded$|^@tsdown\/|^nitropack$|golang\.org\/x\/tools|^cargo_metadata$|^syn$|^quote$|^proc-macro2$|^prettyplease$/],
  ['ui-framework', 'UI framework', new RegExp('^(?:' + nameAlternation([...UI_FRAMEWORKS, '@vue/shared']) + ')$')],
  ['ui-components', 'UI components', /antdv|ant-design|^antd$|element-plus|naive-ui|vuetify|^@radix-ui\/|radix-vue|reka-ui|shadcn|@headlessui|primevue|^vant$|tdesign|^@mui\/|@chakra-ui|^vxe-|^@vben\/|@floating-ui|vue-draggable|sortablejs|^@tanstack\/vue-table|^@tanstack\/react-table|^vaul|^embla|^nprogress$|^vue-sonner$|^tippy\.js$|^vue-tippy$|^viewerjs$|^vue-input-otp$|^vue-json-pretty$|^watermark-js|^@unovis\//],
  ['icons-styles', 'Icons and styling', /iconify|lucide|fontawesome|^unocss|^@unocss|class-variance-authority|tailwind-merge|^clsx$|^classnames$|^@ctrl\/tinycolor|^theme-colors|^tw-animate-css$/],
  ['routing', 'Routing', /vue-router|react-router|^@tanstack\/(?:vue-|react-)?router/],
  ['state', 'State and server cache', /^pinia|^vuex$|redux|zustand|mobx|jotai|^@tanstack\/(?:vue-|react-)?query|^swr$|^@vueuse\/core$|^@tanstack\/vue-store$|^secure-ls$/],
  ['http-client', 'HTTP client', /^axios$|^ky$|^ofetch$|^got$|node-fetch|^undici$|superagent|go-resty|imroc\/req|^requests$|^httpx$|^aiohttp$|^reqwest$|okhttp|retrofit|hashicorp\/go-retryablehttp|golang\.org\/x\/net$/],
  ['http-server', 'HTTP server and routing', /^express$|^koa$|^fastify$|^hono$|^@nestjs\/|gin-gonic|labstack\/echo|gofiber|go-chi|gorilla\/mux|^flask$|^django$|^fastapi$|^starlette$|^uvicorn$|^gunicorn$|actix-web|^axum$|^rocket$|spring-boot-starter-web|cloudwego\/hertz|gin-contrib|^asgiref$|^werkzeug$/],
  ['realtime', 'Realtime (SSE and WebSocket)', /websocket|socket\.io|^ws$|eventsource|fetch-event-source|^sse|gorilla\/websocket|coder\/websocket|nhooyr\.io\/websocket|r3labs\/sse|tungstenite/],
  ['query-orm', 'Queries and ORM', /prisma|drizzle|typeorm|sequelize|^knex$|kysely|mikro-orm|gorm\.io|^gorm$|sqlc|jmoiron\/sqlx|^sqlx$|entgo|uptrace\/bun|sqlalchemy|^peewee$|tortoise|^diesel$|sea-orm|hibernate|mybatis|jooq|squirrel|go-jet|^bob$|stephenafamo\/bob|pg_query_go|go-pgquery/],
  ['database-driver', 'Database drivers', /^pg$|^postgres$|^mysql2?$|sqlite|jackc\/pg|lib\/pq|go-sql-driver|psycopg|asyncpg|pymysql|tokio-postgres|rusqlite|org\.postgresql|mysql-connector|pgvector|mongo/],
  ['migrations', 'Schema migrations', /golang-migrate|pressly\/goose|ariga\.io\/atlas|^alembic$|flyway|liquibase|^refinery$|dbmate|^umzug$/],
  ['cache-kv', 'Cache and key-value', /redis|^ioredis$|rueidis|memcache|ristretto|bigcache|freecache|^keyv$|^lru-cache$|hashicorp\/golang-lru|^cachetools$|^moka$/],
  ['queue-jobs', 'Queues, jobs and scheduling', /^bull|asynq|machinery|riverqueue|^celery$|^rq$|dramatiq|kafka|sarama|nats|amqp|rabbitmq|sqs|robfig\/cron|go-co-op\/gocron|node-cron|croner|apscheduler/],
  ['logging', 'Logging', /winston|^pino|bunyan|loglevel|consola|uber\.org\/zap|go\.uber\.org\/zap|zerolog|logrus|^slog|loguru|structlog|^tracing$|^tracing-subscriber$|env_logger|log4j|logback|slf4j|^log$/],
  ['observability', 'Metrics, tracing and errors', /opentelemetry|prometheus|sentry|datadog|^otel|jaeger|newrelic|pprof/],
  ['config', 'Configuration', /dotenv|spf13\/viper|envconfig|caarlos0\/env|koanf|pydantic-settings|^figment$|^config$|^convict$|joho\/godotenv|^cleanenv$/],
  ['validation', 'Validation and schemas', /^zod$|^yup$|^joi$|valibot|^ajv|class-validator|go-playground\/validator|ozzo-validation|^pydantic$|marshmallow|^validator$|^garde$|^jsonschema$|santhosh-tekuri\/jsonschema|vee-validate|async-validator|^zod-defaults$|eino-contrib\/jsonschema/],
  ['auth', 'Auth and crypto', /jsonwebtoken|^jose$|passport|golang-jwt|jwt|oauth2|casbin|bcrypt|argon2|authlib|pyjwt|x\/crypto|crypto-js|^jsencrypt|^nanoid$|^uuid$|google\/uuid|gofrs\/uuid|oklog\/ulid|^cryptography$|^itsdangerous$|emmansun\/gmsm|dchest\/captcha/],
  ['date-time', 'Dates and times', /^dayjs$|^moment|date-fns|^luxon$|@internationalized\/date|temporal|carbon|^arrow$|pendulum|^chrono|^time$|^jiff$/],
  ['ai-llm', 'AI and LLM', /openai|anthropic|langchain|cloudwego\/eino|^eino|ollama|^@ai-sdk|^ai$|llama|transformers|tiktoken|go-openai|genai|dashscope|volcengine/],
  ['cloud-sdk', 'Cloud provider SDKs', /alibabacloud|aliyun(?!.*oss)|^@aws-sdk\/(?!client-s3)|^boto3$|google-cloud|^@google-cloud\/|azure/],
  ['object-storage', 'Object storage and files', /aws-sdk.*s3|client-s3|^ali-oss$|aliyun-oss|aliyun\/aliyun-oss|minio|cloud\.google\.com\/go\/storage|^boto3$|^multer$|^tus|^@uppy|object_store/],
  ['documents', 'Documents and rich text', /docx|^pdf|pdfjs|pdf-lib|xlsx|exceljs|sheetjs|mammoth|unidoc|excelize|tiptap|prosemirror|^@?lexical|^@?slate(?:-|\/|$)|codemirror|monaco|quill|^marked$|markdown|turndown|goldmark|^dompurify$|sanitize-html|bluemonday|jszip|html-to|^@eigenpal|^docxgo|gooxml|^yjs$|^y-|^archiver$|^cheerio$|^html-minifier|^markstream-vue$/],
  ['images-media', 'Images and media', /^sharp$|imaging|^jimp$|^pillow$|image-rs|^image$|bimg|ffmpeg|exif|qrcode|^html2canvas|^canvas$|golang\.org\/x\/image|^resvg$|^usvg$|^tiny-skia$|^fontdb$/],
  ['charts', 'Charts and graphics', /echarts|chart\.js|^d3|^three$|@antv|^mermaid$|^vue-echarts$/],
  ['i18n', 'Internationalisation', /i18n|^@intlify|^fluent|go-i18n|^babel$|golang\.org\/x\/text|go-playground\/locales|universal-translator/],
  ['rpc-api', 'API contracts and RPC', /grpc|protobuf|connectrpc|^@connectrpc|^@trpc|graphql|openapi|swagger|^oapi-codegen|kin-openapi|^tonic$|^prost$/],
  ['concurrency', 'Concurrency and resilience', /x\/sync|errgroup|^p-limit$|^p-queue$|^p-retry$|^async$|^tokio$|^rayon$|^futures$|sony\/gobreaker|cenkalti\/backoff|avast\/retry-go|^tenacity$|x\/time|golang\.org\/x\/time/],
  ['serialization', 'Serialization', /json-iterator|goccy\/go-json|bytedance\/sonic|^serde|msgpack|yaml|toml|^superjson$|^devalue$|^orjson$|^json-bigint$|^lossless-json$|^bincode$|^flate2$|zstd|brotli|^pako$|^fflate$/],
  ['templating', 'Templates', /^jinja2$|^markupsafe$|mustache|handlebars|^ejs$|nunjucks|^tera$|askama|minijinja|pongo2/],
  ['docs-site', 'Documentation sites', /^sphinx|^mkdocs|docusaurus|vitepress|typedoc|^mdbook|^alabaster$|^docutils$|^pallets-sphinx/],
  ['errors', 'Error handling', /^anyhow$|^thiserror$|^eyre$|^color-eyre$|^snafu$|pkg\/errors|cockroachdb\/errors/],
  ['cli', 'Command line', /spf13\/cobra|urfave\/cli|^commander$|^yargs$|^cac$|^click$|^typer$|^clap$|^argparse$|^inquirer|^@clack|^prompts$|^chalk$|^picocolors$|^kleur$|^ora$|^ansi_term$|^colored$|^termcolor$|^rich$|^console$|^nu-ansi-term$|^ansi_colours$|^terminal-colorsaurus$|^minus$|^wild$|^shell-words$|^clircle$|^bugreport$|^etcetera$|^execute$|^wait-timeout$|^crossterm$|^ratatui$/],
  ['text', 'Text processing', /^regex$|^globset$|^grep-|^unicode-|^encoding_rs$|^content_inspector$|^syntect$|^aho-corasick$|^memchr$|^bstr$/],
  ['utilities', 'General utilities', /lodash|es-toolkit|underscore|ramda|radash|samber\/lo|^@vueuse\/|^toolz$|^itertools$|golang\.org\/x\/exp|^defu$|^klona$|^dequal$|^fast-deep-equal$|^radashi$|^qs$|^once_cell$|^indexmap$|^semver$|^path_abs$|^walkdir$|^gix$/],
];

export const OTHER = ['other', 'Other (assign in the assessment)'];

export function domainOf(name) {
  for (const [id, , re] of DOMAINS) if (re.test(name)) return id;
  return OTHER[0];
}

export const DOMAIN_TITLES = Object.fromEntries([...DOMAINS.map(([id, title]) => [id, title]), OTHER]);
