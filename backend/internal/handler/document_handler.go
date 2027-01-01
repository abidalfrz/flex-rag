package handler

import (
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/abidalfrz/flex-rag/backend/internal/domain"
	"github.com/abidalfrz/flex-rag/backend/internal/middleware"
	"github.com/abidalfrz/flex-rag/backend/internal/service"
)

const maxDocumentSize = 20 << 20 // 20 MB

type DocumentHandler struct {
	svc *service.DocumentService
}

func NewDocumentHandler(svc *service.DocumentService) *DocumentHandler {
	return &DocumentHandler{svc: svc}
}

func (h *DocumentHandler) Upload(c *gin.Context) {
	userID := middleware.UserID(c)
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxDocumentSize)

	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "missing 'file' field or file too large (max 20 MB)"})
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "failed to open uploaded file"})
		return
	}
	defer file.Close()

	fileBytes, err := io.ReadAll(file)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "failed to read uploaded file"})
		return
	}

	mimeType := fileHeader.Header.Get("Content-Type")
	if mimeType == "" {
		mimeType = http.DetectContentType(fileBytes)
	}

	result, err := h.svc.Upload(c.Request.Context(), userID, fileHeader.Filename, mimeType, fileBytes)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrInvalidInput):
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, domain.ErrAIServiceFailed):
			slog.Error("ai ingest error", "err", err)
			c.JSON(http.StatusBadGateway, gin.H{"error": "ai ingestion service unavailable"})
		default:
			slog.Error("document upload failed", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		}
		return
	}

	status := http.StatusCreated
	if result.Deduplicated {
		status = http.StatusOK
	}
	c.JSON(status, result)
}

func (h *DocumentHandler) List(c *gin.Context) {
	userID := middleware.UserID(c)

	docs, err := h.svc.List(c.Request.Context(), userID)
	if err != nil {
		slog.Error("list documents failed", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		return
	}

	c.JSON(http.StatusOK, docs)
}

func (h *DocumentHandler) Delete(c *gin.Context) {
	userID := middleware.UserID(c)
	docID := c.Param("id")

	err := h.svc.Delete(c.Request.Context(), userID, docID)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "document not found"})
		case errors.Is(err, domain.ErrAIServiceFailed):
			slog.Error("ai delete error", "err", err)
			c.JSON(http.StatusBadGateway, gin.H{"error": "failed to delete document vectors from ai service"})
		default:
			slog.Error("delete document failed", "err", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "deleted", "document_id": docID})
}
