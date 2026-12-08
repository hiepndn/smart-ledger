data "external_schema" "gorm" {
  program = [
    "go",
    "run",
    "-mod=mod",
    "ariga.io/atlas-provider-gorm",
    "load",
    "--path", "./internal/repository/postgres/model",
    "--dialect", "postgres",
  ]
}

data "composite_schema" "app" {
  schema "public" {
    url = data.external_schema.gorm.url
  }
  schema "public" {
    url = "file://db/schema/extra.sql"
  }
}

env "gorm" {
  src = data.composite_schema.app.url
  // Ephemeral Postgres for migrate diff (requires Docker).
  dev = "docker://postgres/16/dev?search_path=public"
  migration {
    dir              = "file://db/migrations"
    revisions_schema = "public"
  }
  // Supabase ships auth/storage/realtime schemas; we only own public.
  exclude = [
    "auth",
    "storage",
    "realtime",
    "supabase_functions",
    "extensions",
    "graphql",
    "graphql_public",
    "vault",
    "pgsodium",
    "pgbouncer",
    "cron",
    "net",
    "pgmq",
  ]
  format {
    migrate {
      diff = "{{ sql . \"  \" }}"
    }
  }
}
