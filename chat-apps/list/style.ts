export const css = `
[hidden]{display:none!important}
main{padding:20px 16px 0;max-width:640px;margin:0 auto}
h1{margin:0;font-size:22px;line-height:1.25;font-weight:600}
.title{display:block;width:100%;min-height:44px;font-weight:600;overflow-wrap:anywhere}
.title,.text,.field,.add input{text-align:left}
[dir=rtl] :is(.title,.text,.field,.add input){text-align:right}
.title.empty{color:var(--textSecondary)}
.count{margin:0;min-height:22px;color:var(--textSecondary)}
.full{margin:12px 0 0;padding:12px;border-radius:12px;background:var(--fill)}
ul{list-style:none;margin:8px 0 0;padding:0}
li{display:flex;align-items:center;min-height:56px;border-bottom:1px solid var(--fill)}
.tick{width:44px;height:44px;margin-inline-start:-10px;display:grid;place-items:center;flex:none}
.tick span{width:24px;height:24px;border-radius:50%;border:2px solid #b4b6bd;display:grid;place-items:center;color:transparent}
.tick svg{width:18px;height:18px;stroke-width:2.4}
.done .tick span{background:#2d8a4b;border-color:#2d8a4b;color:#fff}
.text{flex:1;min-width:0;min-height:44px;padding:8px 6px;overflow-wrap:anywhere;word-break:break-word}
.done .text{color:var(--textSecondary);text-decoration:line-through}
.field{border-bottom:2px solid var(--accent)}
li .field{text-decoration:none!important;color:var(--text)!important}
.who{flex:none;max-width:42%;min-width:44px;height:44px;padding-inline-start:6px;text-align:end}
.who span{display:inline-block;max-width:100%;height:32px;padding:0 12px;border-radius:16px;font-size:14px;font-weight:600;line-height:32px;color:#0b1013;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}
.who .free{box-shadow:inset 0 0 0 1px var(--border);color:var(--text)}
.mine{background:#dcecfc}
.tint0{background:#d9efdd}
.tint1{background:#ffe3c2}
.tint2{background:#e8defa}
.tint3{background:#fbdcdc}
.remove{display:none;width:44px;height:44px;place-items:center;margin-inline-end:-10px;color:#c5331f}
.editing .who{display:none}
.editing .remove{display:grid}
.add{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;min-height:56px;background:var(--background);color:var(--textSecondary)}
.add input{flex:1;height:44px;color:var(--text)}
.add input::placeholder{color:var(--textSecondary);opacity:1}
.add-button{height:44px;padding:0 8px;color:var(--accent);font-weight:600}
`
