package client

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/abidalfrz/flex-rag/backend/internal/domain"
)

type AIClient struct {
	baseURL        string
	internalAPIKey string
	httpClient     *http.Client
	streamClient   *http.Client
}

type AIIngestResponse struct {
	Document struct {
		ID         string `json:"id"`
		Status     string `json:"status"`
		Summary    string `json:"summary"`
		PageCount  int    `json:"page_count"`
		ChunkCount int    `json:"chunk_count"`
	} `json:"document"`
	Deduplicated bool `json:"deduplicated"`
}

type AIChatStreamRequest struct {
	UserID      string   `json:"user_id"`
	Question    string   `json:"question"`
	SessionID   string   `json:"session_id,omitempty"`
	DocumentIDs []string `json:"document_ids,omitempty"`
}

func NewAIClient(baseURL, internalAPIKey string, timeout time.Duration) *AIClient {
	return &AIClient{
		baseURL:        strings.TrimRight(baseURL, "/"),
		internalAPIKey: internalAPIKey,
		httpClient:     &http.Client{Timeout: timeout},
		streamClient:   &http.Client{Timeout: 0}, // No timeout for SSE streams; cancelled via request context.
	}
}

func (c *AIClient) applyAuthHeader(req *http.Request) {
	if c.internalAPIKey != "" {
		req.Header.Set("X-Internal-API-Key", c.internalAPIKey)
	}
}

func (c *AIClient) IngestDocument(ctx context.Context, userID, documentID, filename string, fileBytes []byte) (*AIIngestResponse, error) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	_ = writer.WriteField("user_id", userID)
	_ = writer.WriteField("document_id", documentID)

	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		return nil, fmt.Errorf("aiClient.IngestDocument create form file: %w", err)
	}
	if _, err := part.Write(fileBytes); err != nil {
		return nil, fmt.Errorf("aiClient.IngestDocument write bytes: %w", err)
	}
	if err := writer.Close(); err != nil {
		return nil, fmt.Errorf("aiClient.IngestDocument close writer: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/api/documents/ingest", &body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	c.applyAuthHeader(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", domain.ErrAIServiceFailed, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		rawErr, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("%w: status %d: %s", domain.ErrAIServiceFailed, resp.StatusCode, string(rawErr))
	}

	var result AIIngestResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("aiClient.IngestDocument decode: %w", err)
	}
	return &result, nil
}

func (c *AIClient) DeleteDocument(ctx context.Context, userID, documentID string) error {
	endpoint := fmt.Sprintf("%s/api/documents/%s?user_id=%s", c.baseURL, url.PathEscape(documentID), url.QueryEscape(userID))
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		return err
	}
	c.applyAuthHeader(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", domain.ErrAIServiceFailed, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil
	}
	if resp.StatusCode >= 400 {
		rawErr, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("%w: status %d: %s", domain.ErrAIServiceFailed, resp.StatusCode, string(rawErr))
	}
	return nil
}

func (c *AIClient) StreamChat(ctx context.Context, payload AIChatStreamRequest) (*http.Response, error) {
	encoded, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/api/rag/chat/stream", bytes.NewReader(encoded))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")
	c.applyAuthHeader(req)

	resp, err := c.streamClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", domain.ErrAIServiceFailed, err)
	}
	if resp.StatusCode >= 400 {
		rawErr, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		return nil, fmt.Errorf("%w: status %d: %s", domain.ErrAIServiceFailed, resp.StatusCode, string(rawErr))
	}
	return resp, nil
}

func (c *AIClient) TriggerSessionSummary(userID, sessionID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	encoded, err := json.Marshal(map[string]string{"user_id": userID})
	if err != nil {
		return
	}

	endpoint := fmt.Sprintf("%s/api/rag/sessions/%s/summarize", c.baseURL, url.PathEscape(sessionID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(encoded))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	c.applyAuthHeader(req)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		slog.Warn("failed to trigger rolling summary", "session_id", sessionID, "err", err)
		return
	}
	defer resp.Body.Close()
}
