import path from "path"

/** An app as one minified script. */
export async function bundle(id: string): Promise<string> {
    const { outputs } = await Bun.build({
        entrypoints: [path.join(import.meta.dir, id, "main.ts")],
        target: "browser",
        format: "iife",
        minify: true,
    })
    return outputs[0].text()
}
