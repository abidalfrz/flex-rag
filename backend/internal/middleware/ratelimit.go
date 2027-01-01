package middleware

import (
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

func RateLimit(rdb *redis.Client, bucket string, limit int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		if rdb == nil {
			c.Next()
			return
		}

		userID := UserID(c)
		if userID == "" {
			userID = c.ClientIP()
		}

		key := fmt.Sprintf("ratelimit:%s:%s", bucket, userID)
		count, err := rdb.Incr(c.Request.Context(), key).Result()
		if err == nil {
			if count == 1 {
				_ = rdb.Expire(c.Request.Context(), key, window).Err()
			}
			if int(count) > limit {
				c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "rate limit exceeded, please slow down"})
				return
			}
		}

		c.Next()
	}
}
