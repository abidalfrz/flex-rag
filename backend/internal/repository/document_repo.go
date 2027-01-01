package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/abidalfrz/flex-rag/backend/internal/domain"
)

type DocumentRepository struct {
	db *sql.DB
}

func NewDocumentRepository(db *sql.DB) *DocumentRepository {
	return &DocumentRepository{db: db}
}

func (r *DocumentRepository) FindByHash(ctx context.Context, userID, fileHash string) (*domain.Document, error) {
	const query = `
		SELECT id, user_id, filename, file_hash, mime_type, file_size, storage_path,
		       status, error_message, summary, page_count, chunk_count, created_at
		FROM documents
		WHERE user_id = $1 AND file_hash = $2 AND status != 'deleting'
	`
	doc, err := scanDocument(r.db.QueryRowContext(ctx, query, userID, fileHash))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("docRepo.FindByHash: %w", err)
	}
	return doc, nil
}

func (r *DocumentRepository) Create(ctx context.Context, doc *domain.Document) (*domain.Document, error) {
	const query = `
		INSERT INTO documents (user_id, filename, file_hash, mime_type, file_size, storage_path, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'processing')
		RETURNING id, user_id, filename, file_hash, mime_type, file_size, storage_path,
		          status, error_message, summary, page_count, chunk_count, created_at
	`
	saved, err := scanDocument(r.db.QueryRowContext(
		ctx, query, doc.UserID, doc.Filename, doc.FileHash, doc.MimeType, doc.FileSize, doc.StoragePath,
	))
	if err != nil {
		return nil, fmt.Errorf("docRepo.Create: %w", err)
	}
	return saved, nil
}

func (r *DocumentRepository) MarkReady(ctx context.Context, documentID, summary string, pageCount, chunkCount int) (*domain.Document, error) {
	const query = `
		UPDATE documents
		SET status = 'ready', summary = $1, page_count = $2, chunk_count = $3, error_message = ''
		WHERE id = $4
		RETURNING id, user_id, filename, file_hash, mime_type, file_size, storage_path,
		          status, error_message, summary, page_count, chunk_count, created_at
	`
	updated, err := scanDocument(r.db.QueryRowContext(ctx, query, summary, pageCount, chunkCount, documentID))
	if err != nil {
		return nil, fmt.Errorf("docRepo.MarkReady: %w", err)
	}
	return updated, nil
}

func (r *DocumentRepository) MarkFailed(ctx context.Context, documentID, errMsg string) error {
	const query = `UPDATE documents SET status = 'failed', error_message = $1 WHERE id = $2`
	_, err := r.db.ExecContext(ctx, query, errMsg, documentID)
	return err
}

func (r *DocumentRepository) FindByID(ctx context.Context, userID, documentID string) (*domain.Document, error) {
	const query = `
		SELECT id, user_id, filename, file_hash, mime_type, file_size, storage_path,
		       status, error_message, summary, page_count, chunk_count, created_at
		FROM documents
		WHERE id = $1 AND user_id = $2
	`
	doc, err := scanDocument(r.db.QueryRowContext(ctx, query, documentID, userID))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrDocumentNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("docRepo.FindByID: %w", err)
	}
	return doc, nil
}

func (r *DocumentRepository) ListByUser(ctx context.Context, userID string) ([]*domain.Document, error) {
	const query = `
		SELECT id, user_id, filename, file_hash, mime_type, file_size, storage_path,
		       status, error_message, summary, page_count, chunk_count, created_at
		FROM documents
		WHERE user_id = $1 AND status != 'deleting'
		ORDER BY created_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("docRepo.ListByUser: %w", err)
	}
	defer rows.Close()

	results := []*domain.Document{}
	for rows.Next() {
		doc, err := scanDocument(rows)
		if err != nil {
			return nil, fmt.Errorf("docRepo.ListByUser scan: %w", err)
		}
		results = append(results, doc)
	}
	return results, rows.Err()
}

func (r *DocumentRepository) MarkDeleting(ctx context.Context, userID, documentID string) (string, error) {
	const query = `
		UPDATE documents
		SET status = 'deleting'
		WHERE id = $1 AND user_id = $2
		RETURNING storage_path
	`
	var storagePath string
	err := r.db.QueryRowContext(ctx, query, documentID, userID).Scan(&storagePath)
	if errors.Is(err, sql.ErrNoRows) {
		return "", domain.ErrDocumentNotFound
	}
	if err != nil {
		return "", fmt.Errorf("docRepo.MarkDeleting: %w", err)
	}
	return storagePath, nil
}

func (r *DocumentRepository) Delete(ctx context.Context, userID, documentID string) error {
	const query = `DELETE FROM documents WHERE id = $1 AND user_id = $2`
	_, err := r.db.ExecContext(ctx, query, documentID, userID)
	return err
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanDocument(scanner rowScanner) (*domain.Document, error) {
	var doc domain.Document
	err := scanner.Scan(
		&doc.ID, &doc.UserID, &doc.Filename, &doc.FileHash, &doc.MimeType, &doc.FileSize,
		&doc.StoragePath, &doc.Status, &doc.ErrorMessage, &doc.Summary, &doc.PageCount,
		&doc.ChunkCount, &doc.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &doc, nil
}
