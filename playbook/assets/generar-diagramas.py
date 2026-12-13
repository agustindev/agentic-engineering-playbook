#!/usr/bin/env python3
"""Genera los diagramas del README del playbook (SVG con fondo transparente).

Uso: python3 playbook/assets/generar-diagramas.py playbook/assets
Editá el contenido acá y volvé a generar; no edites los SVG a mano.

Se leen igual sobre fondo claro y oscuro (por ejemplo, GitHub en modo claro y oscuro):
- El fondo es transparente. Todo texto va sobre una superficie oscura opaca (tarjeta, panel o pastilla),
  nunca directo sobre el fondo de la página.
- Lo que sí queda sobre el fondo (flechas, líneas, la línea de tiempo) usa los tonos de MID, con contraste
  de al menos 3:1 sobre blanco (#FFFFFF) y sobre los fondos oscuros de GitHub (#0D1117 y #22272E)."""
import sys
from xml.sax.saxutils import escape

FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif"

PAL = {
    # stroke, title, grad a, grad b
    "orange": ("#E8913A", "#FFE2B8", "#FBBF24", "#F97316"),
    "yellow": ("#FBBF24", "#FDE68A", "#FBBF24", "#F59E0B"),
    "cyan": ("#22D3EE", "#A5F3FC", "#22D3EE", "#14B8A6"),
    "purple": ("#8B5CF6", "#DDD6FE", "#A78BFA", "#6366F1"),
    "pink": ("#F43F5E", "#FECDD3", "#FB7185", "#E11D48"),
    "green": ("#22C55E", "#BBF7D0", "#4ADE80", "#16A34A"),
    "magenta": ("#D946EF", "#F5D0FE", "#F0ABFC", "#C026D3"),
    "gray": ("#64748B", "#E2E8F0", "#94A3B8", "#64748B"),
    "indigo": ("#6366F1", "#C7D2FE", "#818CF8", "#4F46E5"),
}

# Tono medio de cada color para lo que queda sobre el fondo transparente: >= 3:1 sobre blanco y sobre oscuro.
MID = {
    "orange": "#EA580C",
    "yellow": "#C08404",
    "cyan": "#0891B2",
    "purple": "#8B5CF6",
    "pink": "#F43F5E",
    "green": "#16A34A",
    "magenta": "#D946EF",
    "gray": "#7A869B",
    "indigo": "#6366F1",
}

