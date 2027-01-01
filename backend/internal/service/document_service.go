package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/abidalfrz/flex-rag/backend/internal/client"
	"github.com/abidalfrz/flex-rag/backend/internal/domain"
	"github.com/abidalfrz/flex-rag/backend/internal/repository"
)

var allowedExtensions = map[string]bool{
	".pdf":  true,
	".docx": true,
	".txt":  true,
	".md":   true,
}

type DocumentService struct {
	docs      *repository.DocumentRepository
	aiClient  *client.AIClient
	uploadDir string
}

func NewDocumentService(docs *repository.DocumentRepository, aiClient *client.AIClient, uploadDir string) *DocumentService {
	return &DocumentService{
		docs:      docs,
		aiClient:  aiClient,
		uploadDir: uploadDir,
	}
}

func (s *DocumentService) Upload(ctx context.Context, userID, filename, mimeType string, fileBytes []byte) (*domain.UploadResult, error) {
	ext := strings.ToLower(filepath.Ext(filename))
	if !allowedExtensions[ext] {
		return nil, fmt.Errorf("%w: unsupported file extension %q (allowed: .pdf, .docx, .txt, .md)", domain.ErrInvalidInput, ext)
	}

	sum := sha256.Sum256(fileBytes)
	fileHash := hex.EncodeToString(sum[:])

	existing, err := s.docs.FindByHash(ctx, userID, fileHash)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return &domain.UploadResult{Document: existing, Deduplicated: true}, nil
	}

	userDir := filepath.Join(s.uploadDir, userID)
	if err := os.MkdirAll(userDir, 0o755); err != nil {
		return nil, fmt.Errorf("documentService.Upload mkdir: %w", err)
	}
	storagePath := filepath.Join(userDir, fileHash+ext)
	if err := os.WriteFile(storagePath, fileBytes, 0o644); err != nil {
		return nil, fmt.Errorf("documentService.Upload write file: %w", err)
	}

	created, err := s.docs.Create(ctx, &domain.Document{
		UserID:      userID,
		Filename:    filename,
		FileHash:    fileHash,
		MimeType:    mimeType,
		FileSize:    int64(len(fileBytes)),
		StoragePath: storagePath,
	})
	if err != nil {
		_ = os.Remove(storagePath)
		return nil, err
	}

	aiResp, err := s.aiClient.IngestDocument(ctx, userID, created.ID, filename, fileBytes)
	if err != nil {
		_ = s.docs.MarkFailed(ctx, created.ID, err.Error())
		return nil, err
	}

	readyDoc, err := s.docs.MarkReady(ctx, created.ID, aiResp.Document.Summary, aiResp.Document.PageCount, aiResp.Document.ChunkCount)
	if err != nil {
		return nil, err
	}
	return &domain.UploadResult{Document: readyDoc, Deduplicated: false}, nil
}

func (s *DocumentService) List(ctx context.Context, userID string) ([]*domain.Document, error) {
	return s.docs.ListByUser(ctx, userID)
}

func (s *DocumentService) Delete(ctx context.Context, userID, documentID string) error {
	storagePath, err := s.docs.MarkDeleting(ctx, userID, documentID)
	if err != nil {
		return err
	}

	if err := s.aiClient.DeleteDocument(ctx, userID, documentID); err != nil {
		return err
	}

	if storagePath != "" {
		_ = os.Remove(storagePath)
	}
	return s.docs.Delete(ctx, userID, documentID)
}
