package router

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"

	"smartsplit/internal/config"
	"smartsplit/internal/controller"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/jobs"
	appmw "smartsplit/internal/middleware"
)

type Deps struct {
	Config        *config.Config
	Health        *controller.HealthController
	Auth          *controller.AuthController
	Groups        *controller.GroupController
	Sessions      *controller.SessionController
	Storage       *controller.StorageController
	Messages      *controller.MessageController
	Notifications *controller.NotificationController
	Events        *controller.EventsController
	Admin         *controller.AdminController
	Jobs          *jobs.Handler
	Authn         appmw.Authenticator
	Users         appmw.UserFinder
}

func New(deps Deps) http.Handler {
	r := chi.NewRouter()

	r.Use(appmw.RequestID)
	r.Use(appmw.Recover)
	r.Use(appmw.Logging)
	r.Use(appmw.CORS(deps.Config.CORSOrigins))
	r.Use(appmw.CSRF(security.CookieSettings{
		Domain: deps.Config.CookieDomain,
		Secure: deps.Config.CookieSecure,
	}))
	r.Use(chimw.RealIP)

	loginLimit := appmw.NewFixedWindow(20, 15*time.Minute)
	registerLimit := appmw.NewFixedWindow(10, time.Hour)
	forgotLimit := appmw.NewFixedWindow(10, 15*time.Minute)
	joinLimit := appmw.NewFixedWindow(15, 15*time.Minute)

	byIP := func(req *http.Request) string { return "ip:" + appmw.ClientIP(req) }
	byUserOrIP := func(req *http.Request) string {
		if uid, ok := appmw.UserID(req.Context()); ok {
			return "user:" + uid
		}
		return byIP(req)
	}

	r.Get("/health", deps.Health.Health)

	r.Route("/auth", func(r chi.Router) {
		r.With(appmw.RateLimit(registerLimit, byIP)).Post("/register", deps.Auth.Register)
		r.With(appmw.RateLimit(loginLimit, byIP)).Post("/login", deps.Auth.Login)
		r.Post("/refresh", deps.Auth.Refresh)
		r.Post("/logout", deps.Auth.Logout)
		r.With(appmw.RateLimit(forgotLimit, byIP)).Post("/forgot-password", deps.Auth.ForgotPassword)
		r.Post("/reset-password", deps.Auth.ResetPassword)
		r.Post("/verify-email", deps.Auth.VerifyEmail)
		r.Get("/google", deps.Auth.GoogleStart)
		r.Get("/google/callback", deps.Auth.GoogleCallback)
		r.Group(func(r chi.Router) {
			r.Use(appmw.Auth(deps.Authn))
			r.Get("/me", deps.Auth.Me)
			r.Patch("/me", deps.Auth.UpdateProfile)
			r.Post("/me/password", deps.Auth.ChangePassword)
			r.Post("/me/qr", deps.Auth.UploadQR)
			r.Post("/resend-verification", deps.Auth.ResendVerification)
		})
	})

	r.Route("/api/v1", func(r chi.Router) {
		r.Get("/", func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"name":"smartsplit","version":"v2"}`))
		})
		r.Group(func(r chi.Router) {
			r.Use(appmw.Auth(deps.Authn))
			r.Get("/events", deps.Events.Stream)

			if deps.Notifications != nil {
				r.Get("/notifications", deps.Notifications.List)
				r.Get("/notifications/unread-count", deps.Notifications.UnreadCount)
				r.Post("/notifications/read-all", deps.Notifications.MarkAllRead)
				r.Post("/notifications/{notificationID}/read", deps.Notifications.MarkRead)
				r.Get("/push/vapid-public-key", deps.Notifications.VapidPublicKey)
				r.Post("/push/subscribe", deps.Notifications.SubscribePush)
				r.Post("/push/unsubscribe", deps.Notifications.UnsubscribePush)
				r.Post("/push/test", deps.Notifications.TestPush)
			}

			r.Get("/groups", deps.Groups.List)
			r.Post("/groups", deps.Groups.Create)
			r.With(appmw.RateLimit(joinLimit, byUserOrIP)).Post("/groups/join", deps.Groups.Join)
			r.Get("/groups/{groupID}", deps.Groups.Get)
			r.Patch("/groups/{groupID}", deps.Groups.Rename)
			r.Delete("/groups/{groupID}", deps.Groups.Delete)
			r.Get("/groups/{groupID}/members", deps.Groups.ListMembers)
			r.Post("/groups/{groupID}/members", deps.Groups.AddMember)
			r.Post("/groups/{groupID}/invites/accept", deps.Groups.AcceptInvite)
			r.Post("/groups/{groupID}/invites/decline", deps.Groups.DeclineInvite)
			r.Delete("/groups/{groupID}/members/{memberID}", deps.Groups.RemoveMember)
			r.Post("/groups/{groupID}/leave", deps.Groups.Leave)
			r.Get("/groups/{groupID}/messages", deps.Messages.List)
			r.Post("/groups/{groupID}/messages", deps.Messages.Send)
			r.Post("/groups/{groupID}/typing", deps.Messages.Typing)
			if deps.Storage != nil {
				r.Get("/groups/{groupID}/files", deps.Storage.List)
				r.Post("/groups/{groupID}/files", deps.Storage.Upload)
				r.Delete("/groups/{groupID}/files/{fileID}", deps.Storage.Delete)
			}

			r.Get("/groups/{groupID}/sessions", deps.Sessions.List)
			r.Post("/groups/{groupID}/sessions", deps.Sessions.Create)
			r.Get("/groups/{groupID}/sessions/{sessionID}", deps.Sessions.Get)
			r.Patch("/groups/{groupID}/sessions/{sessionID}", deps.Sessions.Update)
			r.Delete("/groups/{groupID}/sessions/{sessionID}", deps.Sessions.Delete)
			r.Post("/groups/{groupID}/sessions/{sessionID}/expenses", deps.Sessions.AddExpense)
			r.Put("/groups/{groupID}/sessions/{sessionID}/expenses/{expenseID}", deps.Sessions.UpdateExpense)
			r.Delete("/groups/{groupID}/sessions/{sessionID}/expenses/{expenseID}", deps.Sessions.DeleteExpense)
			r.Get("/groups/{groupID}/sessions/{sessionID}/carry-over", deps.Sessions.ListCarryOver)
			r.Post("/groups/{groupID}/sessions/{sessionID}/carry-over", deps.Sessions.CarryOver)
			r.Post("/groups/{groupID}/sessions/{sessionID}/settlements/{settlementID}/confirm", deps.Sessions.Confirm)
			r.Post("/groups/{groupID}/sessions/{sessionID}/settlements/{settlementID}/proof", deps.Sessions.AttachProof)

			if deps.Admin != nil && deps.Users != nil {
				r.Group(func(r chi.Router) {
					r.Use(appmw.RequireAdmin(deps.Users))
					r.Get("/admin/overview", deps.Admin.Overview)
					r.Get("/admin/groups", deps.Admin.Groups)
					r.Get("/admin/users", deps.Admin.Users)
					r.Post("/admin/users/{userID}/ban", deps.Admin.BanUser)
					r.Post("/admin/users/{userID}/unban", deps.Admin.UnbanUser)
				})
			}
		})
	})

	if deps.Jobs != nil {
		r.Route("/internal/cron", func(r chi.Router) {
			r.Post("/sweep", deps.Jobs.Sweep)
			r.Post("/remind-debts", deps.Jobs.RemindDebts)
			r.Post("/cleanup-push", deps.Jobs.CleanupPushSubscriptions)
			r.Post("/cleanup-messages", deps.Jobs.CleanupOldMessages)
		})
	}

	return r
}
