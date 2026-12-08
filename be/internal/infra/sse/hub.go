package sse

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Proxies (Vite/Vercel) often buffer small SSE frames. Padding forces a flush.
var ssePad = strings.Repeat(" ", 2048)

type client struct {
	w       http.ResponseWriter
	flusher http.Flusher
	done    chan struct{}
}

// Event is one SSE frame (id + named event + JSON payload).
type Event struct {
	ID      string
	Type    string
	Payload any
}

// Hub keeps in-memory SSE connections keyed by userID.
type Hub struct {
	mu      sync.RWMutex
	clients map[string]map[*client]struct{}
}

func NewHub() *Hub {
	return &Hub{clients: make(map[string]map[*client]struct{})}
}

func (h *Hub) HasConnection(userID string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients[userID]) > 0
}

func (h *Hub) OnlineCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}

func writeEvent(w http.ResponseWriter, flusher http.Flusher, eventID, eventType string, payload any) {
	data, err := json.Marshal(payload)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(w, "id: %s\nevent: %s\ndata: %s\n:%s\n\n", eventID, eventType, data, ssePad)
	flusher.Flush()
}

func (h *Hub) Publish(userID, eventID, eventType string, payload any) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.clients[userID] {
		writeEvent(c.w, c.flusher, eventID, eventType, payload)
	}
}

func (h *Hub) PublishToUsers(userIDs []string, eventID, eventType string, payload any) {
	seen := map[string]struct{}{}
	for _, id := range userIDs {
		if id == "" {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		h.Publish(id, eventID, eventType, payload)
	}
}

func (h *Hub) Serve(userID string, w http.ResponseWriter, r *http.Request, replay []Event) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()

	c := &client{w: w, flusher: flusher, done: make(chan struct{})}
	h.add(userID, c)
	defer h.remove(userID, c)

	for _, ev := range replay {
		writeEvent(w, flusher, ev.ID, ev.Type, ev.Payload)
	}

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			_, _ = fmt.Fprint(w, ":ping\n\n")
			flusher.Flush()
		}
	}
}

func (h *Hub) add(userID string, c *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.clients[userID] == nil {
		h.clients[userID] = make(map[*client]struct{})
	}
	h.clients[userID][c] = struct{}{}
}

func (h *Hub) remove(userID string, c *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.clients[userID], c)
	if len(h.clients[userID]) == 0 {
		delete(h.clients, userID)
	}
}
