package handler

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/abidalfrz/flex-rag/backend/internal/domain"
	"github.com/abidalfrz/flex-rag/backend/internal/middleware"
	"github.com/abidalfrz/flex-rag/backend/internal/service"
)

type ChatHandler struct {
	svc *service.ChatService
}

type createSessionRequest struct {
	Title       string   `json:"title"`
	DocumentIDs []string `json:"document_ids"`
}

type updateSessionDocsRequest struct {
	DocumentIDs []string `json:"document_ids"`
}

type sendMessageRequest struct {
	Question    string   `json:"question" binding:"required"`
	DocumentIDs []string `json:"document_ids"`
}

func NewChatHandler(svc *service.ChatService) *ChatHandler {
	return &ChatHandler{svc: svc}
}

func (h *ChatHandler) CreateSession(c *gin.Context) {
	userID := middleware.UserID(c)

	var req createSessionRequest
	_ = c.ShouldBindJSON(&req)

	session, err := h.svc.CreateSession(c.Request.Context(), userID, req.Title, req.DocumentIDs)
	if err != nil {
		slog.Error("create chat session failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusCreated, session)
}

func (h *ChatHandler) ListSessions(c *gin.Context) {
	userID := middleware.UserID(c)

	sessions, err := h.svc.ListSessions(c.Request.Context(), userID)
	if err != nil {
		slog.Error("list chat sessions failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, sessions)
}

func (h *ChatHandler) GetMessages(c *gin.Context) {
	userID := middleware.UserID(c)
	sessionID := c.Param("id")

	detail, err := h.svc.GetSessionWithMessages(c.Request.Context(), userID, sessionID)
	if err != nil {
		if errors.Is(err, domain.ErrSessionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "chat session not found"})
			return
		}
		slog.Error("get chat messages failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, detail)
}

func (h *ChatHandler) UpdateDocuments(c *gin.Context) {
	userID := middleware.UserID(c)
	sessionID := c.Param("id")

	var req updateSessionDocsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid json body"})
		return
	}

	err := h.svc.UpdateSessionDocuments(c.Request.Context(), userID, sessionID, req.DocumentIDs)
	if err != nil {
		if errors.Is(err, domain.ErrSessionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "chat session not found"})
			return
		}
		slog.Error("update session documents failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"session_id": sessionID, "document_ids": req.DocumentIDs})
}

func (h *ChatHandler) DeleteSession(c *gin.Context) {
	userID := middleware.UserID(c)
	sessionID := c.Param("id")

	err := h.svc.DeleteSession(c.Request.Context(), userID, sessionID)
	if err != nil {
		if errors.Is(err, domain.ErrSessionNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "chat session not found"})
			return
		}
		slog.Error("delete chat session failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "deleted", "session_id": sessionID})
}

func (h *ChatHandler) SendMessage(c *gin.Context) {
	userID := middleware.UserID(c)
	sessionID := c.Param("id")

	var req sendMessageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "question is required"})
		return
	}

	err := h.svc.StreamMessage(c.Request.Context(), c.Writer, userID, sessionID, req.Question, req.DocumentIDs)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidInput):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, domain.ErrSessionNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "chat session not found"})
		case errors.Is(err, domain.ErrAIServiceFailed):
			slog.Error("ai chat stream error", "err", err)
			c.JSON(http.StatusBadGateway, gin.H{"error": "ai chat service unavailable"})
		default:
			slog.Error("send message failed", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		}
	}
}
