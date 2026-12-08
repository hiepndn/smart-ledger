package config

import (
	"fmt"
	"os"
	"time"

	"github.com/caarlos0/env/v11"
	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv string `env:"APP_ENV" envDefault:"development"`
	// PORT is used by Render. Locally you can set PORT or omit (defaults to 8080).
	HTTPPort int `env:"PORT" envDefault:"8080"`

	DatabaseURL string `env:"DATABASE_URL,required"`
	// Optional direct (non-pooler) URL for Atlas migrations against Supabase.
	DatabaseDirectURL string `env:"DATABASE_DIRECT_URL"`

	CORSOrigins []string `env:"CORS_ORIGINS" envDefault:"http://localhost:5173"`

	JWTAccessSecret  string        `env:"JWT_ACCESS_SECRET,required"`
	JWTRefreshSecret string        `env:"JWT_REFRESH_SECRET,required"`
	AccessTTL        time.Duration `env:"ACCESS_TTL" envDefault:"15m"`
	RefreshTTL       time.Duration `env:"REFRESH_TTL" envDefault:"720h"`
	CookieDomain     string        `env:"COOKIE_DOMAIN" envDefault:"localhost"`
	CookieSecure     bool          `env:"COOKIE_SECURE" envDefault:"false"`

	GoogleClientID     string `env:"GOOGLE_CLIENT_ID"`
	GoogleClientSecret string `env:"GOOGLE_CLIENT_SECRET"`
	// Must match the Vite/FE origin so Set-Cookie lands on the app host (proxy /auth).
	GoogleRedirectURL string `env:"GOOGLE_REDIRECT_URL" envDefault:"http://localhost:5173/auth/google/callback"`
	FEOrigin          string `env:"FE_ORIGIN" envDefault:"http://localhost:5173"`

	S3Endpoint       string `env:"S3_ENDPOINT"`
	S3Region         string `env:"S3_REGION" envDefault:"auto"`
	S3Bucket         string `env:"S3_BUCKET"`
	S3AccessKey      string `env:"S3_ACCESS_KEY"`
	S3SecretKey      string `env:"S3_SECRET_KEY"`
	S3ForcePathStyle bool   `env:"S3_FORCE_PATH_STYLE" envDefault:"true"`

	VAPIDPublicKey  string `env:"VAPID_PUBLIC_KEY"`
	VAPIDPrivateKey string `env:"VAPID_PRIVATE_KEY"`
	VAPIDSubject    string `env:"VAPID_SUBJECT" envDefault:"mailto:admin@smartsplit.local"`

	// SMTP — when SMTP_HOST is set, transactional mail is sent for real; otherwise logged.
	SMTPHost     string `env:"SMTP_HOST"`
	SMTPPort     int    `env:"SMTP_PORT" envDefault:"587"`
	SMTPUsername string `env:"SMTP_USERNAME"`
	SMTPPassword string `env:"SMTP_PASSWORD"`
	SMTPFrom     string `env:"SMTP_FROM"`
	// SMTP_TLS: starttls (default) | tls | none
	SMTPTLS string `env:"SMTP_TLS" envDefault:"starttls"`

	CronSecret string `env:"CRON_SECRET"`
}

// Load reads env vars. On local, files are loaded in order (later wins):
//   .env → .env.local
// On Render/Vercel/cloud, no files are needed — platform env vars are used.
func Load() (*Config, error) {
	_ = godotenv.Load(".env")
	if _, err := os.Stat(".env.local"); err == nil {
		_ = godotenv.Overload(".env.local")
	}

	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, fmt.Errorf("parse env: %w", err)
	}
	return cfg, nil
}