ICONS = {
    "cloud": '<path d="M4.5 12.5h7.2a3 3 0 0 0 .4-6 4.2 4.2 0 0 0-8 1.2 2.4 2.4 0 0 0 .4 4.8z"/>',
    "layers": '<path d="M8 2.2 2 5.2l6 3 6-3-6-3z"/><path d="M2 8.2l6 3 6-3"/><path d="M2 11.2l6 3 6-3"/>',
    "code": '<path d="M5.8 4 2 8l3.8 4"/><path d="M10.2 4 14 8l-3.8 4"/>',
    "db": '<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4"/><path d="M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>',
    "check": '<path d="M3 8.5 6.5 12 13 4.5"/>',
    "alert": '<path d="M8 2 15 14H1z"/><path d="M8 6.5v3.2"/><path d="M8 11.8v.2"/>',
    "bot": '<rect x="2.5" y="5" width="11" height="8" rx="2.5"/><path d="M8 2.5V5"/><path d="M6 9v.4M10 9v.4"/>',
    "branch": '<circle cx="4.5" cy="3.5" r="1.6"/><circle cx="4.5" cy="12.5" r="1.6"/><circle cx="11.5" cy="5.5" r="1.6"/><path d="M4.5 5.1v5.8"/><path d="M11.5 7.1c0 2.4-3 2.4-6.6 3.9"/>',
    "gear": '<circle cx="8" cy="8" r="2.4"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4"/>',
    "eye": '<path d="M1.2 8S3.6 3.4 8 3.4 14.8 8 14.8 8 12.4 12.6 8 12.6 1.2 8 1.2 8z"/><circle cx="8" cy="8" r="2"/>',
    "inbox": '<path d="M1.8 9.2h3.4l1 2h3.6l1-2h3.4"/><path d="M3.6 3.4h8.8l2 5.8v4.2H1.6V9.2z"/>',
    "shield": '<path d="M8 1.6 13.8 4v4c0 3.4-2.5 5.6-5.8 6.4C4.7 13.6 2.2 11.4 2.2 8V4z"/>',
    "pencil": '<path d="M10.6 2.6 13.4 5.4 5.6 13.2H2.8v-2.8z"/>',
    "doc": '<path d="M4 1.8h5.4L12.6 5v9.2H4z"/><path d="M6.2 8h4.2M6.2 10.6h4.2"/>',
    "rocket": '<path d="M8 1.8c2.6 1.6 3.6 4.4 3 7.4l-1.6 1.6H6.6L5 9.2c-.6-3 .4-5.8 3-7.4z"/><circle cx="8" cy="6.2" r="1.1"/><path d="M6.4 12.6 8 14.6l1.6-2"/>',
    "flag": '<path d="M3.6 14.4V2"/><path d="M3.6 2.6h8.4l-1.8 3 1.8 3H3.6"/>',
    "box": '<path d="M2 5 8 2l6 3v6l-6 3-6-3z"/><path d="M2 5l6 3 6-3M8 8v6"/>',
    "clock": '<circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.6"/>',
    "list": '<path d="M5.6 4h8M5.6 8h8M5.6 12h8"/><path d="M2.4 4h.2M2.4 8h.2M2.4 12h.2"/>',
    "spark": '<path d="M8 1.6v3.2M8 11.2v3.2M1.6 8h3.2M11.2 8h3.2"/><path d="M8 5.4 9.2 8 8 10.6 6.8 8z"/>',
}


