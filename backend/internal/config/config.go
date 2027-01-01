package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	AppPort        string
	DatabaseURL    string
	RedisAddr      string
	AIServiceURL   string
	InternalAPIKey string
	JWTSecret      string
	JWTExpiryHours int
	CookieSecure   bool
	UploadDir      string
	CORSOrigin     string
}

func Load() *Config {
	_ = godotenv.Load()

	return &Config{
		AppPort:        getEnv("APP_PORT", "8080"),
		DatabaseURL:    getEnv("DATABASE_URL", "postgres://postgres:root@127.0.0.1:5433/flex_rag?sslmode=disable"),
		RedisAddr:      getEnv("REDIS_ADDR", "127.0.0.1:6379"),
		AIServiceURL:   getEnv("AI_SERVICE_URL", "http://127.0.0.1:8000"),
		InternalAPIKey: getEnv("INTERNAL_API_KEY", ""),
		JWTSecret:      getEnv("JWT_SECRET", "dev-secret-change-me"),
		JWTExpiryHours: getEnvInt("JWT_EXPIRY_HOURS", 24),
		CookieSecure:   getEnvBool("COOKIE_SECURE", false),
		UploadDir:      getEnv("UPLOAD_DIR", "./uploads"),
		CORSOrigin:     getEnv("CORS_ORIGIN", "http://localhost:3000"),
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(raw)
	if err != nil {
		return fallback
	}
	return parsed
}

func getEnvBool(key string, fallback bool) bool {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	parsed, err := strconv.ParseBool(raw)
	if err != nil {
		return fallback
	}
	return parsed
}
