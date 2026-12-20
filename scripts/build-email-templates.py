#!/usr/bin/env python3
"""Build the branded Supabase Auth email templates.

Writes supabase/templates/<name>.html (used by the local stack via config.jsonc) and
supabase/templates/auth-email-config.json (the Management API payload for the hosted project).
Apply to hosted with: scripts/sb-auth-config.sh supabase/templates/auth-email-config.json
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "supabase" / "templates"

SEA = "#0a2f4a"  # harbour navy (DESIGN.md)
SEA_DARK = "#071f31"
LINK = "#0b5a8a"
SIGNAL = "#e2701b"
INK = "#0e1a26"
MUTED = "#5b6875"
LINE = "#e1e5ea"
# PNG, because many mail apps block SVG. Served by the dashboard (apps/web/public/email-logo.png).
LOGO_URL = "https://barkode-ferry.vercel.app/email-logo.png"


def layout(title: str, body: str, preheader: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f6f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f6f8;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:10px;overflow:hidden;border:1px solid {LINE};">
        <tr>
          <td style="background-color:{SEA};padding:20px 28px;border-bottom:3px solid {SIGNAL};">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="padding-right:14px;vertical-align:middle;">
                  <img src="{LOGO_URL}" width="40" height="40" alt="barKode" style="display:block;border:0;border-radius:9px;">
                </td>
                <td style="vertical-align:middle;">
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#ffffff;letter-spacing:-0.3px;">bar<span style="color:#9fc9ea;">Kode</span></span><br>
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#b9cfe0;">Ferry tickets and boarding by QR code</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:{INK};">
            <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:{INK};">{title}</h1>
            {body}
          </td>
        </tr>
        <tr>
          <td style="padding:18px 28px;border-top:1px solid {LINE};font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:{MUTED};">
            This message was sent to {{{{ .Email }}}} by barKode, the ferry ticketing and boarding system.
            We use your personal information only for ticketing and trip manifests, as required by the
            Data Privacy Act of 2012 (RA 10173). barKode will never ask for your password by email.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
"""


def p(text: str) -> str:
    return f'<p style="margin:0 0 16px 0;">{text}</p>'


def small(text: str) -> str:
    return f'<p style="margin:0 0 12px 0;font-size:13px;color:{MUTED};">{text}</p>'


def button(label: str, url: str = "{{ .ConfirmationURL }}") -> str:
    return f"""<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;">
              <tr>
                <td style="border-radius:6px;background-color:{SEA};">
                  <a href="{url}" style="display:inline-block;padding:13px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px;">{label}</a>
                </td>
              </tr>
            </table>
            {small(f'Button not working? Copy this link into your browser:<br><a href="{url}" style="color:{LINK};word-break:break-all;">{url}</a>')}"""


def not_you(action: str) -> str:
    return small(f"If you didn't {action}, you can ignore this email; nothing will change.")


# Only the emails barKode actually sends are branded (the rest keep Supabase's defaults and never fire):
#   confirmation - a passenger signs up in the app (link lands on the dashboard's /welcome page)
#   recovery     - "Forgot password?" in the app or on the dashboard (link lands on /reset-password)
# name: (subject, title, preheader, body)
TEMPLATES = {
    "confirmation": (
        "Confirm your barKode account",
        "Confirm your email",
        "One tap to finish creating your barKode account.",
        p("Welcome aboard! Confirm this email address to finish creating your barKode account. Then you can reserve ferry tickets, add the people you travel with, and board with a QR code.")
        + button("Confirm my email")
        + not_you("create a barKode account"),
    ),
    "recovery": (
        "Reset your barKode password",
        "Reset your password",
        "Choose a new password for your barKode account.",
        p("We received a request to reset the password for your barKode account. Choose a new one with the button below. The link expires in an hour.")
        + button("Choose a new password")
        + not_you("ask to reset your password"),
    ),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    payload = {}
    for name, (subject, title, preheader, body) in TEMPLATES.items():
        html = layout(title, body, preheader)
        (OUT / f"{name}.html").write_text(html)
        payload[f"mailer_subjects_{name}"] = subject
        payload[f"mailer_templates_{name}_content"] = html
    (OUT / "auth-email-config.json").write_text(json.dumps(payload, indent=2) + "\n")
    print(f"wrote {len(TEMPLATES)} templates to {OUT}")


if __name__ == "__main__":
    main()