class SVG:
    def __init__(self, w, h, title):
        self.w, self.h, self.title = w, h, title
        self.out = []

    def add(self, s):
        self.out.append(s)

    def defs(self):
        d = ['<defs>',
             '<filter id="shadow" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000" flood-opacity="0.35"/></filter>',
             '<linearGradient id="cardg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A2347"/><stop offset="1" stop-color="#121933"/></linearGradient>',
             '<linearGradient id="stepg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18203F"/><stop offset="1" stop-color="#131A35"/></linearGradient>']
        for k, (stroke, _t, a, b) in PAL.items():
            d.append(f'<linearGradient id="g-{k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>')
            d.append(f'<linearGradient id="t-{k}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{stroke}" stop-opacity="0.16"/><stop offset="0.45" stop-color="{stroke}" stop-opacity="0.05"/><stop offset="1" stop-color="{stroke}" stop-opacity="0.02"/></linearGradient>')
            d.append(f'<marker id="m-{k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M1,1 L9,5 L1,9 Q3,5 1,1 z" fill="{MID[k]}"/></marker>')
        d.append('</defs>')
        return "".join(d)

    def text(self, x, y, s, size=13, color="#CBD5E1", weight=400, anchor="start", extra=""):
        self.add(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}" {extra}>{escape(s)}</text>')

    def header(self, title, subtitle):
        # El título va en un panel oscuro: sobre el fondo transparente no se leería en modo claro.
        self.add(f'<rect x="24" y="22" width="{self.w - 48}" height="96" rx="20" fill="url(#cardg)" stroke="#2A3566" stroke-width="1.5" filter="url(#shadow)"/>')
        self.text(44, 66, title, 32, "#FFFFFF", 800, extra='letter-spacing="-0.5"')
        self.text(44, 98, subtitle, 16, "#C7D0E0")

    def icon(self, cx, cy, kind, name, r=17):
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r + 4}" fill="{PAL[kind][2]}" opacity="0.14"/>')
        self.add(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#g-{kind})"/>')
        s = r / 17 * 1.15
        self.add(f'<g transform="translate({cx - 8 * s},{cy - 8 * s}) scale({s})" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</g>')

    def card(self, x, y, w, h, kind, title, lines=(), icon=None, dashed=False, fill="url(#cardg)", title_size=16, body_size=13, sw=1.6, body_under=False):
        stroke = PAL[kind][0]
        dash = ' stroke-dasharray="6 6"' if dashed else ""
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{dash} filter="url(#shadow)"/>')
        tx = x + 20
        if icon:
            self.icon(x + 36, y + 34, kind, icon)
            tx = x + 62
        self.text(tx, y + 33, title, title_size, PAL[kind][1], 700)
        bx, by = (x + 20, y + 66) if body_under else (tx, y + 58)
        for i, line in enumerate(lines):
            self.text(bx, by + i * 18, line, body_size, "#CBD5E1")

    def chip(self, x, y, w, label, kind, h=26, size=12.5, fill=None, color=None, anchor="middle", right=None):
        stroke = PAL[kind][0]
        f = fill or "#2A1A0C"
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h / 2 if anchor == "middle" else 8}" fill="{f}" stroke="{stroke}" stroke-width="1.3"/>')
        if anchor == "middle":
            self.text(x + w / 2, y + h / 2 + 4.5, label, size, color or PAL[kind][1], 700, "middle")
        else:
            self.text(x + 14, y + h / 2 + 4.5, label, size, color or PAL[kind][1], 700)
            if right:
                self.text(x + w - 14, y + h / 2 + 4.5, right, size, "#CBD5E1", 400, "end")

    def arrow(self, pts, kind, dashed=False, width=1.8, start=False):
        d = "M" + " L".join(f"{px},{py}" for px, py in pts)
        dash = ' stroke-dasharray="5 5"' if dashed else ""
        ms = f' marker-start="url(#m-{kind})"' if start else ""
        self.add(f'<path d="{d}" fill="none" stroke="{MID[kind]}" stroke-width="{width}"{dash} marker-end="url(#m-{kind})"{ms} stroke-linejoin="round"/>')

    def line(self, pts, kind, dashed=False, width=1.8):
        d = "M" + " L".join(f"{px},{py}" for px, py in pts)
        dash = ' stroke-dasharray="5 5"' if dashed else ""
        self.add(f'<path d="{d}" fill="none" stroke="{MID[kind]}" stroke-width="{width}"{dash} stroke-linejoin="round"/>')

    def pill(self, x, y, s, kind, anchor="start", size=12.5, extra=""):
        """Pastilla oscura detrás de un texto que cae sobre el fondo (o sobre una flecha)."""
        w = len(s) * size * 0.6 + 14
        left = {"start": x - 7, "middle": x - w / 2, "end": x - w + 7}[anchor]
        self.add(f'<rect x="{left:.1f}" y="{y - size - 1:.1f}" width="{w:.1f}" height="{size + 8:.1f}" rx="{(size + 8) / 2:.1f}" fill="#121933" stroke="{MID[kind]}" stroke-width="1.1" {extra}/>')

    def label(self, x, y, s, kind, anchor="start", size=12.5):
        self.pill(x, y, s, kind, anchor, size)
        self.text(x, y, s, size, PAL[kind][1], 700, anchor)

    def render(self):
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" font-family="{FONT}">'
                f'<title>{escape(self.title)}</title>')
        return head + self.defs() + "".join(self.out) + "</svg>\n"


