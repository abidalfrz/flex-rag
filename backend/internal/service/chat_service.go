package service

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/abidalfrz/flex-rag/backend/internal/client"
	"github.com/abidalfrz/flex-rag/backend/internal/domain"
	"github.com/abidalfrz/flex-rag/backend/internal/repository"
)

type ChatService struct {
	chats    *repository.ChatRepository
	aiClient *client.AIClient
}

func NewChatService(chats *repository.ChatRepository, aiClient *client.AIClient) *ChatService {
	return &ChatService{
		chats:    chats,
		aiClient: aiClient,
	}
}

func (s *ChatService) CreateSession(ctx context.Context, userID, title string, documentIDs []string) (*domain.ChatSession, error) {
	return s.chats.CreateSession(ctx, userID, title, documentIDs)
}

func (s *ChatService) ListSessions(ctx context.Context, userID string) ([]*domain.ChatSession, error) {
	return s.chats.ListSessions(ctx, userID)
}

func (s *ChatService) GetSessionWithMessages(ctx context.Context, userID, sessionID string) (*domain.ChatSessionWithMessages, error) {
	session, err := s.chats.FindSession(ctx, userID, sessionID)
	if err != nil {
		return nil, err
	}
	messages, err := s.chats.ListMessages(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	return &domain.ChatSessionWithMessages{Session: session, Messages: messages}, nil
}

func (s *ChatService) UpdateSessionDocuments(ctx context.Context, userID, sessionID string, documentIDs []string) error {
	return s.chats.ReplaceSessionDocuments(ctx, userID, sessionID, documentIDs)
}

func (s *ChatService) DeleteSession(ctx context.Context, userID, sessionID string) error {
	return s.chats.DeleteSession(ctx, userID, sessionID)
}

func (s *ChatService) StreamMessage(ctx context.Context, w http.ResponseWriter, userID, sessionID, question string, documentIDs []string) error {
	question = strings.TrimSpace(question)
	if question == "" {
		return fmt.Errorf("%w: question cannot be empty", domain.ErrInvalidInput)
	}

	session, err := s.chats.FindSession(ctx, userID, sessionID)
	if err != nil {
		return err
	}

	// Use explicit request document_ids if provided; otherwise fall back to session-bound documents.
	effectiveDocIDs := documentIDs
	if len(effectiveDocIDs) == 0 && len(session.DocumentIDs) > 0 {
		effectiveDocIDs = session.DocumentIDs
	}

	if _, err := s.chats.AddMessage(ctx, &domain.ChatMessage{
		SessionID:  sessionID,
		Role:       "user",
		Content:    question,
		TokenCount: max(1, len(question)/4),
	}); err != nil {
		return err
	}

	resp, err := s.aiClient.StreamChat(ctx, client.AIChatStreamRequest{
		UserID:      userID,
		Question:    question,
		SessionID:   sessionID,
		DocumentIDs: effectiveDocIDs,
	})
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	flusher, _ := w.(http.Flusher)

	var (
		currentEvent     string
		answerBuilder    strings.Builder
		citationsRaw     = json.RawMessage("[]")
		promptTokens     int
		completionTokens int
	)

	reader := bufio.NewReader(resp.Body)
	for {
		line, readErr := reader.ReadString('\n')
		if line != "" {
			if _, writeErr := io.WriteString(w, line); writeErr != nil {
				break
			}
			if flusher != nil {
				flusher.Flush()
			}

			trimmed := strings.TrimSpace(line)
			if strings.HasPrefix(trimmed, "event:") {
				currentEvent = strings.TrimSpace(strings.TrimPrefix(trimmed, "event:"))
			} else if strings.HasPrefix(trimmed, "data:") {
				data := strings.TrimSpace(strings.TrimPrefix(trimmed, "data:"))
				captureSSEPayload(currentEvent, data, &answerBuilder, &citationsRaw, &promptTokens, &completionTokens)
			}
		}

		if readErr != nil {
			break
		}
	}

	fullAnswer := strings.TrimSpace(answerBuilder.String())
	if fullAnswer != "" {
		tokenCount := completionTokens
		if tokenCount == 0 {
			tokenCount = max(1, len(fullAnswer)/4)
		}
		_, _ = s.chats.AddMessage(context.Background(), &domain.ChatMessage{
			SessionID:        sessionID,
			Role:             "assistant",
			Content:          fullAnswer,
			Citations:        citationsRaw,
			TokenCount:       tokenCount,
			PromptTokens:     promptTokens,
			CompletionTokens: completionTokens,
		})
		go s.aiClient.TriggerSessionSummary(userID, sessionID)
	}

	return nil
}

func captureSSEPayload(eventName, data string, answer *strings.Builder, citations *json.RawMessage, promptTokens, completionTokens *int) {
	switch eventName {
	case "citations":
		if json.Valid([]byte(data)) {
			*citations = json.RawMessage(data)
		}
	case "token":
		var payload struct {
			Text string `json:"text"`
		}
		if json.Unmarshal([]byte(data), &payload) == nil {
			answer.WriteString(payload.Text)
		}
	case "done":
		var payload struct {
			PromptTokens     int `json:"prompt_tokens"`
			CompletionTokens int `json:"completion_tokens"`
		}
		if json.Unmarshal([]byte(data), &payload) == nil {
			*promptTokens = payload.PromptTokens
			*completionTokens = payload.CompletionTokens
		}
	}
}
