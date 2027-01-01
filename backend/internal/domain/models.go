package domain

import (
	"encoding/json"
	"errors"
	"time"
)

var (
	ErrInvalidInput       = errors.New("invalid input")
	ErrEmailAlreadyExists = errors.New("email already registered")
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrDocumentNotFound   = errors.New("document not found")
	ErrSessionNotFound    = errors.New("chat session not found")
	ErrAIServiceFailed    = errors.New("ai service failed")
)

type User struct {
	ID           string    `json:"id"`
	Email        string    `json:"email"`
	PasswordHash string    `json:"-"`
	CreatedAt    time.Time `json:"created_at"`
}

type Document struct {
	ID           string    `json:"id"`
	UserID       string    `json:"user_id"`
	Filename     string    `json:"filename"`
	FileHash     string    `json:"file_hash"`
	MimeType     string    `json:"mime_type"`
	FileSize     int64     `json:"file_size"`
	StoragePath  string    `json:"-"`
	Status       string    `json:"status"`
	ErrorMessage string    `json:"error_message,omitempty"`
	Summary      string    `json:"summary"`
	PageCount    int       `json:"page_count"`
	ChunkCount   int       `json:"chunk_count"`
	CreatedAt    time.Time `json:"created_at"`
}

type UploadResult struct {
	Document     *Document `json:"document"`
	Deduplicated bool      `json:"deduplicated"`
}

type ChatSession struct {
	ID                   string    `json:"id"`
	UserID               string    `json:"user_id"`
	Title                string    `json:"title"`
	Summary              string    `json:"summary"`
	SummaryUpToMessageID int64     `json:"summary_up_to_message_id"`
	DocumentIDs          []string  `json:"document_ids"`
	UpdatedAt            time.Time `json:"updated_at"`
	CreatedAt            time.Time `json:"created_at"`
}

type ChatMessage struct {
	ID               int64           `json:"id"`
	SessionID        string          `json:"session_id"`
	Role             string          `json:"role"`
	Content          string          `json:"content"`
	Citations        json.RawMessage `json:"citations"`
	TokenCount       int             `json:"token_count"`
	PromptTokens     int             `json:"prompt_tokens"`
	CompletionTokens int             `json:"completion_tokens"`
	ModelName        string          `json:"model_name"`
	CreatedAt        time.Time       `json:"created_at"`
}

type ChatSessionWithMessages struct {
	Session  *ChatSession   `json:"session"`
	Messages []*ChatMessage `json:"messages"`
}
