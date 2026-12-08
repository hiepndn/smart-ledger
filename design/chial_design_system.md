---
name: "ChiaLẹ Design System"
description: "Hệ thống thiết kế tối ưu cho ứng dụng chia tiền nhóm thông minh ChiaLẹ — gọn nhẹ, minh bạch từng đồng, ưu tiên trải nghiệm di động."
---

## Overview

ChiaLẹ mang phong cách **Modern Utility** kết hợp **Tonal Minimalism**: nền kem ấm áp giúp giảm mỏi mắt khi kiểm tra hóa đơn, điểm nhấn tím mận đậm tạo sự tin cậy tài chính và sắc hổ phách làm nổi bật các hành động chốt kèo, xác nhận chuyển khoản. Giao diện ưu tiên sự rõ ràng của con số, phân cấp thông tin mạch lạc theo từng buổi đi chơi, và thao tác một chạm trên điện thoại.

## Colors

Bảng màu sử dụng nền kem ấm (`#FBF9F5`) làm bề mặt chính, kết hợp tím mận (`#5300B7` / `#6D28D9`) cho hành động chính và hổ phách (`#904D00` / `#D97706`) cho trạng thái cần chú ý hoặc chốt số dư. Màu trạng thái (`success`, `warning`, `error`) chỉ dùng cho phản hồi giao dịch và đối soát, không dùng để trang trí.

```yaml
colors:
  accent: "#D97706"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  light:
    primary: "#5300B7"
    on-primary: "#FFFFFF"
    primary-container: "#6D28D9"
    on-primary-container: "#DAC5FF"
    secondary: "#904D00"
    on-secondary: "#FFFFFF"
    secondary-container: "#FE932C"
    on-secondary-container: "#663500"
    tertiary: "#6B3000"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#8F4200"
    on-tertiary-container: "#FFC19E"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FBF9F5"
    on-background: "#1B1C1A"
    surface: "#FBF9F5"
    surface-dim: "#DBDAD6"
    surface-bright: "#FBF9F5"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F5F3EF"
    surface-container: "#EFEEEA"
    surface-container-high: "#EAE8E4"
    surface-container-highest: "#E4E2DE"
    on-surface: "#1B1C1A"
    surface-variant: "#E9DFF4"
    on-surface-variant: "#4A4455"
    outline: "#7B7486"
    outline-variant: "#CCC3D7"
    inverse-surface: "#30312E"
    inverse-on-surface: "#F2F0ED"
    inverse-primary: "#D3BBFF"
  dark:
    primary: "#D3BBFF"
    on-primary: "#3F008D"
    primary-container: "#6D28D9"
    on-primary-container: "#DAC5FF"
    secondary: "#FFB77D"
    on-secondary: "#4D2600"
    secondary-container: "#D97707"
    on-secondary-container: "#3C1C00"
    tertiary: "#FFB68B"
    on-tertiary: "#522300"
    tertiary-container: "#8F4200"
    on-tertiary-container: "#FFC19E"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#131412"
    on-background: "#E4E2DE"
    surface: "#131412"
    surface-dim: "#131412"
    surface-bright: "#393937"
    surface-container-lowest: "#0E0E0D"
    surface-container-low: "#1B1C1A"
    surface-container: "#1F201E"
    surface-container-high: "#2A2A28"
    surface-container-highest: "#343533"
    on-surface: "#E4E2DE"
    surface-variant: "#4A4455"
    on-surface-variant: "#CCC3D7"
    outline: "#958DA1"
    outline-variant: "#4A4455"
    inverse-surface: "#E4E2DE"
    inverse-on-surface: "#30312E"
    inverse-primary: "#7331DF"
```

## Typography

Hệ thống dùng **Be Vietnam Pro** cho tiêu đề và nội dung (đủ glyph tiếng Việt, tránh dấu bị fallback font khác độ đậm), cùng **Source Code Pro** cho số tiền, mã mời và bảng tính toán (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Be Vietnam Pro"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 34px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Be Vietnam Pro"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "Source Code Pro"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Giao diện thiết kế **Mobile-first** (khung chuẩn 390px với thanh điều hướng đáy và lề 16px) và mở rộng thành **Fixed-Max-Width Grid** 12 cột trên máy tính (tối đa 1200px, thanh điều hướng trái 240px, lề 24px). Mọi khoảng cách tuân theo bước lưới 4px / 8px.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 16px
```

## Elevation & Depth

Sử dụng **Tonal Layers** (phân tầng bề mặt `surface` → `surface-container-low` → `surface-container-lowest`) thay cho bóng đổ nặng hoặc viền dày. Chỉ dùng viền mảnh (`outline-variant`) khi cần phân tách ô nhập liệu hoặc bảng đối soát tài chính. Không dùng hiệu ứng kính mờ (`backdrop-blur`).

## Shapes

Ngôn ngữ hình khối sắc nét, gọn gàng: thẻ thông tin bo góc `8px`, ô nhập liệu và nút bấm chính bo `6px`–`8px`, thẻ trạng thái và nút chọn thành viên bo `9999px` (pill).

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Chuyển động nhanh, dứt khoát và không gây xao nhãng khi nhập liệu số tiền. Phản hồi bấm nút và chọn thành viên diễn ra trong `100ms`; ngăn mở rộng buổi chơi hoặc hộp giải thích chi tiết mở ra trong `220ms` với đường cong giảm tốc.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Giọng văn**: Thân thiện, rõ ràng, súc tích kiểu bạn bè đi chơi chung ("Gọn nhẹ, minh bạch từng đồng"). Tránh thuật ngữ kế toán nặng nề.
- **Nhãn nút bấm**: Bắt đầu bằng động từ cụ thể ("Chia khoản mới", "Xác nhận đã chuyển", "Chọn tất cả", "Tạo nhóm mới").
- **Định dạng số & ngày**: Tiền tệ hiển thị dạng `245.000đ` hoặc `1.250.000đ` với `tabular-nums`; ngày tháng theo chuẩn `03/12` hoặc `Hôm nay • 03/12`.
- **Phân biệt buổi chơi**: Dùng nhóm thời gian thu gọn được ("Hôm nay", "Buổi trước • 28/11") để tách bạch các lần đi chơi trong cùng một nhóm.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
