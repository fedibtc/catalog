export const css = `
[hidden]{display:none!important}
body{display:flex;flex-direction:column;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.stage{position:relative;flex:1;min-height:0;overflow:hidden;background:var(--fill)}
.paper{position:absolute;left:0;top:0;background:#fff}
canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
footer{flex:none;width:100%;max-width:480px;margin:0 auto;padding:4px 6px}
.row{display:flex;align-items:center;justify-content:space-between;height:52px}
.colour,.width{width:44px;height:44px;display:grid;place-items:center}
.colour span{width:28px;height:28px;border-radius:50%;background:currentColor}
.colour[aria-pressed=true] span{box-shadow:0 0 0 3px var(--background),0 0 0 5px var(--text)}
.width span{border-radius:50%;background:var(--text);width:12px;height:12px}
.width.thin span{width:6px;height:6px}
.width.thick span{width:20px;height:20px}
.width{border-radius:12px;box-shadow:inset 0 0 0 1px var(--border)}
.dark{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:48px;margin:2px 0;padding:0 14px;border-radius:14px;background:#0b1013;color:#fff}
.dark button{display:flex;align-items:center;gap:6px;min-width:44px;min-height:48px;font-weight:600}
.dark.shapes{padding:0 4px}
.dark.shapes button{flex:1 1 0;min-width:0;flex-direction:column;justify-content:center;gap:0;font-size:11px;font-weight:500;border-radius:10px}
.dark.shapes svg{width:22px;height:22px}
.tools{display:flex}
.tools button{flex:1 1 0;min-width:0;padding:0 1px;font-size:12px;line-height:22px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tools span{display:grid;place-items:center;width:52px;max-width:100%;height:40px;margin:0 auto;border-radius:12px}
.tools [aria-pressed=true]{font-weight:600}
.tools [aria-pressed=true] span{background:#0b1013;color:#fff}
.tools :disabled{opacity:.35}
.typing{display:flex;align-items:center;gap:8px;height:52px}
.typing input{flex:1;height:44px;padding:0 14px;border-radius:12px;background:var(--fill)}
.typing input::placeholder{color:var(--textSecondary);opacity:1}
.typing button{height:44px;min-width:44px;padding:0 8px;color:var(--accent);font-weight:600}
.full{margin:6px 0;padding:12px;border-radius:12px;background:var(--fill);text-align:center}
@media(max-height:260px){.tools,.row,.dark{display:none}}
`
