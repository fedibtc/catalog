export const css = `
body{display:flex;flex-direction:column;-webkit-user-select:none;user-select:none}
button{font-weight:500;min-height:48px;border:1px solid var(--border);border-radius:24px;background:var(--background);color:var(--text);padding:0 12px}
button.primary{background:var(--text);color:var(--background);border-color:var(--text)}
button:disabled{opacity:.5}
.side{display:flex;align-items:center;gap:8px;padding:8px 16px;min-height:40px;border-inline-start:4px solid transparent}
.side.turn{border-color:var(--accent);background:var(--fill)}
.side i{flex:none;width:16px;height:16px;border-radius:50%;border:1px solid var(--textSecondary)}
.side b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.side span{margin-inline-start:auto;color:var(--textSecondary);font-size:14px;white-space:nowrap}
main{flex:1;min-height:0;display:grid;place-items:center;container-type:size}
p{margin:0;padding:8px 16px;min-height:60px;display:grid;place-content:center;text-align:center;font-weight:500}
footer{display:flex;gap:8px;padding:4px 16px 8px;min-height:60px}
footer button{flex:1}
`
