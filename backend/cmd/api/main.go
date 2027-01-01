package main

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/redis/go-redis/v9"

	"github.com/abidalfrz/flex-rag/backend/internal/client"
	"github.com/abidalfrz/flex-rag/backend/internal/config"
	"github.com/abidalfrz/flex-rag/backend/internal/handler"
	"github.com/abidalfrz/flex-rag/backend/internal/middleware"
	"github.com/abidalfrz/flex-rag/backend/internal/repository"
	"github.com/abidalfrz/flex-rag/backend/internal/service"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg := config.Load()

	db, err := sql.Open("pgx", cfg.DatabaseURL)
	if err != nil {
		slog.Error("failed to open database", "err", err)
		os.Exit(1)
	}
	defer db.Close()

	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(5 * time.Minute)

	pingCtx, cancelPing := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancelPing()
	if err := db.PingContext(pingCtx); err != nil {
		slog.Error("failed to ping database", "err", err)
		os.Exit(1)
	}
	slog.Info("postgresql connected")

	var rdb *redis.Client
	redisCandidate := redis.NewClient(&redis.Options{Addr: cfg.RedisAddr})
	redisCtx, cancelRedis := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancelRedis()
	if err := redisCandidate.Ping(redisCtx).Err(); err != nil {
		slog.Warn("redis unavailable, running without rate limit", "addr", cfg.RedisAddr, "err", err)
		_ = redisCandidate.Close()
	} else {
		slog.Info("redis connected", "addr", cfg.RedisAddr)
		rdb = redisCandidate
		defer rdb.Close()
	}

	aiClient := client.NewAIClient(cfg.AIServiceURL, cfg.InternalAPIKey, 120*time.Second)

	userRepo := repository.NewUserRepository(db)
	docRepo := repository.NewDocumentRepository(db)
	chatRepo := repository.NewChatRepository(db)

	authSvc := service.NewAuthService(userRepo, cfg.JWTSecret, cfg.JWTExpiryHours)
	docSvc := service.NewDocumentService(docRepo, aiClient, cfg.UploadDir)
	chatSvc := service.NewChatService(chatRepo, aiClient)

	authHandler := handler.NewAuthHandler(authSvc, cfg.CookieSecure, cfg.JWTExpiryHours)
	docHandler := handler.NewDocumentHandler(docSvc)
	chatHandler := handler.NewChatHandler(chatSvc)

	router := gin.New()
	router.Use(gin.Recovery(), middleware.Logging(), middleware.CORS(cfg.CORSOrigin))

	router.GET("/healthz", func(c *gin.Context) {
		c.String(http.StatusOK, "ok")
	})

	api := router.Group("/api")
	{
		authGroup := api.Group("/auth")
		authGroup.POST("/register", authHandler.Register)
		authGroup.POST("/login", authHandler.Login)
		authGroup.POST("/logout", authHandler.Logout)

		protected := api.Group("", middleware.RequireAuth(cfg.JWTSecret))
		{
			protected.GET("/auth/me", authHandler.Me)
			uploadLimit := middleware.RateLimit(rdb, "upload", 10, time.Hour)
			chatLimit := middleware.RateLimit(rdb, "chat", 30, time.Minute)

			docs := protected.Group("/documents")
			docs.POST("", uploadLimit, docHandler.Upload)
			docs.GET("", docHandler.List)
			docs.DELETE("/:id", docHandler.Delete)

			chats := protected.Group("/chats")
			chats.POST("", chatHandler.CreateSession)
			chats.GET("", chatHandler.ListSessions)
			chats.PATCH("/:id/documents", chatHandler.UpdateDocuments)
			chats.GET("/:id/messages", chatHandler.GetMessages)
			chats.POST("/:id/messages", chatLimit, chatHandler.SendMessage)
			chats.DELETE("/:id", chatHandler.DeleteSession)
		}
	}

	srv := &http.Server{
		Addr:              ":" + cfg.AppPort,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		WriteTimeout:      0, // Disabled so SSE chat streams are not cut off mid-response.
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		slog.Info("go backend (gin) started", "port", cfg.AppPort, "ai_url", cfg.AIServiceURL)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("shutting down server...")
	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShutdown()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("forced shutdown", "err", err)
	}
	slog.Info("server stopped cleanly")
}