# ---------------------------------------------------------------- infraestructura
def infra():
    s = SVG(1460, 960, "Infrastructure on Cloudflare")
    s.header("Infrastructure on Cloudflare",
             "What runs where, and how code gets there. Dev and prod are two full copies, kept apart.")

    # Cloudflare
    s.add('<rect x="262" y="132" width="896" height="616" rx="22" fill="#15121F" stroke="#E8913A" stroke-width="1.6" stroke-dasharray="8 7"/>')
    s.add('<circle cx="290" cy="160" r="7" fill="#F97316"/>')
    s.text(306, 166, "Cloudflare", 18, "#FFE2B8", 700)
    s.chip(938, 147, 200, "dev and prod, separate", "orange", fill="#2A1A0C")

    # fila A
    s.card(284, 190, 380, 102, "orange", "Edge security + DNS", ["Proxy on, TLS Full (strict)."], icon="cloud")
    for cx, w, lab in ((304, 62, "DDoS"), (374, 54, "WAF"), (436, 112, "Rate limiting"), (556, 84, "Turnstile")):
        s.chip(cx, 252, w, lab, "orange", h=26, size=12.5, fill="#3A2410")
    s.card(680, 190, 222, 102, "orange", "Backup", ["Cron Worker, nightly:", "Neon export to R2"], icon="db")
    s.card(916, 190, 222, 102, "orange", "Health check", ["Cron Worker, every few", "minutes: GET /health"], icon="check")

    # fila B
    s.card(284, 332, 414, 122, "orange", "Web: Workers with static assets",
           ["site and backoffice, React or Vue", "prod: your domain or *.workers.dev", "dev: Worker Preview dev-<worker>"], icon="layers")
    s.card(724, 332, 414, 122, "orange", "API: Worker with Hono",
           ["Protected by default: every route needs", "a session, except a short public list.", "/health, /v1 and its OpenAPI"], icon="code")

    # fila C
    xs = [284, 456, 628, 800, 972]
    items = [("Crons", ["scheduled jobs", "they only enqueue"], "gear"),
             ("Queues", ["heavy work", "retries + DLQ"], "inbox"),
             ("Workers Logs", ["structured", "JSON logs"], "eye"),
             ("R2", ["private files", "signed URLs"], "box"),
             ("Hyperdrive", ["pooled link", "to the database"], "db")]
    for x, (t, l, ic) in zip(xs, items):
        s.card(x, 524, 166, 104, "orange", t, l, icon=ic, title_size=14.5, body_size=12.5, body_under=True)

    # fila D
    s.card(284, 650, 854, 76, "magenta", "AI Gateway", ["if the product uses AI: cache, logs, costs and limits of model calls"], icon="spark")

    # izquierda
    s.card(44, 190, 192, 102, "yellow", "Web", ["site and backoffice,", "in the browser"], icon="layers")
    s.card(44, 322, 192, 96, "gray", "Apps", ["mobile or desktop", "optional, same API"], icon="box", dashed=True)
    s.add('<rect x="44" y="456" width="192" height="168" rx="16" fill="url(#cardg)" stroke="#22D3EE" stroke-width="1.6" filter="url(#shadow)"/>')
    s.icon(80, 490, "cyan", "inbox")
    s.text(106, 489, "Notifications", 16, "#A5F3FC", 700)
    s.text(106, 508, "optional, per product", 12.5, "#CBD5E1")
    for i, (a, b) in enumerate((("Resend", "email"), ("FCM", "Android push"), ("APNs", "iOS push"))):
        s.chip(56, 526 + i * 31, 168, a, "cyan", h=26, size=12.5, fill="#0E2A33", color="#E0FBFF", anchor="start", right=b)

    # derecha
    s.card(1188, 190, 228, 102, "pink", "Sentry", ["Workers errors, health", "and backup failures"], icon="alert")
    s.add('<rect x="1188" y="332" width="228" height="292" rx="16" fill="#0B1923" stroke="#22C55E" stroke-width="1.6" filter="url(#shadow)"/>')
    s.icon(1224, 366, "green", "db")
    s.text(1250, 372, "Neon", 17, "#BBF7D0", 700)
    s.add('<rect x="1202" y="396" width="200" height="62" rx="12" fill="#0F2A1E" stroke="#22C55E" stroke-opacity="0.7"/>')
    s.text(1218, 422, "Neon Auth", 15, "#BBF7D0", 700)
    s.text(1218, 444, "sign-in, sessions, JWT", 12.5, "#CBD5E1")
    s.text(1218, 494, "one Neon project", 12.5, "#94A3B8")
    s.text(1218, 512, "per environment", 12.5, "#94A3B8")
    s.add('<rect x="1202" y="540" width="200" height="62" rx="12" fill="#0F2A1E" stroke="#22C55E" stroke-opacity="0.7"/>')
    s.text(1218, 566, "Postgres", 15, "#BBF7D0", 700)
    s.text(1218, 588, "pgvector · RLS · branches", 12.5, "#CBD5E1")
    s.card(1188, 650, 228, 76, "magenta", "AI provider", ["chosen per project"], icon="bot")

    # abajo: la cadena de entrega
    s.card(44, 806, 292, 100, "gray", "Linear", ["issues and specs;", "Sentry errors land here"], icon="list")
    s.card(396, 806, 368, 100, "purple", "Claude Code", ["takes the issue: code, tests and migrations,", "pushed straight to develop"], icon="bot")
    s.card(824, 806, 592, 100, "cyan", "GitHub",
           ["Actions: checks and migrations on every push.", "develop → main is the only PR: a new version vX.Y.Z."], icon="branch")
    s.chip(1022, 765, 300, "Workers Builds: develop → dev, main → prod", "orange", fill="#2A1A0C", size=12)

    # flechas
    s.arrow([(238, 241), (282, 241)], "yellow")
    s.arrow([(238, 370), (256, 370), (256, 280), (282, 280)], "gray", dashed=True)
    s.arrow([(140, 454), (140, 420)], "cyan", dashed=True)
    s.arrow([(44, 540), (26, 540), (26, 241), (42, 241)], "cyan", dashed=True)
    s.arrow([(474, 294), (474, 330)], "orange")
    s.arrow([(700, 393), (722, 393)], "orange")
    s.arrow([(1036, 294), (1036, 330)], "orange")
    # bus de la api
    s.line([(931, 456), (931, 494)], "orange")
    s.line([(367, 494), (1055, 494)], "orange")
    for x in xs:
        s.arrow([(x + 83, 494), (x + 83, 522)], "orange")
    s.arrow([(367, 494), (238, 494)], "cyan")
    s.label(300, 486, "notify", "cyan")
    # a Neon
    s.arrow([(1140, 427), (1200, 427)], "green")
    s.label(1173, 418, "JWT", "green", "middle", 11)
    s.arrow([(1140, 574), (1200, 574)], "green")
    # errores a Sentry
    s.arrow([(1140, 228), (1186, 228)], "pink")
    s.line([(600, 330), (600, 312), (1164, 312)], "pink", dashed=True)
    s.line([(1140, 352), (1164, 352), (1164, 262)], "pink", dashed=True)
    s.arrow([(1164, 262), (1186, 262)], "pink", dashed=True)
    s.label(610, 306, "errors", "pink", size=11.5)
    # IA
    s.arrow([(1140, 688), (1186, 688)], "magenta", dashed=True)
    # entrega
    s.arrow([(338, 856), (394, 856)], "gray")
    s.label(366, 846, "issue", "gray", "middle", 11.5)
    s.arrow([(766, 856), (822, 856)], "purple")
    s.label(794, 846, "push", "purple", "middle", 11.5)
    s.arrow([(1006, 804), (1006, 750)], "orange")
    s.arrow([(1418, 856), (1440, 856), (1440, 584), (1418, 584)], "green")
    s.pill(1452, 760, "migrations", "green", "middle", 11.5, 'transform="rotate(-90 1452 760)"')
    s.add('<text x="1452" y="760" font-size="11.5" fill="#BBF7D0" font-weight="700" transform="rotate(-90 1452 760)" text-anchor="middle">migrations</text>')
    return s.render()


