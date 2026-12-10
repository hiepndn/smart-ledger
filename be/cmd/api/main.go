package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"smartsplit/internal/config"
	"smartsplit/internal/controller"
	"smartsplit/internal/infra/mailer"
	"smartsplit/internal/infra/push"
	"smartsplit/internal/infra/security"
	"smartsplit/internal/infra/sse"
	"smartsplit/internal/infra/storage"
	"smartsplit/internal/jobs"
	"smartsplit/internal/repository/postgres"
	"smartsplit/internal/router"
	"smartsplit/internal/usecase"
	usecaseadmin "smartsplit/internal/usecase/admin"
	"smartsplit/internal/usecase/auth"
	usecasegroup "smartsplit/internal/usecase/group"
	usecasemessage "smartsplit/internal/usecase/message"
	usecasenotif "smartsplit/internal/usecase/notification"
	usecasesession "smartsplit/internal/usecase/session"
	usecasestorage "smartsplit/internal/usecase/storage"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))

	cfg, err := config.Load()
	if err != nil {
		slog.Error("load config", "err", err)
		os.Exit(1)
	}

	db, err := postgres.Open(cfg.DatabaseURL)
	if err != nil {
		slog.Error("open database", "err", err)
		os.Exit(1)
	}
	defer func() { _ = db.Close() }()

	var objectStore *storage.S3Provider
	if cfg.S3Endpoint != "" && cfg.S3AccessKey != "" && cfg.S3SecretKey != "" && cfg.S3Bucket != "" {
		store, err := storage.NewS3Provider(storage.Config{
			Endpoint:       cfg.S3Endpoint,
			Region:         cfg.S3Region,
			Bucket:         cfg.S3Bucket,
			AccessKey:      cfg.S3AccessKey,
			SecretKey:      cfg.S3SecretKey,
			ForcePathStyle: cfg.S3ForcePathStyle,
		})
		if err != nil {
			slog.Error("init storage", "err", err)
			os.Exit(1)
		}
		objectStore = store
		slog.Info("storage ready", "endpoint", cfg.S3Endpoint, "bucket", cfg.S3Bucket)
	} else {
		slog.Warn("storage not configured — set S3_* for Supabase Storage")
	}

	tokens := security.Tokens{
		AccessSecret:  []byte(cfg.JWTAccessSecret),
		RefreshSecret: []byte(cfg.JWTRefreshSecret),
		AccessTTL:     cfg.AccessTTL,
		RefreshTTL:    cfg.RefreshTTL,
	}
	googleCfg := security.GoogleOAuthConfig(cfg.GoogleClientID, cfg.GoogleClientSecret, cfg.GoogleRedirectURL)
	if cfg.GoogleClientID == "" || cfg.GoogleClientSecret == "" {
		googleCfg = nil
		slog.Warn("google oauth not configured — set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET")
	}

	ids := security.ULIDGenerator{}
	clock := usecase.RealClock{}
	authSvc := auth.NewService(
		postgres.NewUserRepo(db),
		postgres.NewRefreshTokenRepo(db),
		ids,
		clock,
		tokens,
		googleCfg,
		cfg.FEOrigin,
	)
	var txMailer usecase.Mailer = mailer.Log{Logger: slog.Default()}
	if cfg.SMTPHost != "" && cfg.SMTPFrom != "" {
		txMailer = mailer.SMTP{
			Host:     cfg.SMTPHost,
			Port:     cfg.SMTPPort,
			Username: cfg.SMTPUsername,
			Password: cfg.SMTPPassword,
			From:     cfg.SMTPFrom,
			TLSMode:  cfg.SMTPTLS,
		}
		slog.Info("mailer ready", "driver", "smtp", "host", cfg.SMTPHost, "port", cfg.SMTPPort)
	} else {
		slog.Info("mailer ready", "driver", "log")
	}
	authSvc.WithMailer(postgres.NewAuthTokenRepo(db), txMailer)
	if objectStore != nil {
		authSvc.WithStorage(postgres.NewStorageFileRepo(db), objectStore)
	}
	groupRepo := postgres.NewGroupRepo(db)
	hub := sse.NewHub()
	webPush := &push.WebPusher{
		PublicKey:  cfg.VAPIDPublicKey,
		PrivateKey: cfg.VAPIDPrivateKey,
		Subject:    cfg.VAPIDSubject,
	}
	if cfg.VAPIDPublicKey != "" && cfg.VAPIDPrivateKey != "" {
		slog.Info("web push ready", "vapid_configured", true)
	} else {
		slog.Info("web push ready", "vapid_configured", false)
	}
	notifRepo := postgres.NewNotificationRepo(db)
	notifSvc := usecasenotif.NewService(notifRepo, hub, webPush, ids, clock)
	groupSvc := usecasegroup.NewService(
		groupRepo,
		postgres.NewUserRepo(db),
		notifSvc,
		postgres.NewTxManager(db),
		ids,
		clock,
	)
	sessionSvc := usecasesession.NewService(
		groupRepo,
		postgres.NewSessionRepo(db),
		postgres.NewExpenseRepo(db),
		postgres.NewSettlementRepo(db),
		postgres.NewTxManager(db),
		ids,
		clock,
	).WithNotifier(notifSvc).WithFiles(postgres.NewStorageFileRepo(db)).WithAuditor(postgres.NewAuditRepo(db))
	groupSvc.WithModeSync(sessionSvc)
	msgRepo := postgres.NewMessageRepo(db)
	msgSvc := usecasemessage.NewService(groupRepo, msgRepo, notifSvc, hub, ids, clock)

	healthCtrl := controller.NewHealthController(db)
	authCtrl := controller.NewAuthController(authSvc, security.CookieSettings{
		Domain: cfg.CookieDomain,
		Secure: cfg.CookieSecure,
	}, cfg.AccessTTL, cfg.RefreshTTL)
	var storagePort usecase.Storage
	if objectStore != nil {
		storagePort = objectStore
	}
	groupCtrl := controller.NewGroupController(groupSvc, storagePort)
	sessionCtrl := controller.NewSessionController(sessionSvc)
	var storageCtrl *controller.StorageController
	if storagePort != nil {
		storageSvc := usecasestorage.NewService(
			groupRepo,
			postgres.NewStorageFileRepo(db),
			postgres.NewSessionRepo(db),
			storagePort,
			ids,
			clock,
		)
		storageCtrl = controller.NewStorageController(storageSvc)
	}
	msgCtrl := controller.NewMessageController(msgSvc)
	notifCtrl := controller.NewNotificationController(notifSvc, cfg.VAPIDPublicKey)
	eventsCtrl := controller.NewEventsController(hub, notifSvc)
	userRepo := postgres.NewUserRepo(db)
	adminSvc := usecaseadmin.NewService(postgres.NewAdminRepo(db), userRepo, hub, clock)
	adminCtrl := controller.NewAdminController(adminSvc)
	jobHandler := &jobs.Handler{
		Secret:   cfg.CronSecret,
		Messages: jobs.MessageCleanupAdapter{Repo: msgRepo},
		Retain:   90 * 24 * time.Hour,
		Notify:   notifSvc,
		Tokens: jobs.TokenSweep{
			Refresh: postgres.NewRefreshTokenRepo(db),
			Auth:    postgres.NewAuthTokenRepo(db),
		},
	}

	handler := router.New(router.Deps{
		Config:        cfg,
		Health:        healthCtrl,
		Auth:          authCtrl,
		Groups:        groupCtrl,
		Sessions:      sessionCtrl,
		Storage:       storageCtrl,
		Messages:      msgCtrl,
		Notifications: notifCtrl,
		Events:        eventsCtrl,
		Admin:         adminCtrl,
		Jobs:          jobHandler,
		Authn:         tokens,
		Users:         userRepo,
	})

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.HTTPPort),
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		// 0 so SSE connections are not killed by WriteTimeout.
		WriteTimeout: 0,
		IdleTimeout:  90 * time.Second,
	}

	go func() {
		slog.Info("api listening", "addr", srv.Addr, "env", cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server stopped", "err", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		slog.Error("graceful shutdown failed", "err", err)
	}
}
