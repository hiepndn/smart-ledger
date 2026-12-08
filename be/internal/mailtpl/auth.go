package mailtpl

import (
	"fmt"
	"html"
)

const (
	colorBg      = "#FBF9F5"
	colorCard    = "#FFFFFF"
	colorPrimary = "#5300B7"
	colorText    = "#1B1C1A"
	colorMuted   = "#4A4455"
	colorLine    = "#CCC3D7"
)

type AuthMail struct {
	Subject string
	HTML    string
}

func VerifyEmail(name, actionURL string) AuthMail {
	return AuthMail{
		Subject: "Xác thực email ChiaLẹ",
		HTML: layout(mailContent{
			preheader: "Chỉ một bước nữa là xong — xác thực email để dùng ChiaLẹ.",
			eyebrow:   "Chào mừng",
			title:     "Xác thực email của bạn",
			greeting:  "Xin chào " + name,
			body:      "Cảm ơn bạn đã đăng ký ChiaLẹ. Bấm nút bên dưới để xác nhận địa chỉ email và bắt đầu chia tiền nhóm cho rõ ràng.",
			cta:       "Xác thực email",
			actionURL: actionURL,
			note:      "Link hết hạn sau 48 giờ. Nếu bạn không tạo tài khoản, hãy bỏ qua email này.",
		}),
	}
}

func ResetPassword(name, actionURL string) AuthMail {
	return AuthMail{
		Subject: "Đặt lại mật khẩu ChiaLẹ",
		HTML: layout(mailContent{
			preheader: "Đặt lại mật khẩu ChiaLẹ — link chỉ dùng được 1 giờ.",
			eyebrow:   "Bảo mật",
			title:     "Đặt lại mật khẩu",
			greeting:  "Xin chào " + name,
			body:      "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản ChiaLẹ của bạn. Bấm nút bên dưới để chọn mật khẩu mới.",
			cta:       "Đặt lại mật khẩu",
			actionURL: actionURL,
			note:      "Link hết hạn sau 1 giờ. Nếu không phải bạn, hãy bỏ qua email này — mật khẩu hiện tại vẫn giữ nguyên.",
		}),
	}
}

type mailContent struct {
	preheader string
	eyebrow   string
	title     string
	greeting  string
	body      string
	cta       string
	actionURL string
	note      string
}

func layout(c mailContent) string {
	name := html.EscapeString(c.greeting)
	title := html.EscapeString(c.title)
	body := html.EscapeString(c.body)
	cta := html.EscapeString(c.cta)
	href := html.EscapeString(c.actionURL)
	note := html.EscapeString(c.note)
	pre := html.EscapeString(c.preheader)
	eyebrow := html.EscapeString(c.eyebrow)

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>%s</title>
</head>
<body style="margin:0;padding:0;background-color:%s;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">%s</div>
<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:%s;padding:32px 16px;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:520px;">
        <tr>
          <td style="padding:0 4px 20px;">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td width="36" height="36" align="center" valign="middle" style="background-color:%s;border-radius:10px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;line-height:36px;">C</td>
                <td style="padding-left:10px;font-family:Arial,Helvetica,sans-serif;">
                  <div style="color:%s;font-size:16px;font-weight:700;line-height:20px;">ChiaLẹ</div>
                  <div style="color:%s;font-size:12px;line-height:16px;">Gọn nhẹ, minh bạch từng đồng</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background-color:%s;border:1px solid %s;border-radius:20px;padding:28px 28px 24px;">
            <p style="margin:0 0 8px;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">%s</p>
            <h1 style="margin:0 0 16px;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:700;line-height:30px;letter-spacing:-0.3px;">%s</h1>
            <p style="margin:0 0 12px;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;">%s</p>
            <p style="margin:0 0 24px;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;">%s</p>
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td align="center" style="background-color:%s;border-radius:12px;">
                  <a href="%s" style="display:inline-block;padding:12px 22px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;text-decoration:none;">%s</a>
                </td>
              </tr>
            </table>
            <p style="margin:24px 0 0;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;">%s</p>
            <p style="margin:16px 0 0;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;word-break:break-all;">Nếu nút không bấm được, mở liên kết này:<br><a href="%s" style="color:%s;">%s</a></p>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 8px 0;color:%s;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;">
            Email này gửi tự động từ ChiaLẹ. Đừng trả lời thư này.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`,
		title,
		colorBg, pre, colorBg,
		colorPrimary, colorText, colorMuted,
		colorCard, colorLine,
		colorPrimary, eyebrow,
		colorText, title,
		colorText, name,
		colorMuted, body,
		colorPrimary, href, cta,
		colorMuted, note,
		colorMuted, href, colorPrimary, href,
		colorMuted,
	)
}
