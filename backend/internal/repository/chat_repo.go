package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/abidalfrz/flex-rag/backend/internal/domain"
)

type ChatRepository struct {
	db *sql.DB
}

func NewChatRepository(db *sql.DB) *ChatRepository {
	return &ChatRepository{db: db}
}

func (r *ChatRepository) CreateSession(ctx context.Context, userID, title string, documentIDs []string) (*domain.ChatSession, error) {
	if title == "" {
		title = "New Chat"
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.CreateSession begin: %w", err)
	}
	defer tx.Rollback()

	const insertQuery = `
		INSERT INTO chat_sessions (user_id, title)
		VALUES ($1, $2)
		RETURNING id, user_id, title, summary, summary_up_to_message_id, updated_at, created_at
	`
	var session domain.ChatSession
	err = tx.QueryRowContext(ctx, insertQuery, userID, title).Scan(
		&session.ID, &session.UserID, &session.Title, &session.Summary,
		&session.SummaryUpToMessageID, &session.UpdatedAt, &session.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.CreateSession insert: %w", err)
	}

	session.DocumentIDs = []string{}
	for _, docID := range documentIDs {
		_, err := tx.ExecContext(ctx, `INSERT INTO chat_session_documents (session_id, document_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, session.ID, docID)
		if err != nil {
			return nil, fmt.Errorf("chatRepo.CreateSession bind doc: %w", err)
		}
		session.DocumentIDs = append(session.DocumentIDs, docID)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("chatRepo.CreateSession commit: %w", err)
	}
	return &session, nil
}

func (r *ChatRepository) ListSessions(ctx context.Context, userID string) ([]*domain.ChatSession, error) {
	const query = `
		SELECT id, user_id, title, summary, summary_up_to_message_id, updated_at, created_at
		FROM chat_sessions
		WHERE user_id = $1
		ORDER BY updated_at DESC
	`
	rows, err := r.db.QueryContext(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.ListSessions: %w", err)
	}
	defer rows.Close()

	sessions := []*domain.ChatSession{}
	for rows.Next() {
		var s domain.ChatSession
		if err := rows.Scan(&s.ID, &s.UserID, &s.Title, &s.Summary, &s.SummaryUpToMessageID, &s.UpdatedAt, &s.CreatedAt); err != nil {
			return nil, fmt.Errorf("chatRepo.ListSessions scan: %w", err)
		}
		s.DocumentIDs = []string{}
		sessions = append(sessions, &s)
	}
	return sessions, rows.Err()
}

func (r *ChatRepository) FindSession(ctx context.Context, userID, sessionID string) (*domain.ChatSession, error) {
	const query = `
		SELECT id, user_id, title, summary, summary_up_to_message_id, updated_at, created_at
		FROM chat_sessions
		WHERE id = $1 AND user_id = $2
	`
	var session domain.ChatSession
	err := r.db.QueryRowContext(ctx, query, sessionID, userID).Scan(
		&session.ID, &session.UserID, &session.Title, &session.Summary,
		&session.SummaryUpToMessageID, &session.UpdatedAt, &session.CreatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrSessionNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("chatRepo.FindSession: %w", err)
	}

	docIDs, err := r.GetBoundDocumentIDs(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	session.DocumentIDs = docIDs
	return &session, nil
}

func (r *ChatRepository) GetBoundDocumentIDs(ctx context.Context, sessionID string) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT document_id FROM chat_session_documents WHERE session_id = $1`, sessionID)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.GetBoundDocumentIDs: %w", err)
	}
	defer rows.Close()

	docIDs := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		docIDs = append(docIDs, id)
	}
	return docIDs, rows.Err()
}

func (r *ChatRepository) ReplaceSessionDocuments(ctx context.Context, userID, sessionID string, documentIDs []string) error {
	if _, err := r.FindSession(ctx, userID, sessionID); err != nil {
		return err
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.ExecContext(ctx, `DELETE FROM chat_session_documents WHERE session_id = $1`, sessionID); err != nil {
		return err
	}
	for _, docID := range documentIDs {
		if _, err := tx.ExecContext(ctx, `INSERT INTO chat_session_documents (session_id, document_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, sessionID, docID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (r *ChatRepository) DeleteSession(ctx context.Context, userID, sessionID string) error {
	result, err := r.db.ExecContext(ctx, `DELETE FROM chat_sessions WHERE id = $1 AND user_id = $2`, sessionID, userID)
	if err != nil {
		return fmt.Errorf("chatRepo.DeleteSession: %w", err)
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return domain.ErrSessionNotFound
	}
	return nil
}

func (r *ChatRepository) AddMessage(ctx context.Context, msg *domain.ChatMessage) (*domain.ChatMessage, error) {
	citations := msg.Citations
	if len(citations) == 0 {
		citations = json.RawMessage("[]")
	}

	const query = `
		INSERT INTO chat_messages (session_id, role, content, citations, token_count, prompt_tokens, completion_tokens, model_name)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at
	`
	err := r.db.QueryRowContext(
		ctx, query, msg.SessionID, msg.Role, msg.Content, citations,
		msg.TokenCount, msg.PromptTokens, msg.CompletionTokens, msg.ModelName,
	).Scan(&msg.ID, &msg.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.AddMessage: %w", err)
	}

	_, _ = r.db.ExecContext(ctx, `UPDATE chat_sessions SET updated_at = NOW() WHERE id = $1`, msg.SessionID)
	return msg, nil
}

func (r *ChatRepository) ListMessages(ctx context.Context, sessionID string) ([]*domain.ChatMessage, error) {
	const query = `
		SELECT id, session_id, role, content, citations, token_count,
		       prompt_tokens, completion_tokens, model_name, created_at
		FROM chat_messages
		WHERE session_id = $1
		ORDER BY created_at ASC, id ASC
	`
	rows, err := r.db.QueryContext(ctx, query, sessionID)
	if err != nil {
		return nil, fmt.Errorf("chatRepo.ListMessages: %w", err)
	}
	defer rows.Close()

	messages := []*domain.ChatMessage{}
	for rows.Next() {
		var m domain.ChatMessage
		if err := rows.Scan(
			&m.ID, &m.SessionID, &m.Role, &m.Content, &m.Citations,
			&m.TokenCount, &m.PromptTokens, &m.CompletionTokens, &m.ModelName, &m.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("chatRepo.ListMessages scan: %w", err)
		}
		messages = append(messages, &m)
	}
	return messages, rows.Err()
}