# ---------------------------------------------------------------- flujo en Linear
def flujo():
    rows = [
        ("Triage", "arrives on its own", "orange", "arrow", False,
         [("human", "inbox", ["You ask from Claude", "Code or Linear"]),
          ("auto", "alert", ["Sentry turns a new", "error into an issue"]),
          ("auto", "pencil", ["In-app user feedback", "(optional)"])]),
        ("Backlog", "PO agent · includes Refinement", "gray", "dashed", False,
         [("agent", "layers", ["PO groups duplicates", "and proposes ideas"]),
          ("agent", "doc", ["PO + Architect write", "the spec in Linear"]),
          ("agent", "pencil", ["UX/UI designs the", "flows when needed"])]),
        ("Todo", "you, after reading the spec", "gray", "ring", True,
         [("human", "check", ["You approve the spec.", "Now it can be built."])]),
        ("In Progress", "the agent that takes it", "yellow", "half", False,
         [("agent", "code", ["The agent for the role", "codes in small pieces"]),
          ("auto", "shield", ["Local hooks: lint,", "typecheck and tests"]),
          ("agent", "gear", ["Lightest model that", "works, scaled if needed"])]),
        ("In Review", "local checks are green", "green", "pie3", False,
         [("agent", "eye", ["Code review by role", "on the diff, in parallel"]),
          ("agent", "shield", ["Security, data, UX", "when the change needs it"]),
          ("auto", "check", ["Nobody reviews", "their own code"])]),
        ("In QA", "after the push to develop", "cyan", "pie2", False,
         [("auto", "branch", ["Push to develop, no PR:", "CI and dev migrations"]),
          ("auto", "cloud", ["Workers Builds publishes", "the dev Preview"]),
          ("human", "eye", ["QA and you try it", "on dev"])]),
        ("Done", "in production, after your merge", "indigo", "done", True,
         [("agent", "flag", ["npm run release opens", "the PR develop → main"]),
          ("human", "rocket", ["You merge: vX.Y.Z,", "prod migrated, verified"]),
          ("auto", "alert", ["Sentry watches", "production errors"])]),
    ]
    actor = {"human": "yellow", "agent": "purple", "auto": "cyan"}
    rh, gap, top = 132, 20, 196
    H = top + len(rows) * (rh + gap) + 120
    s = SVG(1460, H, "End-to-end development flow")
    s.header("End-to-end development flow",
             "Every piece of work is a Linear issue. This is what happens in each state, and who does it.")
    # leyenda
    for x, w, lab, k in ((44, 118, "Human", "yellow"), (176, 140, "AI agent", "purple"), (330, 150, "Automated", "cyan")):
        s.add(f'<rect x="{x}" y="128" width="{w}" height="36" rx="18" fill="#141B38" stroke="{PAL[k][0]}" stroke-width="1.4"/>')
        s.add(f'<circle cx="{x + 22}" cy="146" r="6" fill="{PAL[k][2]}"/>')
        s.text(x + 36, 151.5, lab, 15, PAL[k][1], 700)

    lx = 100  # línea de tiempo
    first_y = top + rh / 2
    last_y = top + (len(rows) - 1) * (rh + gap) + rh / 2
    s.add(f'<line x1="{lx}" y1="{first_y}" x2="{lx}" y2="{last_y}" stroke="#7A869B" stroke-width="3"/>')
    for i, (name, sub, k, glyph, gate, steps) in enumerate(rows):
        y = top + i * (rh + gap)
        cy = y + rh / 2
        stroke, title_c, a, _b = PAL[k]
        # nodo de la línea de tiempo
        s.add(f'<circle cx="{lx}" cy="{cy}" r="30" fill="#0F1530" stroke="#2A3566" stroke-width="2"/>')
        if glyph == "arrow":
            s.add(f'<circle cx="{lx}" cy="{cy}" r="17" fill="url(#g-orange)"/><path d="M{lx - 7},{cy} h13 M{lx + 1},{cy - 6} l6,6 -6,6" stroke="#1A1209" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
        elif glyph == "dashed":
            s.add(f'<circle cx="{lx}" cy="{cy}" r="15" fill="none" stroke="#E2E8F0" stroke-width="2.6" stroke-dasharray="5 5"/>')
        elif glyph == "ring":
            s.add(f'<circle cx="{lx}" cy="{cy}" r="15" fill="none" stroke="#E2E8F0" stroke-width="2.6"/>')
        elif glyph == "half":
            s.add(f'<circle cx="{lx}" cy="{cy}" r="15" fill="none" stroke="#FBBF24" stroke-width="2.6"/><path d="M{lx},{cy - 9} A9,9 0 0 0 {lx},{cy + 9} Z" fill="#FBBF24"/>')
        elif glyph in ("pie3", "pie2"):
            col = "#4ADE80" if glyph == "pie3" else "#22D3EE"
            end = f"{lx - 9},{cy}" if glyph == "pie3" else f"{lx},{cy + 9}"
            large = 1 if glyph == "pie3" else 0
            s.add(f'<circle cx="{lx}" cy="{cy}" r="15" fill="none" stroke="{col}" stroke-width="2.6"/><path d="M{lx},{cy} L{lx},{cy - 9} A9,9 0 {large} 1 {end} Z" fill="{col}"/>')
        elif glyph == "done":
            s.add(f'<circle cx="{lx}" cy="{cy}" r="17" fill="url(#g-indigo)"/><path d="M{lx - 7},{cy} l5,5 9,-10" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
        # fila
        s.add(f'<rect x="160" y="{y}" width="1256" height="{rh}" rx="20" fill="url(#cardg)" stroke="{stroke}" stroke-opacity="0.55" stroke-width="1.5" filter="url(#shadow)"/>')
        s.add(f'<rect x="160" y="{y}" width="1256" height="{rh}" rx="20" fill="url(#t-{k})"/>')
        s.add(f'<rect x="161" y="{y + 18}" width="4" height="{rh - 36}" rx="2" fill="{a}"/>')
        s.text(192, y + 58, name, 27, "#FFFFFF", 800, extra='letter-spacing="-0.3"')
        if gate:
            tw = len(name) * 17 + 210
            s.add(f'<rect x="{tw}" y="{y + 34}" width="132" height="30" rx="15" fill="#3A2A08" stroke="#FBBF24" stroke-width="1.4"/>')
            s.add(f'<circle cx="{tw + 18}" cy="{y + 49}" r="5.5" fill="#FBBF24"/>')
            s.text(tw + 32, y + 54, "Human gate", 14, "#FDE68A", 700)
        s.text(192, y + 88, sub, 15, "#AAB4C8")
        for j, (who, ic, lines) in enumerate(steps):
            sx = 504 + j * 300
            sy = y + 18
            s.add(f'<rect x="{sx}" y="{sy}" width="286" height="{rh - 36}" rx="14" fill="url(#stepg)" stroke="#2C3763" stroke-width="1.2"/>')
            s.icon(sx + 38, sy + (rh - 36) / 2, actor[who], ic)
            for li, line in enumerate(lines):
                s.text(sx + 70, sy + (rh - 36) / 2 - 4 + li * 22, line, 15.5, "#F1F5F9", 500)
    # Canceled
    cy = top + len(rows) * (rh + gap) + 6
    s.add(f'<rect x="160" y="{cy}" width="1256" height="74" rx="18" fill="#121933" stroke="#475569" stroke-width="1.4" stroke-dasharray="7 6"/>')
    s.add(f'<circle cx="200" cy="{cy + 37}" r="15" fill="#334155"/><path d="M{194},{cy + 31} l12,12 M{206},{cy + 31} l-12,12" stroke="#E2E8F0" stroke-width="2.4" stroke-linecap="round"/>')
    s.text(230, cy + 44, "Canceled", 20, "#E2E8F0", 800)
    s.text(346, cy + 43, "From any state, and only you decide. Agents never cancel, move work to Todo or approve their own release.", 15.5, "#AAB4C8")
    return s.render()


if __name__ == "__main__":
    out = sys.argv[1]
    open(f"{out}/infraestructura.svg", "w").write(infra())
    open(f"{out}/flujo-en-linear.svg", "w").write(flujo())
